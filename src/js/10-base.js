'use strict';
/* Summum Studium (fino alla 3.0 «Circuiti di studio») — versione 3. Catalogo in CATALOGO (sola lettura, testi mostrati così come sono). */
const APP_VERSION = '5.4.0';
/* 3.6: slot e andate oltre i pulsanti (2-5) si scrivono a mano entro questi limiti; le andate partono da 2. */
const LIM = { slot: [2, 20], andate: [2, 12] };
const LEZIONE = 'lezione-pratica';   // «brano» delle lezioni pratiche: solo tempo
/* Stili: i colori qui servono solo per l'anteprima nelle Impostazioni; quelli veri sono in stili.css. */
const SANS = "system-ui,sans-serif";
const STILI = [
  { id: 'quadrante', nome: 'Quadrante', descr: 'Il design della 4.0: nero e azzurro, in chiaro carta e arancione', titoli: "'Inter'," + SANS, testo: "'Inter'," + SANS, ui: "'Inter'," + SANS, raggio: '16px',
    scuro: ['#000000', '#e9edf1', '#7dd3fc', '#041019'], chiaro: ['#f6f3ec', '#1b1a17', '#c96442', '#ffffff'] },
  { id: 'essenziale', nome: 'Essenziale', descr: 'Inter, bianco e nero', titoli: "'Inter'," + SANS, testo: "'Inter'," + SANS, ui: "'Inter'," + SANS, raggio: '10px',
    scuro: ['#0b0c0e', '#f3f4f6', '#f3f4f6', '#0b0c0e'], chiaro: ['#ffffff', '#111214', '#111214', '#ffffff'] },
  { id: 'spartito', nome: 'Spartito', descr: 'Con le grazie, carta e inchiostro', titoli: "'Source Serif 4',Georgia,serif", testo: "'Source Serif 4',Georgia,serif", ui: "'Inter'," + SANS, raggio: '4px',
    scuro: ['#16130f', '#efe7d8', '#e6d3ad', '#231d14'], chiaro: ['#f4efe4', '#221d16', '#7b1e2b', '#fff8ee'] },
  { id: 'salvia', nome: 'Salvia', descr: 'Manrope, morbido e verde', titoli: "'Manrope'," + SANS, testo: "'Manrope'," + SANS, ui: "'Manrope'," + SANS, raggio: '999px',
    scuro: ['#0f1512', '#e9f0ec', '#93d6b4', '#0c1a14'], chiaro: ['#eef3ee', '#16201b', '#2c6a51', '#ffffff'] },
  { id: 'inchiostro', nome: 'Inchiostro', descr: 'Titoli Fraunces, accento vermiglio', titoli: "'Fraunces',Georgia,serif", testo: "'Inter'," + SANS, ui: "'Inter'," + SANS, raggio: '2px',
    scuro: ['#111110', '#f5f1e8', '#f5f1e8', '#111110'], chiaro: ['#fffdf8', '#151514', '#151514', '#fffdf8'] },
  { id: 'ambra', nome: 'Ambra', descr: 'Lo stile della versione 2.0', titoli: SANS, testo: SANS, ui: SANS, raggio: '12px',
    scuro: ['#0f1216', '#eef1f5', '#f2b84b', '#1a1405'], chiaro: ['#f6f4ef', '#14161a', '#9a5b00', '#ffffff'] }
];
const STILE_PREDEFINITO = 'quadrante';
const KEY = 'circuiti_studio_v2';          // stessa chiave dalla versione 1, anche dopo il cambio di nome: i dati restano leggibili
const KEY_PRE2 = KEY + '_prima_della_2';   // copia di sicurezza fatta al primo avvio della 2.0
const KEY_PREIMP = KEY + '_prima_import';  // copia fatta prima di ogni importazione
const KEY_KO = KEY + '_illeggibile';        // 4.9.4: copia di un salvataggio che l'app non riesce a leggere
const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pad = n => String(n).padStart(2, '0');
/* «il 90%» ma «l'85%», «al 90%» ma «all'8%»: davanti a otto, undici e ottanta l'articolo si elide */
const percArt = (prep, n) => (n === 8 || n === 11 || (n >= 80 && n < 90) ? { il: "l'", al: "all'", del: "dell'" }[prep] : prep + ' ') + n + '%';

