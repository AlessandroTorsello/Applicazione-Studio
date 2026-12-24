/* ================= SINCRONIZZAZIONE E BACKUP SU GOOGLE DRIVE (5.2, SPEC § 27) =================
   Solo nell'app Android con l'involucro 2.1 o più (AndroidApp.googleDisponibile). Telefono e tablet leggono e riscrivono
   lo stesso file nella cartella «Summum Studium» del Drive di Alessandro; i dati si uniscono con unisciDati (12-unione.js).
   Ogni dispositivo tiene la «base», cioè i dati com'erano all'ultima sincronizzazione riuscita: serve a capire chi ha
   cambiato che cosa. Prima di ogni unione che cambia i dati si tiene una copia (KEY_PRESYNC). I backup giornalieri vanno
   nella stessa cartella, nel formato del backup a mano (importabili da Impostazioni). */
const KEY_SYNC = KEY + '_sync', KEY_SYNC_BASE = KEY + '_sync_base', KEY_PRESYNC = KEY + '_prima_sync';
const SYNC = {
  cartella: 'Summum Studium',
  file: 'sincronizzazione (non toccare).json',
  formato: 'summum-studium-sync',
  ritardo: 15000,          // dopo un salvataggio si aspetta un po': più modifiche vicine vanno in un solo invio
  giorni_backup: 30,       // i backup giornalieri più vecchi vanno nel cestino di Drive, tranne quello del primo del mese
  prefisso_backup: 'summum-studium-backup-'
};
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/', DRIVE_UP = 'https://www.googleapis.com/upload/drive/v3/';
function defaultSync() {
  return { attiva: false, dispositivo: null, nome: '', account: null, cartella: null, file: null, versione: null,
    cambiato: false, salvato_locale: null, ultimo: null, ultimo_backup: null, backup_ora: null, backup_dovuto: false,
    n_sessioni: null, errore: null, conflitti: 0, ultima_unione: null };
}
let SM = (() => { try { return Object.assign(defaultSync(), JSON.parse(localStorage.getItem(KEY_SYNC) || '{}')); } catch (e) { return defaultSync(); } })();
const salvaSM = () => { try { localStorage.setItem(KEY_SYNC, JSON.stringify(SM)); } catch (e) { } };
function driveOk() { try { return !!(window.AndroidApp && AndroidApp.googleDisponibile && AndroidApp.googleDisponibile()); } catch (e) { return false; } }
const syncAttiva = () => SM.attiva && driveOk();

/* --- dati che viaggiano: tutto tranne ciò che resta del dispositivo --- */
function datiSync(d) {
  const o = JSON.parse(JSON.stringify(d));
  UNIONE.locali.forEach(k => delete o[k]); delete o.esportato;
  if (o.impostazioni) UNIONE.locali_impostazioni.forEach(k => delete o.impostazioni[k]);
  return o;
}
function soloLocali(d) {
  const o = {}; UNIONE.locali.forEach(k => { if (d[k] !== undefined) o[k] = d[k]; });
  const imp = {}; UNIONE.locali_impostazioni.forEach(k => { if (d.impostazioni && d.impostazioni[k] !== undefined) imp[k] = d.impostazioni[k]; });
  return { o, imp };
}
/* dati arrivati da Drive + ciò che resta di questo dispositivo */
function conLocali(dati, d) {
  const { o, imp } = soloLocali(d), out = Object.assign({}, dati, o);
  out.impostazioni = Object.assign({}, dati.impostazioni || {}, imp);
  return normalize(out);
}
const leggiBase = () => { try { const t = localStorage.getItem(KEY_SYNC_BASE); return t ? JSON.parse(t) : null; } catch (e) { return null; } };
/* se la base non entra nella memoria la si toglie: la volta dopo l'unione somma i due lati, senza cancellare nulla */
const scriviBase = x => { try { localStorage.setItem(KEY_SYNC_BASE, JSON.stringify(x)); } catch (e) { try { localStorage.removeItem(KEY_SYNC_BASE); } catch (e2) { } } };
const busta = dati => ({ formato: SYNC.formato, v: 1, app: APP_VERSION, dispositivo: SM.dispositivo, nome: SM.nome, salvato: SM.salvato_locale || new Date().toISOString(), dati });
const cmpVer = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

