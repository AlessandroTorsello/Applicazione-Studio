package app.circuiti.studio;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.ArrayList;

/**
 * Involucro Android di Summum Studium (pacchetto app.circuiti.studio: non cambiarlo mai).
 *
 * Versione 2 dell'involucro (app 5.2.0). Rispetto alla 1.0 (ricostruita dal classes.dex originale,
 * stesso comportamento) aggiunge:
 *  - microfono per il gira pagine: risponde a getUserMedia chiedendo RECORD_AUDIO a runtime;
 *  - scelta di file con tipi (PDF, immagini) e scelta multipla;
 *  - tasti del volume e tasti multimediali (molti pedali Bluetooth) inoltrati a JavaScript
 *    solo quando l'app li chiede (AndroidApp.captureKeys(true));
 *  - schermo intero (AndroidApp.fullscreen(true));
 *  - i file dell'APK anche da https://appassets.androidplatform.net/assets/… (con CORS aperto): fetch non legge
 *    file://, e i modelli dell'OMR (assets/omr/) si caricano così. La pagina resta su file://, quindi i dati
 *    salvati (localStorage, IndexedDB) non cambiano.
 * Versione 2.1 (app 5.2.0): accesso a Google Drive per sincronizzazione e backup (GoogleDrive.java), avvisi
 * window.onAndroidPausa / window.onAndroidRitorno quando l'app va in secondo piano o torna.
 * Versione 2.2 (app 5.5.0): file binari scritti a pezzi (fileApri, fileScrivi, fileChiudi) per le registrazioni.
 * Compilazione: android/compila_involucro.sh
 */
public class MainActivity extends Activity {
    private static final int REQ_SAVE = 1;
    private static final int REQ_OPEN = 2;
    private static final int REQ_MIC = 3;
    private static final int REQ_FILE = 4;

    private ValueCallback<Uri[]> fileCallback;
    private String pendingSave;
    private OutputStream fileOut;   // file binario scritto a pezzi (registrazioni, dalla 2.2)
    private PermissionRequest pendingMic;
    private WebView web;
    private boolean captureKeys = false;
    private GoogleDrive drive;