/* ---------------- dati utente ---------------- */
function defaultData() {
  return {
    versione: 3,
    frammenti_utente: [], brani_utente: [], famiglie_utente: [], brani_nascosti: [],
    catalogo_importato: { brani: [], frammenti: [], famiglie: [], sigle: [] },
    impostazioni: { tema: 'scuro', testo: 'normale', stile: STILE_PREDEFINITO, ultimo_export: null, visto_versione: null },
    target: {},
    stato: {}, frammenti_nascosti: [],         // stato di partenza del brano (nuovo o consolidato); frammenti tolti dagli elenchi
    stato_frammenti: {}, da_testare: [], esiti_nuovi: [],   // 3.7: stato del singolo frammento, coda «Nuovi da testare», esiti Regge/Non regge
    storia_frammenti: [],   // 4.2: divisioni, unioni, modifiche di battute, frammenti aggiunti, nascosti o ripristinati
    cicli: {},    // 4.3: cicli di studio per frammento { fid: { n, m, dal, ora, app } }
    bilancio: { giorno: null, voci: {} },   // 4.8: passaggi spostati dal bilanciamento all'apertura del giorno { fid: { d: data del voto, fino } }
    rinvii: [],   // 4.2.1: passaggi rinviati a mano { frammento, il, ora, giorni, fino, app, tolto? }
    cestino: [],      // 5.0: sessioni scartate o eliminate negli ultimi 30 giorni (55-cestino.js)
    rimasti: null,    // 5.0: circuiti preparati e non suonati { sid, data, circuiti: [{ andate, slot: [fid] }] } (40-sessione.js)
    unioni_no: [],    // 5.0: unioni proposte e rifiutate { a, b, il } (50-storico.js)
    memoria: null,    // 5.1: taratura delle pause sui ritest { v, d, n, s, cala, tiene, pronto, brani, prima } (46-memoria.js)
    livelli: {}, riascolti: [], metrica: {},   // livelli: dati della 3.0-3.1, conservati ma non più usati (dalla 3.2 il voto in decimi si calcola dal registro e da riascolti)
    sessione_aperta: null, sessioni: [],
    bozza: { selezionati: [], circuiti: [], circuiti_lib: [], brani_liberi: [], cfg: { tipo: 'circuito', slot: 3, andate: 3, modo: 'scritti' } }
  };
}
/* Porta qualsiasi salvataggio (anche della versione 1) alla forma attuale, senza togliere nulla. */
function normalize(d) {
  const def = defaultData();
  const out = Object.assign(def, d || {});
  out.impostazioni = Object.assign(defaultData().impostazioni, (d && d.impostazioni) || {});
  out.catalogo_importato = Object.assign(defaultData().catalogo_importato, (d && d.catalogo_importato) || {});
  out.bozza = Object.assign(defaultData().bozza, (d && d.bozza) || {});
  out.bozza.cfg = Object.assign(defaultData().bozza.cfg, out.bozza.cfg || {});
  ['frammenti_utente', 'brani_utente', 'famiglie_utente', 'sessioni', 'brani_nascosti', 'frammenti_nascosti', 'da_testare', 'esiti_nuovi', 'storia_frammenti', 'rinvii', 'cestino', 'unioni_no'].forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
  delete out.esportato;   // 4.2: parte solo del file di backup (elenco dei frammenti, rinomine, stati), si ricalcola a ogni backup
  ['frammenti_utente', 'brani_utente', 'famiglie_utente'].forEach(k => { out[k] = out[k].filter(x => x && typeof x === 'object' && x.id != null); });   // 4.9.4: una voce vuota non blocca l'avvio
  out.rinvii = out.rinvii.filter(r => r && r.frammento);
  out.cestino = out.cestino.filter(x => x && x.ses && typeof x.ses === 'object' && Array.isArray(x.ses.log));
  out.unioni_no = out.unioni_no.filter(x => x && x.a && x.b);
  if (!out.rimasti || !Array.isArray(out.rimasti.circuiti)) out.rimasti = null;
  out.memoria = validaMemoria(out.memoria);
  ['selezionati', 'circuiti', 'circuiti_lib', 'brani_liberi'].forEach(k => { if (!Array.isArray(out.bozza[k])) out.bozza[k] = []; });
  ['target', 'livelli', 'metrica', 'stato', 'stato_frammenti', 'cicli', 'bilancio'].forEach(k => { if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {}; });
  if (!Array.isArray(out.riascolti)) out.riascolti = [];
  out.riascolti = out.riascolti.filter(v => v && v.frammento && v.data);
  out.da_testare = out.da_testare.filter(x => x && x.frammento && /^\d{4}-\d{2}-\d{2}$/.test(x.data || ''));
  out.riascolti.forEach(v => { if (v.scala !== 10) { if ([1, 2, 3].includes(v.voto)) { v.da3 = v.voto; v.voto = { 1: 3, 2: 7, 3: 10 }[v.voto]; } v.scala = 10; v.fonte = v.fonte || 'riascolto'; } });   // 3.2: voti di riascolto 1-3 in decimi
  out.sessioni = out.sessioni.filter(s => s && typeof s === 'object');
  out.sessioni.forEach(s => { if (!Array.isArray(s.log)) s.log = []; if (!Array.isArray(s.circuiti)) s.circuiti = []; });
  const S = out.sessione_aperta;
  if (S && (typeof S !== 'object' || !S.timer || !Array.isArray(S.log))) out.sessione_aperta = null;
  out.versione = 3;
  return rinominaFrammenti(out);
}
/* 4.1: frammenti del catalogo ridivisi (Nabucco, frammenti di 8-16 battute al posto di quelli da 3-6). Stati, voti,
   storico, coda dei nuovi e bozza passano al nuovo frammento che contiene le vecchie battute; non si perde nulla.
   Un frammento nuovo è consolidato solo se lo erano tutti i vecchi che contiene. */