/* --- ponte con l'involucro: risposte asincrone in window.onDrive / window.onGoogle --- */
const attese = new Map(); let nAttese = 0;
window.onDrive = (id, stato, testo) => { const r = attese.get(id); if (r) { attese.delete(id); r({ stato, testo }); } };
window.onGoogle = (id, ok, errore) => { const r = attese.get(id); if (r) { attese.delete(id); r({ ok, errore }); } };
function attendi(avvia, ms) {
  return new Promise(res => {
    const id = 'g' + (++nAttese); attese.set(id, res);
    setTimeout(() => { if (attese.has(id)) { attese.delete(id); res({ stato: 0, ok: false, errore: 'tempo scaduto', testo: 'tempo scaduto' }); } }, ms || 90000);
    try { avvia(id); } catch (e) { attese.delete(id); res({ stato: 0, ok: false, errore: String(e), testo: String(e) }); }
  });
}
const accediGoogle = interattivo => attendi(id => AndroidApp.googleAccedi(id, !!interattivo), interattivo ? 300000 : 60000);
class ErroreDrive extends Error { constructor(tipo, msg) { super(msg || tipo); this.tipo = tipo; } }
async function driveHttp(metodo, url, intest, corpo) {
  const r = await attendi(id => AndroidApp.drive(id, metodo, url, JSON.stringify(intest || {}), corpo == null ? null : corpo));
  if (r.stato === 0) throw new ErroreDrive('rete', 'Nessuna connessione');
  if (r.stato === 401) throw new ErroreDrive('accesso', 'Serve di nuovo il permesso di Google');
  if (r.stato === 404) throw new ErroreDrive('manca', 'File non trovato su Drive');
  if (r.stato < 200 || r.stato >= 300) throw new ErroreDrive('drive', 'Drive ha risposto ' + r.stato + (r.testo ? ': ' + String(r.testo).slice(0, 160) : ''));
  return r.testo || '';
}
const driveJson = async (...a) => { const t = await driveHttp(...a); return t ? JSON.parse(t) : {}; };
const qStr = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
async function cercaFile(q, campi) {
  const r = await driveJson('GET', DRIVE_API + 'files?spaces=drive&pageSize=200&orderBy=createdTime&fields=' + encodeURIComponent('files(' + (campi || 'id,name,version') + ')') + '&q=' + encodeURIComponent(q + ' and trashed=false'));
  return r.files || [];
}
async function creaFile(nome, cartella, testo) {
  const conf = 'summum' + Date.now().toString(36);
  const corpo = `--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nome, parents: [cartella], mimeType: 'application/json' })}\r\n--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${testo}\r\n--${conf}--`;
  return driveJson('POST', DRIVE_UP + 'files?uploadType=multipart&fields=id,version', { 'Content-Type': 'multipart/related; boundary=' + conf }, corpo);
}
const riscriviFile = (id, testo) => driveJson('PATCH', DRIVE_UP + 'files/' + id + '?uploadType=media&fields=id,version', { 'Content-Type': 'application/json; charset=UTF-8' }, testo);
const scaricaFile = id => driveHttp('GET', DRIVE_API + 'files/' + id + '?alt=media');
const versioneFile = id => driveJson('GET', DRIVE_API + 'files/' + id + '?fields=id,version,trashed');
async function assicuraCartella() {
  if (SM.cartella) { try { const m = await driveJson('GET', DRIVE_API + 'files/' + SM.cartella + '?fields=id,trashed'); if (!m.trashed) return SM.cartella; } catch (e) { if (e.tipo !== 'manca') throw e; } }
  const c = await cercaFile(`name=${qStr(SYNC.cartella)} and mimeType=${qStr(FOLDER_MIME)}`);
  SM.cartella = c.length ? c[0].id : (await driveJson('POST', DRIVE_API + 'files?fields=id', { 'Content-Type': 'application/json' }, JSON.stringify({ name: SYNC.cartella, mimeType: FOLDER_MIME }))).id;
  salvaSM(); return SM.cartella;
}
const cercaFileSync = async () => (await cercaFile(`name=${qStr(SYNC.file)} and ${qStr(SM.cartella)} in parents`))[0] || null;
function leggiBusta(testo) {
  const b = JSON.parse(testo);
  if (!b || b.formato !== SYNC.formato || !b.dati || !Array.isArray(b.dati.sessioni)) throw new ErroreDrive('formato', 'Il file di sincronizzazione su Drive non è valido');
  return b;
}

