package app.circuiti.studio;

import android.app.Activity;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.OnFailureListener;
import com.google.android.gms.tasks.OnSuccessListener;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Accesso a Google Drive per la sincronizzazione e i backup (app 5.2.0, SPEC § 27).
 *
 * L'autorizzazione passa da Google Play Services (Google Identity Services, AuthorizationClient): Google non permette
 * l'accesso al proprio account dentro una WebView. Si chiede solo l'ambito drive.file: l'app vede soltanto i file che
 * ha creato lei. Il token resta qui: JavaScript chiede le richieste HTTP a Drive con drive(...) e riceve la risposta
 * in window.onDrive(id, stato, testo). Si accettano solo indirizzi https://www.googleapis.com/.
 */
class GoogleDrive {
    static final int REQ_AUTH = 10;
    private static final String SCOPE = "https://www.googleapis.com/auth/drive.file";
    private static final String API = "https://www.googleapis.com/";

    private final Activity act;
    private final WebView web;
    private final ExecutorService rete = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile String token;
    private String attesaId;   // richiesta di accesso in corso con la finestra di Google

    GoogleDrive(Activity act, WebView web) { this.act = act; this.web = web; }

    private AuthorizationRequest richiesta() {
        return AuthorizationRequest.builder().setRequestedScopes(Arrays.asList(new Scope(SCOPE))).build();
    }

    private void js(final String codice) {
        ui.post(new Runnable() { public void run() { web.evaluateJavascript(codice, null); } });
    }

    private void esitoAccesso(String id, boolean ok, String errore) {
        js("window.onGoogle&&window.onGoogle(" + JSONObject.quote(id) + "," + ok + "," + (errore == null ? "null" : JSONObject.quote(errore)) + ")");
    }

    /** Chiede il permesso su Drive. interattivo=false: solo se è già stato dato (nessuna finestra). Esito in window.onGoogle(id, ok, errore). */
    void accedi(final String id, final boolean interattivo) {
        ui.post(new Runnable() {
            public void run() {
                try {
                    Identity.getAuthorizationClient(act).authorize(richiesta())
                        .addOnSuccessListener(new OnSuccessListener<AuthorizationResult>() {
                            public void onSuccess(AuthorizationResult r) {
                                if (r.hasResolution()) {
                                    if (!interattivo) { esitoAccesso(id, false, "serve_accesso"); return; }
                                    try {
                                        attesaId = id;
                                        act.startIntentSenderForResult(r.getPendingIntent().getIntentSender(), REQ_AUTH, null, 0, 0, 0);
                                    } catch (Exception e) { attesaId = null; esitoAccesso(id, false, "finestra: " + e.getMessage()); }
                                } else { token = r.getAccessToken(); esitoAccesso(id, token != null, token == null ? "nessun_token" : null); }
                            }
                        })
                        .addOnFailureListener(new OnFailureListener() {
                            public void onFailure(Exception e) { esitoAccesso(id, false, errore(e)); }
                        });
                } catch (Exception e) { esitoAccesso(id, false, errore(e)); }
            }
        });
    }

    private static String errore(Exception e) {
        if (e instanceof ApiException) return "google " + ((ApiException) e).getStatusCode() + ": " + e.getMessage();
        return String.valueOf(e.getMessage());
    }

    /** Risposta della finestra di Google. true se la richiesta era nostra. */
    boolean risultato(int req, int res, Intent data) {
        if (req != REQ_AUTH) return false;
        String id = attesaId; attesaId = null;
        if (id == null) return true;
        if (res != Activity.RESULT_OK || data == null) { esitoAccesso(id, false, "annullato"); return true; }
        try {
            AuthorizationResult r = Identity.getAuthorizationClient(act).getAuthorizationResultFromIntent(data);
            token = r.getAccessToken();
            esitoAccesso(id, token != null, token == null ? "nessun_token" : null);
        } catch (Exception e) { esitoAccesso(id, false, errore(e)); }
        return true;
    }

    /** Toglie il token salvato (dopo «Scollega» o quando Drive risponde 401). */
    void dimentica() {
        final String t = token; token = null;
        if (t == null) return;
        rete.execute(new Runnable() { public void run() { try { GoogleAuthUtil.clearToken(act, t); } catch (Exception e) { } } });
    }

    /** Una richiesta HTTP a Drive. intestazioni = oggetto JSON. Esito in window.onDrive(id, stato, testo); stato 0 = rete assente. */
    void richiesta(final String id, final String metodo, final String url, final String intestazioni, final String corpo) {
        rete.execute(new Runnable() {
            public void run() {
                int stato = 0; String testo = "";
                if (!url.startsWith(API)) { stato = -1; testo = "indirizzo non permesso"; }
                else {
                    for (int prova = 0; prova < 2; prova++) {
                        String t = token;
                        if (t == null) { t = tokenSilenzioso(); }
                        if (t == null) { stato = 401; testo = "serve_accesso"; break; }
                        int[] st = new int[1]; testo = http(metodo, url, intestazioni, corpo, t, st); stato = st[0];
                        if (stato != 401) break;
                        try { GoogleAuthUtil.clearToken(act, t); } catch (Exception e) { }
                        token = null;   // token scaduto: se ne chiede un altro senza finestra e si riprova una volta
                    }
                }
                js("window.onDrive&&window.onDrive(" + JSONObject.quote(id) + "," + stato + "," + JSONObject.quote(testo) + ")");
            }
        });
    }

    /** Token nuovo senza finestra, dal thread di rete (attende al massimo 20 secondi). */
    private String tokenSilenzioso() {
        try {
            AuthorizationResult r = com.google.android.gms.tasks.Tasks.await(Identity.getAuthorizationClient(act).authorize(richiesta()), 20, java.util.concurrent.TimeUnit.SECONDS);
            if (r.hasResolution()) return null;
            token = r.getAccessToken();
            return token;
        } catch (Exception e) { return null; }
    }

    private static String http(String metodo, String url, String intestazioni, String corpo, String token, int[] stato) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000); c.setReadTimeout(60000);
            String m = metodo.toUpperCase();
            if (m.equals("PATCH")) { c.setRequestMethod("POST"); c.setRequestProperty("X-HTTP-Method-Override", "PATCH"); }
            else c.setRequestMethod(m);
            c.setRequestProperty("Authorization", "Bearer " + token);
            if (intestazioni != null && intestazioni.length() > 0) {
                JSONObject h = new JSONObject(intestazioni);
                Iterator<String> k = h.keys();
                while (k.hasNext()) { String n = k.next(); c.setRequestProperty(n, h.getString(n)); }
            }
            if (corpo != null && !m.equals("GET") && !m.equals("DELETE")) {
                byte[] b = corpo.getBytes("UTF-8");
                c.setDoOutput(true); c.setFixedLengthStreamingMode(b.length);
                OutputStream o = c.getOutputStream(); o.write(b); o.close();
            }
            stato[0] = c.getResponseCode();
            InputStream in = stato[0] >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) return "";
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] tmp = new byte[16384]; int n;
            while ((n = in.read(tmp)) > 0) buf.write(tmp, 0, n);
            in.close();
            return buf.toString("UTF-8");
        } catch (Exception e) {
            stato[0] = 0; return String.valueOf(e.getMessage());
        } finally { if (c != null) c.disconnect(); }
    }
}