function rinominaFrammenti(out) {
  const R = (typeof CATALOGO !== 'undefined' && CATALOGO.rinomina_frammenti) || {};
  const vecchi = Object.keys(R);
  if (!vecchi.length) return out;
  const raw = JSON.stringify(out);
  if (!vecchi.some(id => raw.includes('"' + id + '"'))) return out;
  const nuoviId = new Set();
  vecchi.forEach(o => { if (out.stato_frammenti[o] !== undefined) nuoviId.add(R[o]); });
  nuoviId.forEach(n => {
    const parti = vecchi.filter(o => R[o] === n);
    out.stato_frammenti[n] = parti.every(o => out.stato_frammenti[o] === 'consolidato') ? 'consolidato' : 'nuovo';
  });
  vecchi.forEach(o => delete out.stato_frammenti[o]);
  out.frammenti_utente = out.frammenti_utente.filter(f => !R[f.id]);   // copie modificate dei vecchi frammenti del catalogo
  const map = v => (typeof v === 'string' && R[v]) ? R[v] : v;
  const walk = x => {
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') { const o = {}; Object.keys(x).forEach(k => { o[map(k)] = walk(x[k]); }); return o; }
    return map(x);
  };
  ['riascolti', 'sessioni', 'da_testare', 'esiti_nuovi', 'famiglie_utente', 'livelli', 'metrica', 'target', 'bozza', 'sessione_aperta', 'frammenti_utente', 'rinvii', 'cicli', 'cestino', 'rimasti', 'unioni_no']
    .forEach(k => { if (out[k] != null) out[k] = walk(out[k]); });
  const uniq = a => [...new Set(a)];
  out.frammenti_nascosti = out.frammenti_nascosti.filter(id => !R[id]);   // un vecchio pezzo nascosto non nasconde il frammento lungo
  out.bozza.selezionati = uniq(out.bozza.selezionati);
  const visti = new Set(); out.da_testare = out.da_testare.filter(x => !visti.has(x.frammento) && visti.add(x.frammento));
  return out;
}
let storageOk = true, arrivaDaV1 = false;
/* 4.9.4: se il salvataggio c'è ma non si legge, non si tocca. datiKO blocca ogni scrittura finché non ripristini un backup o
   azzeri i dati; il testo originale resta in KEY e in KEY_KO, e si può salvare in un file. */
let datiKO = null;
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return defaultData();
    const d = JSON.parse(raw);
    if (!d.impostazioni || !d.impostazioni.visto_versione) {
      arrivaDaV1 = true;
      try { if (!localStorage.getItem(KEY_PRE2)) localStorage.setItem(KEY_PRE2, raw); } catch (e) { }
    }
    return normalize(d);
  } catch (e) {
    storageOk = false;
    if (raw) { datiKO = raw; try { localStorage.setItem(KEY_KO, raw); } catch (e2) { } }
    return defaultData();
  }
}
let D = load();
var PIANO = null;   // 4.8: piano del carico (48-carico.js), si ricalcola dopo ogni salvataggio
function save() {
  PIANO = null;
  if (datiKO) return false;   // i dati originali non si sovrascrivono
  if (D.sessione_aperta) D.sessione_aperta.timer.seen = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(D)); storageOk = true; try { dopoSalvataggio(); } catch (e) { } return true; }   // 5.2: sincronizzazione (66-sync.js)
  catch (e) { storageOk = false; toast('Salvataggio non riuscito: esporta subito i dati da Impostazioni'); return false; }
}