/* --- la sincronizzazione --- */
let syncInCorso = false, syncAncora = false, syncTimer = null, cambi = 0, inUnione = false;
/* chiamata da save(): segna che qui qualcosa è cambiato e programma un invio */
function dopoSalvataggio() {
  if (!SM.attiva || inUnione) return;
  cambi++; SM.cambiato = true; SM.salvato_locale = new Date().toISOString();
  if (SM.n_sessioni != null && D.sessioni.length > SM.n_sessioni) SM.backup_dovuto = true;   // sessione finita: backup del giorno aggiornato
  SM.n_sessioni = D.sessioni.length; salvaSM();
  clearTimeout(syncTimer); syncTimer = setTimeout(() => sincronizza('salvataggio'), SYNC.ritardo);
}
function messaggioErrore(e) {
  if (e && e.tipo === 'vecchia') return e.message;
  if (e && e.tipo === 'accesso') return 'Google chiede di nuovo il permesso: tocca «Ricollega».';
  if (e && e.tipo === 'rete') return 'Nessuna connessione: riprovo alla prossima apertura.';
  return (e && e.message) || String(e);
}
async function sincronizza(motivo) {
  if (!syncAttiva() || datiKO) return false;
  if (syncInCorso) { syncAncora = true; return false; }
  syncInCorso = true; clearTimeout(syncTimer); aggiornaStatoSync();
  let fatto = false;
  try {
    await assicuraCartella();
    if (!SM.file) { const f = await cercaFileSync(); if (!f) throw new ErroreDrive('manca', 'File di sincronizzazione sparito da Drive: scollega e ricollega'); SM.file = f.id; SM.versione = null; }
    let m;
    try { m = await versioneFile(SM.file); } catch (e) { if (e.tipo !== 'manca') throw e; m = { trashed: true }; }
    if (m.trashed) {   // il file è stato cancellato a mano: se ne cerca un altro, altrimenti lo si ricrea con i dati di qui
      const f = await cercaFileSync();
      if (f) { SM.file = f.id; SM.versione = null; m = f; }
      else { const r = await creaFile(SYNC.file, SM.cartella, JSON.stringify(busta(datiSync(D)))); SM.file = r.id; SM.versione = String(r.version); scriviBase(datiSync(D)); SM.cambiato = false; m = r; }
    }
    const gen = cambi, base = leggiBase(), cambiatoRemoto = String(m.version) !== String(SM.versione) || !base;
    if (!cambiatoRemoto && !SM.cambiato) { SM.ultimo = new Date().toISOString(); SM.errore = null; fatto = true; await backupDrive(false); return true; }
    let invia = datiSync(D), rem = null;
    if (cambiatoRemoto) {
      const b = leggiBusta(await scaricaFile(SM.file));
      if (cmpVer(b.app, APP_VERSION) > 0) throw new ErroreDrive('vecchia', `L'altro dispositivo ha Summum Studium ${b.app}: aggiorna l'app anche qui prima di sincronizzare.`);
      rem = datiSync(normalize(b.dati));
      /* da qui fino all'assegnazione di D niente await: le modifiche fatte nel frattempo non si perdono */
      const qui = datiSync(D), vince = (SM.salvato_locale || '') > (b.salvato || '') ? 'loc' : 'rem';
      const u = unisciDati(base, qui, rem, vince);
      SM.conflitti = u.conflitti.length; SM.ultima_unione = { il: new Date().toISOString(), da: b.nome || 'altro dispositivo', conflitti: u.conflitti.slice(0, 20) };
      if (!ugualeJ(u.dati, qui)) {
        try { localStorage.setItem(KEY_PRESYNC, JSON.stringify(D)); } catch (e) { }
        D = conLocali(u.dati, D); inUnione = true; try { save(); } finally { inUnione = false; }
        buildCat(); dopoUnione(b.nome);
      }
      invia = datiSync(D);
    }
    if (!rem || !ugualeJ(invia, rem)) { const r = await riscriviFile(SM.file, JSON.stringify(busta(invia))); SM.versione = String(r.version); }
    else SM.versione = String(m.version);
    scriviBase(invia);
    if (cambi === gen) SM.cambiato = false;
    SM.ultimo = new Date().toISOString(); SM.errore = null; fatto = true;
    await backupDrive(false);
    return true;
  } catch (e) {
    SM.errore = messaggioErrore(e); return false;
  } finally {
    syncInCorso = false; salvaSM(); aggiornaStatoSync();
    if (fatto && SM.cambiato) syncTimer = setTimeout(() => sincronizza('ancora'), SYNC.ritardo);
    if (syncAncora) { syncAncora = false; setTimeout(() => sincronizza('in coda'), 500); }
  }
}
/* dopo un'unione che ha portato dati nuovi: si ridisegna la schermata, tranne durante una sessione o con un foglio aperto */
function dopoUnione(da) {
  PIANO = null;
  const h = location.hash.slice(1).split('/')[0];
  const sicure = ['', 'home', 'history', 'day', 'frag', 'summary', 'analisi', 'frammenti', 'tutti', 'carico', 'settings', 'nuovi'];
  if ($('#sheet.on') || !sicure.includes(h)) { toast('Dati aggiornati da ' + (da || "l'altro dispositivo")); return; }
  render(); toast('Dati aggiornati da ' + (da || "l'altro dispositivo"));
}