    @Override
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F1216);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        drive = new GoogleDrive(this, web);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("file:")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                String path = u.getPath();
                if (!ASSETS_HOST.equals(u.getHost()) || path == null || !path.startsWith("/assets/") || path.contains("..")) return null;
                Map<String, String> h = new HashMap<String, String>();
                h.put("Access-Control-Allow-Origin", "*");
                try {
                    InputStream in = getAssets().open(path.substring(8));
                    return new WebResourceResponse(mime(path), null, 200, "OK", h, in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                ArrayList<String> tipi = new ArrayList<String>();
                String[] accept = params == null ? null : params.getAcceptTypes();
                if (accept != null) {
                    for (String a : accept) {
                        if (a == null) continue;
                        for (String t : a.split(",")) {
                            t = t.trim();
                            if (t.equals(".pdf")) t = "application/pdf";
                            else if (t.equals(".json")) t = "application/json";
                            else if (t.startsWith(".")) continue;
                            if (t.length() > 0 && !tipi.contains(t)) tipi.add(t);
                        }
                    }
                }
                if (tipi.size() == 1) intent.setType(tipi.get(0));
                else {
                    intent.setType("*/*");
                    if (tipi.size() > 1) intent.putExtra(Intent.EXTRA_MIME_TYPES, tipi.toArray(new String[0]));
                }
                if (params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE)
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(intent, REQ_OPEN);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(new Runnable() {
                    public void run() { chiediMicrofono(req); }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest req) {
                if (pendingMic == req) pendingMic = null;
            }
        });
        setContentView(web);
        if (bundle == null) web.loadUrl("file:///android_asset/index.html");
        else web.restoreState(bundle);
    }

    private static final String ASSETS_HOST = "appassets.androidplatform.net";

    private static String mime(String p) {
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webp")) return "image/webp";
        return "application/octet-stream";
    }

    private boolean chiedeSoloAudio(PermissionRequest req) {
        String[] r = req.getResources();
        if (r == null || r.length == 0) return false;
        for (String x : r) if (!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) return false;
        return true;
    }

    private void chiediMicrofono(PermissionRequest req) {
        if (!chiedeSoloAudio(req)) { req.deny(); return; }
        if (Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            return;
        }
        if (pendingMic != null) pendingMic.deny();
        pendingMic = req;
        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code != REQ_MIC || pendingMic == null) return;
        boolean ok = results != null && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (ok) pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else pendingMic.deny();
        pendingMic = null;
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.evaluateJavascript("window.onAndroidPausa&&window.onAndroidPausa()", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.onAndroidRitorno&&window.onAndroidRitorno()", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle bundle) {
        super.onSaveInstanceState(bundle);
        web.saveState(bundle);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    private String tasto(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_VOLUME_DOWN: return "volgiu";
            case KeyEvent.KEYCODE_VOLUME_UP: return "volsu";
            case KeyEvent.KEYCODE_MEDIA_NEXT: return "avanti";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: return "indietro";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return "playpausa";
            default: return null;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent ev) {
        if (captureKeys) {
            String t = tasto(ev.getKeyCode());
            if (t != null) {
                if (ev.getAction() == KeyEvent.ACTION_DOWN && ev.getRepeatCount() == 0)
                    web.evaluateJavascript("window.onAndroidKey&&window.onAndroidKey('" + t + "')", null);
                return true;
            }
        }
        return super.dispatchKeyEvent(ev);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (drive != null && drive.risultato(req, res, data)) return;
        if (req == REQ_OPEN && fileCallback != null) {
            Uri[] uris = null;
            if (res == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    uris = new Uri[clip.getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    uris = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
            return;
        }
        if (req == REQ_FILE) {
            boolean ok = false;
            chiudiFile();
            if (res == RESULT_OK && data != null && data.getData() != null) {
                try { fileOut = getContentResolver().openOutputStream(data.getData(), "wt"); ok = fileOut != null; } catch (Exception e) { fileOut = null; }
            }
            web.evaluateJavascript("window.onAndroidFile&&window.onAndroidFile(" + ok + ")", null);
            return;
        }
        if (req == REQ_SAVE) {
            boolean ok = res == RESULT_OK && data != null && data.getData() != null && pendingSave != null;
            if (ok) {
                try {
                    OutputStream out = getContentResolver().openOutputStream(data.getData());
                    out.write(pendingSave.getBytes("UTF-8"));
                    out.close();
                } catch (Exception e) { ok = false; }
            }
            pendingSave = null;
            Toast.makeText(this, ok ? "Backup salvato" : "Backup non salvato", Toast.LENGTH_SHORT).show();
            web.evaluateJavascript("window.onAndroidSave&&window.onAndroidSave(" + ok + ")", null);
        }
    }

    private synchronized boolean chiudiFile() {
        if (fileOut == null) return false;
        try { fileOut.close(); return true; } catch (Exception e) { return false; } finally { fileOut = null; }
    }

    private synchronized boolean scriviFile(String base64) {
        if (fileOut == null) return false;
        try { fileOut.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)); return true; } catch (Exception e) { return false; }
    }

    class Bridge {
        /** Chiede dove salvare un file binario; risponde con window.onAndroidFile(true/false). Poi fileScrivi (pezzi in base64) e fileChiudi. */
        @JavascriptInterface
        public void fileApri(final String name, final String mime) {
            runOnUiThread(new Runnable() {
                public void run() {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(mime);
                    intent.putExtra(Intent.EXTRA_TITLE, name);
                    try { startActivityForResult(intent, REQ_FILE); }
                    catch (Exception e) { web.evaluateJavascript("window.onAndroidFile&&window.onAndroidFile(false)", null); }
                }
            });
        }

        @JavascriptInterface
        public boolean fileScrivi(String base64) { return scriviFile(base64); }

        @JavascriptInterface
        public boolean fileChiudi() { return chiudiFile(); }

        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void saveFile(final String name, final String content) {
            runOnUiThread(new Runnable() {
                public void run() {
                    pendingSave = content;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE, name);
                    try { startActivityForResult(intent, REQ_SAVE); } catch (Exception e) { pendingSave = null; }
                }
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Circuiti", text));
        }

        @JavascriptInterface
        public String version() { return "2.2.0"; }

        /** true se l'involucro sa collegarsi a Google Drive (dalla versione 2.1). */
        @JavascriptInterface
        public boolean googleDisponibile() { return true; }

        @JavascriptInterface
        public void googleAccedi(String id, boolean interattivo) { drive.accedi(id, interattivo); }

        @JavascriptInterface
        public void googleDimentica() { drive.dimentica(); }

        @JavascriptInterface
        public void drive(String id, String metodo, String url, String intestazioni, String corpo) { drive.richiesta(id, metodo, url, intestazioni, corpo); }

        /** «tablet» o «telefono» (larghezza minima dello schermo) e il modello, per riconoscere i dispositivi. */
        @JavascriptInterface
        public String dispositivo() {
            boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= 600;
            return (tablet ? "tablet" : "telefono") + "|" + Build.MANUFACTURER + " " + Build.MODEL;
        }

        /** true se l'involucro sa dare il microfono alla pagina (dalla versione 2). */
        @JavascriptInterface
        public boolean hasMic() { return true; }

        @JavascriptInterface
        public void captureKeys(boolean on) { captureKeys = on; }

        @JavascriptInterface
        public void fullscreen(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    View d = getWindow().getDecorView();
                    if (on) d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
                    else d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                }
            });
        }
    }
}