/* ---------------- catalogo effettivo ---------------- */
let C;
function mergeBy(key, ...lists) { const m = new Map(); lists.forEach(l => (l || []).forEach(x => x && x[key] != null && m.set(x[key], x))); return [...m.values()]; }
function buildCat() {
  const imp = D.catalogo_importato || {};
  const brani = mergeBy('id', CATALOGO.brani, imp.brani, D.brani_utente);
  /* I frammenti dell'utente con lo stesso id di uno del catalogo lo sostituiscono (frammento modificato);
     quelli nascosti restano leggibili per lo storico (C.F) ma escono dagli elenchi (C.frammenti). */
  const tutti = mergeBy('id', CATALOGO.frammenti, imp.frammenti, D.frammenti_utente);
  const fnasc = new Set(D.frammenti_nascosti), frammenti = tutti.filter(f => !fnasc.has(f.id));
  const orig = new Map(mergeBy('id', CATALOGO.frammenti, imp.frammenti).map(f => [f.id, f]));
  const famiglie = mergeBy('id', CATALOGO.famiglie, imp.famiglie, D.famiglie_utente);
  const sigle = mergeBy('sigla', CATALOGO.sigle, imp.sigle);
  const userIds = new Set(D.frammenti_utente.map(f => f.id));
  const hidden = new Set(D.brani_nascosti);
  C = {
    brani, frammenti, famiglie, sigle, userIds, hidden, fnasc, orig,
    braniVis: brani.filter(b => !hidden.has(b.id)),
    braniUtente: new Set(D.brani_utente.map(b => b.id)),
    priorita: [...CATALOGO.priorita].sort((a, b) => a.n - b.n),
    F: new Map(tutti.map(f => [f.id, f])),
    B: new Map(brani.map(b => [b.id, b])),
    FAM: new Map(famiglie.map(f => [f.id, f])),
    S: new Map(sigle.map(s => [s.sigla, s]))
  };
  const names = sigle.map(s => s.sigla).sort((a, b) => b.length - a.length).map(reEsc);
  C.sigRe = new RegExp('(?<![\\p{L}\\p{N}_])(' + names.join('|') + ')(?![\\p{L}\\p{N}_])', 'gu');
}
buildCat();
const branoNome = id => id === LEZIONE ? 'Lezione pratica' : (C.B.get(id) || {}).nome || id || '—';
const branoCorto = id => branoNome(id).split(',')[0];
/* 3.7.1: brani raggruppati (es. «Scriabin op. 9»: Preludio e Notturno). I brani vicini con lo stesso «gruppo»
   finiscono dentro un solo elenco che si apre; gli altri restano come sono. */
const openGruppi = new Set();
const perGruppo = (brani, riga) => { let out = '', i = 0;
  while (i < brani.length) { const g = brani[i].gruppo; if (!g) { out += riga(brani[i]); i++; continue; }
    let j = i; while (j < brani.length && brani[j].gruppo === g) j++;
    out += `<details class="grp" data-gruppo="${esc(g)}" ${openGruppi.has(g) ? 'open' : ''}><summary><span class="grow">${esc(g)}</span><span class="small muted">${j - i} brani</span></summary><div class="grpbody">${brani.slice(i, j).map(riga).join('')}</div></details>`;
    i = j; }
  return out; };
const gruppiToggle = () => $$('details.grp').forEach(d => d.addEventListener('toggle', () => { d.open ? openGruppi.add(d.dataset.gruppo) : openGruppi.delete(d.dataset.gruppo); }));
const fr = id => C.F.get(id);
// Le priorità sono proprie di ogni brano: il n. 1 dell'op. 111 non è il n. 1 del Mephisto.
const PRIO_GENERICHE = [1, 2, 3, 4, 5, 6, 7].map(n => ({ n, nome: 'Priorità ' + n, perche: '' }));
const prioDi = bid => { const b = C.B.get(bid); if (b && C.braniUtente.has(bid) && !(Array.isArray(b.priorita) && b.priorita.length)) return PRIO_GENERICHE.map(p => ({ ...p }));
  return [...((b && Array.isArray(b.priorita) && b.priorita.length ? b.priorita : CATALOGO.priorita) || [])].sort((x, y) => x.n - y.n); };