/* --- backup giornalieri: uno al giorno, aggiornato a fine sessione; 30 giorni più il primo di ogni mese --- */
async function backupDrive(forza) {
  const oggi = todayStr();
  if (!forza && SM.ultimo_backup === oggi && !SM.backup_dovuto) return false;
  await assicuraCartella();
  const nome = SYNC.prefisso_backup + oggi + '.json', testo = JSON.stringify(datiBackup());
  const f = (await cercaFile(`name=${qStr(nome)} and ${qStr(SM.cartella)} in parents`))[0];
  if (f) await riscriviFile(f.id, testo); else await creaFile(nome, SM.cartella, testo);
  SM.ultimo_backup = oggi; SM.backup_ora = new Date().toISOString(); SM.backup_dovuto = false; salvaSM();
  if (!f) { try { await potaBackup(); } catch (e) { } }
  return true;
}
async function potaBackup() {
  const limite = dayAdd(todayStr(), -SYNC.giorni_backup);
  const l = await cercaFile(`name contains ${qStr(SYNC.prefisso_backup)} and ${qStr(SM.cartella)} in parents`, 'id,name');
  for (const f of l) {
    const m = /(\d{4}-\d{2}-\d{2})\.json$/.exec(f.name || ''); if (!m) continue;
    if (m[1] < limite && !m[1].endsWith('-01')) await driveJson('PATCH', DRIVE_API + 'files/' + f.id + '?fields=id', { 'Content-Type': 'application/json' }, JSON.stringify({ trashed: true }));
  }
}