const frLabel = id => { const f = fr(id); return f ? f.battute : id; };

/* Testo del catalogo: verbatim, righe separate, prefisso "bb. X-Y:" in evidenza, sigle cliccabili */
function linkSigle(h) { return h.replace(C.sigRe, s => `<button type="button" class="sig" data-sigla="${s}">${s}</button>`); }
function fmtText(t) {
  if (t == null || t === '') return '<span class="muted">—</span>';
  return '<span class="txt">' + String(t).split('\n').map(line => {
    const m = line.match(/^(bb?\.\s*\d[^:]{0,30}:)\s?([\s\S]*)$/);
    if (m) return `<span class="line"><span class="bb">${esc(m[1])}</span> ${linkSigle(esc(m[2]))}</span>`;
    return `<span class="line">${linkSigle(esc(line))}</span>`;
  }).join('') + '</span>';
}
function andataKey(f, n) {
  const A = (f && f.andate) || {};
  if (A[String(n)]) return String(n);
  // andata 3 = andata 1, andata 4 = andata 2 (e andata 5 = andata 1), salvo testi propri
  const alt = n % 2 === 1 ? '1' : '2';
  return A[alt] ? alt : null;
}

/* ---------------- tempo e date ---------------- */
function dstr(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const todayStr = () => dstr(new Date());
const dparse = s => new Date(s + 'T12:00:00');
const dayAdd = (s, n) => { const d = dparse(s); d.setDate(d.getDate() + n); return dstr(d); };
const fmtDateLong = s => dparse(s).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtDateShort = s => dparse(s).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtDayMonth = s => dparse(s).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const fmtTime = iso => iso ? new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
function fmtMin(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h} h ${pad(m)} min`;
  if (m) return `${m} min${s ? ' ' + pad(s) + ' s' : ''}`;
  return s ? `${s} s` : '0 min';
}
/* Come fmtMin ma senza secondi sopra il minuto: per totali e grafici. */
function fmtMinRound(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec < 60) return sec ? `${sec} s` : '0 min';
  const m = Math.round(sec / 60), h = Math.floor(m / 60);
  return h ? `${h} h ${pad(m % 60)} min` : `${m} min`;
}
function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
function weekStart(s) { const d = dparse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dstr(d); }
function fmtAgo(date) {
  const n = Math.round((dparse(todayStr()) - dparse(date)) / 864e5);
  if (n <= 0) return 'oggi'; if (n === 1) return 'ieri'; if (n < 60) return `${n} giorni fa`;
  return fmtDayMonth(date);
}

/* ---------------- fogli, pannello, conferme ---------------- */
/* Un foglio aperto aggiunge un passo alla cronologia: il tasto Indietro del telefono lo chiude
   invece di cambiare schermata. */
let toastT;
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.remove('az'); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 2200); }
/* 5.0: messaggio con un tasto (per esempio «Annulla»), che resta qualche secondo in più. */
function toastAzione(msg, lab, fn, ms) {
  toast(msg, ms || 8000);
  const t = $('#toast'), b = document.createElement('button'); b.type = 'button'; b.textContent = lab;
  b.addEventListener('click', () => { t.classList.remove('on', 'az'); clearTimeout(toastT); fn(); });
  t.appendChild(b); t.classList.add('az');
}
let ovOpen = false, ovBackT = null, askResolve = null, pendingNav = null;
function ovConsume() { const had = ovOpen || ovBackT != null; ovOpen = false; if (ovBackT) { clearTimeout(ovBackT); ovBackT = null; } return had; }
function ovPush() {
  if (ovBackT) { clearTimeout(ovBackT); ovBackT = null; ovOpen = true; return; }
  if (!ovOpen) { try { history.pushState({ ov: 1 }, ''); ovOpen = true; } catch (e) { ovOpen = false; } }
}
function ovHide() {
  $('#sheet').classList.remove('on'); $('#panel').classList.remove('on'); $('#ov').classList.remove('on');
  if (askResolve) { const r = askResolve; askResolve = null; r(null); }
}
function closeOverlays() {
  ovHide();
  if (ovOpen) { ovOpen = false; ovBackT = setTimeout(() => { ovBackT = null; history.back(); }, 0); }
}
window.addEventListener('popstate', () => {
  if (pendingNav) { flushNav(); return; }
  if (ovOpen) { ovOpen = false; ovHide(); }
});
let foglioDa = 0;   // quando si è aperto il foglio
function openSheet(html, bind) {
  foglioDa = performance.now();
  if (askResolve) { const r = askResolve; askResolve = null; r(null); }
  const sh = $('#sheet'); sh.innerHTML = `<div class="inner">${html}</div>`; sh.scrollTop = 0;
  $('#panel').classList.remove('on');
  sh.classList.add('on'); $('#ov').classList.add('on'); ovPush();
  if (bind) bind(sh);
  bindScores(sh);
}
const closeSheet = closeOverlays;
function openPanel(sigla) {
  const s = C.S.get(sigla); if (!s) return;
  const p = $('#panel');
  p.innerHTML = `<div class="row" style="align-items:center"><div class="sg">${esc(s.sigla)}</div><button class="btn inline" data-act="closepanel" style="flex:0;margin:0">Chiudi</button></div>
  <h3>${esc(s.nome)}</h3>
  <div class="lbl">Come si fa</div><p>${fmtText(s.come_si_fa)}</p>
  <div class="lbl">Cosa allena</div><p>${fmtText(s.cosa_allena)}</p>
  <div class="lbl">Origine</div><p>${esc(s.origine)}</p>`;
  p.scrollTop = 0; p.classList.add('on'); $('#ov').classList.add('on'); ovPush();
}
function closePanel() { $('#panel').classList.remove('on'); if (!$('#sheet').classList.contains('on')) closeOverlays(); }
/* Conferma dentro l'app (al posto delle finestre di sistema). Restituisce true, 'alt' oppure null. */
function ask(o) {
  return new Promise(res => {
    openSheet(`<h2>${esc(o.title)}</h2>${o.text ? `<p class="asktext">${esc(o.text)}</p>` : ''}${o.html || ''}
      <button class="btn ${o.danger ? 'dangerfill' : 'primary'} xl" id="ask-ok">${esc(o.ok || 'Conferma')}</button>
      ${o.alt ? `<button class="btn ${o.altDanger ? 'danger' : ''}" id="ask-alt">${esc(o.alt)}</button>` : ''}
      <button class="btn" id="ask-no">${esc(o.cancel || 'Annulla')}</button>`, sh => {
      askResolve = res;
      const done = v => { askResolve = null; closeOverlays(); res(v); };
      $('#ask-ok', sh).addEventListener('click', () => done(true));
      $('#ask-no', sh).addEventListener('click', () => done(null));
      if (o.alt) $('#ask-alt', sh).addEventListener('click', () => done('alt'));
    });
  });
}
function header(title, sub, backTo) {
  return `<header class="top"><button class="back" data-act="back" data-h="${backTo || '#home'}" aria-label="Indietro">‹</button><div style="flex:1;min-width:0"><h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div></header>`;
}
function topbar(title, sub) {
  return `<header class="top"><div style="flex:1;min-width:0"><h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div></header>`;
}
/* Passi della creazione di una sessione: mostra dove sei e cosa manca. */
function steps(list, cur) {
  return `<ol class="steps">${list.map((t, i) => `<li class="${i < cur ? 'done' : i === cur ? 'cur' : ''}"><span>${i < cur ? '✓' : i + 1}</span>${esc(t)}</li>`).join('')}</ol>`;
}
const ICO = {
  home: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  history: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>',
  analisi: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  leggio: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 13h6M9 16h4"/>'
};
/* 5.0: «Analisi» (carico, brani, passaggi) al posto di «Sigle e regole», che ora si apre da Impostazioni (chiesto da Alessandro il
   22/12/2026). Il tasto riapre l'ultima delle sue tre schede. */
/* 5.2: «Gira pagine» (64-girapagine.js), chiesta da Alessandro il 24/12/2026 come sezione a sé. */
const TABS = [['home', 'Oggi'], ['history', 'Storico'], ['leggio', 'Gira pagine'], ['analisi', 'Analisi'], ['settings', 'Impostazioni']];
let analisiTab = 'carico';
/* 5.2.1: dalla sessione aperta al gira pagine con un tocco (la sessione resta aperta e il cronometro continua). */
const gpBtn = () => `<button class="ib gpb" data-act="go" data-h="#leggio" aria-label="Gira pagine (la sessione continua)"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO.leggio}</svg></button>`;
const hashTab = id => '#' + (id === 'analisi' ? analisiTab : id);
/* Barra in basso delle schermate principali; con una sessione aperta mostra sempre come riprenderla. */
function tabs(cur, noResume) {
  const S = noResume ? null : D.sessione_aperta;
  return `<div class="tabwrap">${S ? `<button class="resume" data-act="go" data-h="#run"><span class="rdot ${S.timer.since ? '' : 'off'}"></span><span class="grow">${S.timer.since ? 'Sessione in corso' : 'Sessione in pausa'}</span><b data-live="sess">${fmtClock(S.timer.sess + tRun(S.timer))}</b><span class="rgo">Riprendi ›</span></button>` : ''}
    <nav class="tabs">${TABS.map(([id, lab]) => `<button data-act="tab" data-h="${hashTab(id)}" class="${id === cur ? 'on' : ''}" ${id === cur ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[id]}</svg><span>${lab}</span></button>`).join('')}</nav></div>`;
}
async function copyText(t) {
  if (window.AndroidApp) { try { window.AndroidApp.copy(t); toast('Copiato'); return; } catch (e) { } }
  try { await navigator.clipboard.writeText(t); toast('Copiato'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copiato'); } catch (e2) { toast('Copia non riuscita'); }
    ta.remove();
  }
}

/* ---------------- navigazione ---------------- */
let navDepth = 0, passo = null;
function navNow(h, push) {
  if (location.hash === h) { render(); return; }
  passo = push ? 'avanti' : 'sostituisce';
  if (push) { navDepth++; location.hash = h; } else location.replace(h);
}
function flushNav() { if (pendingNav) { const p = pendingNav; pendingNav = null; navNow(p.h, p.push); } }
function nav(h, push) {
  const had = ovConsume(); ovHide();
  if (had) { pendingNav = { h, push }; history.back(); setTimeout(flushNav, 400); return; } // prima toglie il passo del foglio
  navNow(h, push);
}
const go = h => nav(h, true);
const replaceTo = h => nav(h, false);
/* Torna alla schermata precedente; se non c'è (app appena aperta su quella pagina) va a quella indicata. */
function goBack(def) {
  if (navDepth > 0) { navDepth--; const had = ovConsume(); ovHide(); history.go(had ? -2 : -1); }   // con un foglio appena chiuso c'è anche il suo passo da togliere
  else replaceTo(def || '#home');
}
const SCREENS = {};
let ticker = null, lastRender = 0;
function render() {
  if (ticker) { clearInterval(ticker); ticker = null; }
  closeOverlays();
  const parts = location.hash.slice(1).split('/').map(decodeURIComponent);
  const fn = SCREENS[parts[0]] || SCREENS.home;
  fn(...parts.slice(1));
  bindScores(app);
  leggioEsci(parts[0]);
  if (parts[0] !== 'run' && parts[0] !== 'suona' && parts[0] !== 'spartito') releaseWake();
  if (!ticker && D.sessione_aperta && $('[data-live]')) ticker = setInterval(liveTick, 1000);
  lastRender = Date.now();
  window.scrollTo(0, 0);
}
function liveTick() {
  const S = D.sessione_aperta; if (!S) return;
  $$('[data-live]').forEach(el => {
    if (el.dataset.live === 'sess') el.textContent = fmtClock(S.timer.sess + tRun(S.timer));
    else if (el.dataset.live === 'today') el.textContent = fmtMin(totals(dayLogs(todayStr())).tot);
  });
}
/* 5.0: tornando indietro (tasto della schermata o del telefono) si ritrova il punto dell'elenco da cui si era partiti. */
try { history.scrollRestoration = 'manual'; } catch (e) { }
const passi = []; let hashOra = location.hash;
window.addEventListener('hashchange', () => {
  const y = window.scrollY, h = location.hash, m = passo; let torna = 0; passo = null;
  if (m === 'avanti') { passi.push({ h: hashOra, y }); if (passi.length > 40) passi.shift(); }
  else if (!m) while (passi.length) { const x = passi.pop(); if (x.h === h) { torna = x.y; break; } }
  hashOra = h; render();
  if (torna) window.scrollTo(0, torna);
});

/* ---------------- aggregati ---------------- */
/* Lo slot in corso della sessione aperta, come voce provvisoria: così i minuti di oggi sono aggiornati. */
function liveEntry(S) {
  const T = S.timer, sec = Math.round(T.slot + tRun(T)); if (sec < 1) return null;
  if (S.tipo === 'libera') return { live: true, circuito: null, andata: null, etichetta: null, frammento: null, brano: S.corrente, secondi: sec };
  if (S.tipo === 'cucitura' || S.tipo === 'prova') return { live: true, circuito: null, andata: null, etichetta: null, frammento: null, brano: S.brano, secondi: sec, [S.tipo]: true };
  const circ = S.circuiti[S.pos.c], sl = circ && circ.slot[S.pos.s]; if (!sl) return null;
  const f = fr(sl.frammento);
  return { live: true, circuito: circ.n, andata: S.pos.a, etichetta: sl.etichetta, frammento: sl.frammento || null, brano: f ? f.brano : (sl.brano || null), battute: sl.battute || '', secondi: sec, rep1_pulita: null, tempo_rep4: null };
}
function allSessions(includeOpen = true) {
  const list = [...D.sessioni];
  if (includeOpen && D.sessione_aperta) { const S = D.sessione_aperta, lv = liveEntry(S); list.push(Object.assign({}, S, { aperta: true, log: lv ? [...S.log, lv] : S.log })); }
  return list;
}
function totals(logs) {
  const per = new Map(); let tot = 0;
  logs.forEach(l => { const s = l.secondi || 0; tot += s; per.set(l.brano, (per.get(l.brano) || 0) + s); });
  return { tot, perBrano: [...per.entries()].sort((a, b) => b[1] - a[1]) };
}
function dayLogs(date) { return allSessions().filter(s => s.data === date).flatMap(s => s.log || []); }
function logsByDay() {
  const days = new Map();
  allSessions().forEach(s => { if (!days.has(s.data)) days.set(s.data, []); (s.log || []).forEach(l => days.get(s.data).push(l)); });
  return days;
}
/* Per ogni frammento: ultimo giorno di studio e ultimi bpm (dalla 3.5 quelli di MET o CLIC; prima il tempo di Rep 4). */
function lastStudied() {
  const m = new Map();
  D.sessioni.forEach(s => (s.log || []).forEach(l => {
    if (!l.frammento) return;
    const x = m.get(l.frammento) || { data: '', bpm: null, bpmData: '' };
    if (s.data >= x.data) x.data = s.data;
    const b = l.bpm_rep3 != null ? l.bpm_rep3 : l.bpm_rep2 != null ? l.bpm_rep2 : l.tempo_rep4;
    if (b != null && s.data >= x.bpmData) { x.bpm = b; x.bpmData = s.data; }
    m.set(l.frammento, x);
  }));
  return m;
}
function kvBrani(perBrano, round) {
  return `<ul class="kv">${perBrano.map(([b, s]) => `<li><span>${esc(branoNome(b))}</span><b>${round ? fmtMinRound(s) : fmtMin(s)}</b></li>`).join('')}</ul>`;
}
/* Barre degli ultimi n giorni (oggi a destra); ogni barra porta alla giornata. */
function daysChart(n) {
  const days = logsByDay(), today = todayStr(), list = [];
  for (let i = n - 1; i >= 0; i--) { const d = dayAdd(today, -i); list.push({ d, sec: totals(days.get(d) || []).tot }); }
  const max = Math.max(1, ...list.map(x => x.sec)), tot = list.reduce((a, x) => a + x.sec, 0);
  const html = `<div class="bars">${list.map(x => `<button class="barcol ${x.d === today ? 'today' : ''}" data-act="go" data-h="#day/${x.d}" aria-label="${esc(fmtDateShort(x.d))}: ${esc(fmtMinRound(x.sec))}">
      <span class="barv">${x.sec >= 60 ? Math.round(x.sec / 60) : x.sec ? '<1' : ''}</span>
      <span class="bartrack"><span class="barfill" style="height:${x.sec ? Math.max(4, x.sec / max * 100).toFixed(1) : 0}%"></span></span>
      <span class="bard">${esc(dparse(x.d).toLocaleDateString('it-IT', { weekday: 'short' }).slice(0, 3))}</span></button>`).join('')}</div>`;
  return { html, tot };
}