/* --- collegare e scollegare --- */
function nomeDispositivo() {
  try { const [tipo, modello] = String(AndroidApp.dispositivo()).split('|'); return (tipo === 'tablet' ? 'Tablet' : 'Telefono') + (modello ? ' ' + modello.trim() : ''); } catch (e) { return 'Dispositivo'; }
}
const datiVuoti = d => !d.sessioni.length && !d.riascolti.length && !Object.keys(d.stato_frammenti).length;
async function collegaDrive() {
  if (!driveOk()) { toast("Serve l'app Android aggiornata"); return; }
  if (datiKO) { datiKoSheet(); return; }
  toast('Apro Google…', 4000);
  const a = await accediGoogle(true);
  if (!a.ok) { toast(a.errore === 'annullato' ? 'Collegamento annullato' : 'Google non ha dato il permesso: ' + (a.errore || ''), 5000); SM.errore = a.errore === 'annullato' ? null : 'Accesso non riuscito: ' + (a.errore || ''); salvaSM(); render(); return; }
  try {
    SM.dispositivo = SM.dispositivo || ('d' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); SM.nome = nomeDispositivo();
    try { const u = await driveJson('GET', DRIVE_API + 'about?fields=user(emailAddress)'); SM.account = (u.user || {}).emailAddress || null; } catch (e) { }
    await assicuraCartella();
    const f = await cercaFileSync();
    if (!f) {   // primo dispositivo: i suoi dati diventano quelli su Drive
      SM.salvato_locale = new Date().toISOString();
      const r = await creaFile(SYNC.file, SM.cartella, JSON.stringify(busta(datiSync(D))));
      Object.assign(SM, { attiva: true, file: r.id, versione: String(r.version), cambiato: false, errore: null, n_sessioni: D.sessioni.length, ultimo: new Date().toISOString() });
      scriviBase(datiSync(D)); salvaSM(); await backupDrive(true);
      toast('Collegato a Drive: ora collega anche l\'altro dispositivo', 4000); render(); return;
    }
    const b = leggiBusta(await scaricaFile(f.id));
    if (cmpVer(b.app, APP_VERSION) > 0) throw new ErroreDrive('vecchia', `Su Drive ci sono dati di Summum Studium ${b.app}: aggiorna prima l'app qui.`);
    let scelta = 'drive';
    if (!datiVuoti(D)) {
      const r = await ask({ title: 'Su Drive ci sono già dei dati', text: `Su Drive: ${b.dati.sessioni.length} sessioni, da ${b.nome || 'un altro dispositivo'}. Qui: ${D.sessioni.length} sessioni. Unendoli non si perde nulla: sessioni e voti dei due si sommano.`, ok: 'Unisci i due', alt: 'Tieni solo quelli di Drive', altDanger: true, cancel: 'Annulla' });
      if (!r) { toast('Non collegato'); return; }
      scelta = r === true ? 'unisci' : 'drive';
    }
    try { localStorage.setItem(KEY_PRESYNC, JSON.stringify(D)); } catch (e) { }
    Object.assign(SM, { attiva: true, file: f.id, errore: null, n_sessioni: null });
    if (scelta === 'drive') {
      D = conLocali(normalize(b.dati), D); inUnione = true; try { save(); } finally { inUnione = false; }
      buildCat(); if (taraMemoria()) save();
      SM.versione = String(f.version); SM.cambiato = false; SM.n_sessioni = D.sessioni.length; scriviBase(datiSync(D)); salvaSM();
      toast('Collegato: dati presi da Drive', 3500); render();
    } else {   // unione senza base: somma dei due, poi invio
      try { localStorage.removeItem(KEY_SYNC_BASE); } catch (e) { }
      SM.versione = null; SM.cambiato = true; SM.salvato_locale = new Date().toISOString(); SM.n_sessioni = D.sessioni.length; salvaSM();
      const ok = await sincronizza('collegamento');
      toast(ok ? 'Collegato: dati uniti' : 'Collegato, ma la prima unione non è riuscita: ' + SM.errore, 4000); render();
    }
  } catch (e) { SM.errore = messaggioErrore(e); salvaSM(); toast(SM.errore, 5000); render(); }
}
async function scollegaDrive() {
  const r = await ask({ title: 'Scollegare Google Drive?', text: 'I dati restano qui e su Drive, ma questo dispositivo smette di sincronizzarsi e di fare backup automatici. Potrai ricollegarlo quando vuoi.', ok: 'Scollega', danger: true });
  if (!r) return;
  try { AndroidApp.googleDimentica(); } catch (e) { }
  Object.assign(SM, { attiva: false, file: null, versione: null, errore: null }); salvaSM();
  try { localStorage.removeItem(KEY_SYNC_BASE); } catch (e) { }
  toast('Drive scollegato'); render();
}
async function ricollegaDrive() {
  const a = await accediGoogle(true);
  if (!a.ok) { toast('Permesso non dato' + (a.errore && a.errore !== 'annullato' ? ': ' + a.errore : ''), 4000); return; }
  SM.errore = null; salvaSM(); await sincronizza('ricollega'); render();
}
async function sincronizzaOra() { if (syncInCorso) { toast('Sincronizzazione già in corso'); return; } const ok = await sincronizza('a mano'); toast(ok ? 'Sincronizzato' : SM.errore || 'Non riuscito', 3000); render(); }
async function backupDriveOra() { try { await backupDrive(true); toast('Backup salvato su Drive'); } catch (e) { toast(messaggioErrore(e), 4000); } render(); }
async function annullaUnioneDrive() {
  let prev = null; try { prev = JSON.parse(stored(KEY_PRESYNC)); } catch (e) { }
  if (!prev || !Array.isArray(prev.sessioni)) { toast('Nessuna copia'); return; }
  const r = await ask({ title: "Tornare ai dati di prima dell'ultima unione?", text: `La copia ha ${prev.sessioni.length} sessioni; ora ce ne sono ${D.sessioni.length}. Per non riprendere i dati dell'altro dispositivo alla prossima sincronizzazione, la sincronizzazione si ferma: ricollegala quando vuoi (scegliendo «Tieni solo quelli di Drive» o «Unisci»).`, ok: 'Torna alla copia', danger: true });
  if (!r) return;
  try { localStorage.setItem(KEY_PREIMP, JSON.stringify(D)); } catch (e) { }
  D = normalize(prev); inUnione = true; try { save(); } finally { inUnione = false; }
  buildCat(); Object.assign(SM, { attiva: false, file: null, versione: null }); salvaSM();
  try { localStorage.removeItem(KEY_SYNC_BASE); } catch (e) { }
  toast('Dati di prima ripristinati; sincronizzazione ferma'); render();
}

/* --- quando sincronizzare: all'avvio, tornando nell'app, andando in secondo piano, dopo i salvataggi --- */
function avviaSync() {
  if (!syncAttiva()) return;
  if (SM.n_sessioni == null) { SM.n_sessioni = D.sessioni.length; salvaSM(); }
  setTimeout(() => sincronizza('avvio'), 1500);
}
window.onAndroidRitorno = () => { if (syncAttiva()) setTimeout(() => sincronizza('ritorno'), 800); };
window.onAndroidPausa = () => { if (syncAttiva() && SM.cambiato) sincronizza('pausa'); };

/* --- la scheda nelle Impostazioni --- */
const quando = iso => iso ? new Date(iso).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : 'mai';
function syncCard() {
  if (!driveOk()) return `<section class="card" id="imp-drive"><div class="label">Google Drive</div><p class="small muted" style="margin:0">Sincronizzazione tra telefono e tablet e backup automatici su Drive: solo nell'app Android dalla versione 5.2.</p></section>`;
  if (!SM.attiva) return `<section class="card" id="imp-drive"><div class="label">Google Drive</div>
    <p class="small muted">Telefono e tablet tengono gli stessi dati, e ogni giorno un backup va nella cartella «${esc(SYNC.cartella)}» del tuo Drive. L'app vede solo i file che crea lei.</p>
    ${SM.errore ? `<p class="small" style="color:var(--danger,#c33)">${esc(SM.errore)}</p>` : ''}
    <button class="btn primary" data-act="drivecollega" style="margin:0">Collega Google Drive</button></section>`;
  return `<section class="card" id="imp-drive"><div class="label">Google Drive</div>
    <p class="small muted" id="drivestato">${syncInCorso ? 'Sincronizzazione in corso…' : 'Ultima sincronizzazione: ' + esc(quando(SM.ultimo)) + '.'} Ultimo backup su Drive: ${esc(quando(SM.backup_ora))}.${SM.account ? ' Account: ' + esc(SM.account) + '.' : ''} Questo dispositivo: ${esc(SM.nome || '—')}.</p>
    ${SM.errore ? `<p class="small" style="color:var(--danger,#c33)">${esc(SM.errore)}</p>` : ''}
    ${SM.ultima_unione && SM.ultima_unione.conflitti && SM.ultima_unione.conflitti.length ? `<p class="small muted">Ultima unione con ${esc(SM.ultima_unione.da)}: ${SM.ultima_unione.conflitti.length} ${SM.ultima_unione.conflitti.length === 1 ? 'valore cambiato' : 'valori cambiati'} su entrambi; ha vinto il dispositivo salvato per ultimo.</p>` : ''}
    <button class="btn primary" data-act="drivesync">Sincronizza ora</button>
    <button class="btn" data-act="drivebackup">Salva un backup su Drive adesso</button>
    ${SM.errore && /permesso/.test(SM.errore) ? '<button class="btn" data-act="drivericollega">Ricollega</button>' : ''}
    ${stored(KEY_PRESYNC) ? '<button class="btn" data-act="driveannulla">Annulla l\'ultima unione</button>' : ''}
    <button class="btn danger" data-act="drivescollega" style="margin:0">Scollega</button></section>`;
}
/* la scheda si ridisegna da sola (stato, errori, pulsanti) se è sullo schermo */
function aggiornaStatoSync() {
  const el = $('#imp-drive'); if (!el) return;
  const t = document.createElement('div'); t.innerHTML = syncCard(); el.replaceWith(t.firstElementChild);
}
