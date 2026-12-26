/* ================= GIRA PAGINE (5.2) =================
   Sezione chiesta da Alessandro il 24/12/2026: «un gira pagine automatico che ascolta e gira mentre suono», su tablet e
   telefono, con gli spartiti caricati sul momento (PDF o foto) o con i brani che sta studiando, tutto in una schermata.
   - Brani del catalogo: pagine e note preparate prima (tools/girapagine, OMR homr), in leggio/<brano>/ accanto a index.html;
     LEGGIO_DATI (da build.py) dice quali ci sono.
   - Spartiti caricati: pagine salvate in IndexedDB (database «summum_leggio», fuori dal backup perché pesano), note
     ricavate nell'app (§ 28.4) oppure, se mancano, una «prova» in cui giri tu e l'app impara.
   - Ascolto: motore in 62-girapagine-motore.js (GPM). SPEC § 28. */
const LEGGIO = (typeof LEGGIO_DATI !== 'undefined' && LEGGIO_DATI) || {};
const LG_NOTE = window.LEGGIO_NOTE = window.LEGGIO_NOTE || {};   // riempito da leggio/<brano>/note.js

/* ---------- archivio (IndexedDB) ---------- */
let lgDbP = null;
function lgDb() {
  if (!lgDbP) lgDbP = new Promise((res, rej) => {
    const r = indexedDB.open('summum_leggio', 1);
    r.onupgradeneeded = () => { const db = r.result; ['spartiti', 'pagine', 'note'].forEach(s => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return lgDbP;
}
async function lgOp(store, mode, fn) {
  const db = await lgDb();
  return new Promise((res, rej) => { const tx = db.transaction(store, mode), st = tx.objectStore(store); let out; const r = fn(st); if (r) r.onsuccess = () => { out = r.result; }; tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); });
}
const lgGet = (s, k) => lgOp(s, 'readonly', st => st.get(k));
const lgPut = (s, k, v) => lgOp(s, 'readwrite', st => st.put(v, k));
const lgDel = (s, k) => lgOp(s, 'readwrite', st => st.delete(k));
const lgAll = s => lgOp(s, 'readonly', st => st.getAll());
async function lgElimina(id) {
  const m = await lgGet('spartiti', id); if (!m) return;
  for (let p = 0; p < m.n; p++) await lgDel('pagine', id + '/' + p);
  await lgDel('note', id); await lgDel('spartiti', id);
}

/* ---------- spartiti: catalogo e caricati ---------- */
const lgCat = b => 'b:' + b;
function lgCatalogo() {
  return Object.keys(LEGGIO).filter(b => C.B.has(b) || b in LEGGIO).map(b => ({ id: lgCat(b), brano: b, nome: C.B.has(b) ? branoNome(b) : b, n: LEGGIO[b].n, note: !!LEGGIO[b].note, w: LEGGIO[b].w, h: LEGGIO[b].h }));
}
/* Uno spartito qualsiasi: { id, nome, n, w, h, pagina(p) → url, catalogo, brano } */
async function lgSpartito(id) {
  if (id.startsWith('b:')) {
    const b = id.slice(2), L = LEGGIO[b]; if (!L) return null;
    return { id, brano: b, catalogo: true, nome: C.B.has(b) ? branoNome(b) : b, n: L.n, w: L.w, h: L.h, url: p => `leggio/${b}/p${String(p + 1).padStart(3, '0')}.webp` };
  }
  const m = await lgGet('spartiti', id); if (!m) return null;
  const urls = [];
  for (let p = 0; p < m.n; p++) { const bl = await lgGet('pagine', id + '/' + p); urls.push(bl ? URL.createObjectURL(bl) : ''); }
  return Object.assign({}, m, { url: p => urls[p] || '', libera: () => urls.forEach(u => u && URL.revokeObjectURL(u)) });
}
/* Note di uno spartito (partitura per GPM.rifDaNote) o prova registrata; null se non ce n'è. */
function lgCaricaScript(src) {
  return new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); });
}
async function lgNote(sp) {
  if (sp.catalogo) {
    if (!LG_NOTE[sp.brano] && LEGGIO[sp.brano] && LEGGIO[sp.brano].note) await lgCaricaScript(`leggio/${sp.brano}/note.js`);
    const P = LG_NOTE[sp.brano]; if (!P) return null;
    return { tipo: 'note', P: GPM.risana(lgEspandi(P)) };
  }
  const x = await lgGet('note', sp.id); if (!x) return null;
  if (x.tipo === 'note') return { tipo: 'note', P: GPM.risana(lgEspandi(x.P)) };
  return x.v === 2 ? x : null;   // { tipo: 'prova', v: 2, dati: Uint8Array, giri, fps }; quelle prima della 5.3 hanno un altro formato: si rifanno
}
/* note.js e IndexedDB tengono le note in un solo vettore piatto [inizio, durata, midi, ...] */
function lgEspandi(P) {
  if (!P || Array.isArray(P.note[0])) return P;
  const n = []; for (let i = 0; i + 2 < P.note.length; i += 3) n.push([P.note[i], P.note[i + 1], P.note[i + 2]]);
  return Object.assign({}, P, { note: n });
}

/* ---------- caricare un PDF o delle foto ---------- */
let pdfjsP = null;
function lgPdfjs() {
  if (!pdfjsP) pdfjsP = (async () => {
    // worker nello stesso thread: da file:// (APK) un Worker separato non si può creare
    if (!window.pdfjsWorker) await lgCaricaScript('vendor/pdfjs/pdf.worker.min.js');
    if (!window.pdfjsLib) await lgCaricaScript('vendor/pdfjs/pdf.min.js');
    if (!window.pdfjsLib) throw new Error('Lettore PDF non disponibile');
    return window.pdfjsLib;
  })();
  return pdfjsP;
}
const LG_W = 1600;   // larghezza delle pagine salvate
const canvasBlob = (c, q) => new Promise(res => c.toBlob(res, 'image/jpeg', q || 0.82));
async function lgPaginePdf(file, onPag) {
  const lib = await lgPdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: false }).promise;
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), sc = LG_W / v0.width, v = pg.getViewport({ scale: sc });
    const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: g, viewport: v }).promise;
    out.push({ blob: await canvasBlob(c), w: c.width, h: c.height });
    pg.cleanup(); onPag && onPag(i, doc.numPages);
  }
  doc.destroy();
  return out;
}
async function lgPaginaFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    const sc = Math.min(1, LG_W / img.naturalWidth), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);   // l'orientamento EXIF lo applica già il browser
    return { blob: await canvasBlob(c), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); }
}
async function lgImporta(files) {
  files = [...files]; if (!files.length) return;
  const pdf = files.filter(f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)), foto = files.filter(f => /^image\//.test(f.type));
  if (!pdf.length && !foto.length) { toast('Scegli un PDF o delle foto'); return; }
  const nome = (pdf[0] || foto[0]).name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Spartito';
  const id = 'u' + Date.now().toString(36);
  const stato = $('#lg-carica'); const msg = t => { if (stato) stato.textContent = t; };
  try {
    let pagine = [];
    for (const f of pdf) pagine = pagine.concat(await lgPaginePdf(f, (i, n) => msg(`Pagina ${i} di ${n}…`)));
    foto.sort((a, b) => a.name.localeCompare(b.name, 'it', { numeric: true }));
    for (let i = 0; i < foto.length; i++) { msg(`Foto ${i + 1} di ${foto.length}…`); pagine.push(await lgPaginaFoto(foto[i])); }
    for (let p = 0; p < pagine.length; p++) await lgPut('pagine', id + '/' + p, pagine[p].blob);
    const meta = { id, nome, n: pagine.length, w: pagine[0].w, h: pagine[0].h, creato: new Date().toISOString(), foto: !pdf.length };
    if (OMR_C) meta.conv = { fatte: 0 };
    await lgPut('spartiti', id, meta);
    if (typeof lgConvertiPoi === 'function') lgConvertiPoi(id);   // § 28.4: note ricavate nell'app, in sottofondo
    go('#suona/' + encodeURIComponent(id));
  } catch (e) {
    msg(''); toast('Non riesco a leggere il file: ' + (e && e.message || e), 4000);
  }
}

/* ---------- schermata della sezione ---------- */
SCREENS.leggio = () => {
  const cat = lgCatalogo();
  app.innerHTML = topbar('Gira pagine', 'Suona: ascolta e gira da solo') + `<main class="wrap tabbed lgmain">
    <label class="btn primary xl lgload"><input type="file" id="lg-file" accept="application/pdf,image/*" multiple hidden>Carica uno spartito qualsiasi<small>PDF o foto, anche di brani che non sono nell'app</small></label>
    <p class="small muted" id="lg-carica" style="margin:-2px 0 14px;min-height:1em"></p>
    ${cat.length ? `<div class="label" style="margin:6px 0 8px">Già pronti: i brani che stai studiando</div>
      ${cat.map(s => `<button class="dayrow" data-lg="${esc(s.id)}"><div class="d"><span>${esc(s.nome)}</span><span class="small muted">${s.n} pagine</span></div><div class="small muted">${s.note ? 'Gira da solo dalla prima volta' : 'Gira a mano'}</div></button>`).join('')}` : ''}
    <div id="lg-miei"></div>
    ${OMR_C ? '' : '<p class="small muted">In questa versione dell\'app gli spartiti caricati non si leggono in note: la prima volta giri tu (la prova), poi giro da solo.</p>'}
    <p class="small muted" style="margin-top:18px">Durante l'esecuzione: tocca a destra o a sinistra della pagina, il pedale Bluetooth o i tasti del volume per girare a mano. Gli spartiti caricati restano su questo dispositivo e non sono nel backup.</p>
  </main>` + tabs('leggio');
  $('#lg-file').addEventListener('change', e => lgImporta(e.target.files));
  $$('[data-lg]').forEach(b => b.addEventListener('click', () => go('#suona/' + encodeURIComponent(b.dataset.lg))));
  omrRiprendi().catch(() => { });
  lgAll('spartiti').then(list => {
    const box = $('#lg-miei'); if (!box || !list || !list.length) return;
    list.sort((a, b) => b.creato.localeCompare(a.creato));
    box.innerHTML = `<div class="label" style="margin:18px 0 8px">Caricati da te</div>` + list.map(s => `<div class="frow"><button class="fbody" data-lg="${esc(s.id)}"><b>${esc(s.nome)}</b><span class="fmeta">${s.n} ${s.n === 1 ? 'pagina' : 'pagine'} · ${esc(lgStatoNote(s))}</span></button><button class="btn inline" data-lgdel="${esc(s.id)}" aria-label="Elimina ${esc(s.nome)}">Elimina</button></div>`).join('');
    $$('[data-lg]', box).forEach(b => b.addEventListener('click', () => go('#suona/' + encodeURIComponent(b.dataset.lg))));
    $$('[data-lgdel]', box).forEach(b => b.addEventListener('click', async () => {
      if (await ask({ title: 'Eliminare lo spartito?', text: 'Pagine e note di questo spartito spariscono da questo dispositivo.', ok: 'Elimina', danger: true })) { await lgElimina(b.dataset.lgdel); render(); }
    }));
  }).catch(() => { });
};
function lgStatoNote(s) {
  if (s.conv && s.conv.fatte < s.n && !s.conv.errore) return `note in preparazione, ${s.conv.fatte} di ${s.n} pagine`;
  if (s.note === 'note') return 'gira da solo';
  if (s.note === 'prova') return 'gira da solo (dalla tua prova)';
  return 'gira a mano';
}

/* ---------- il leggio: una pagina (o due affiancate), girata dall'ascolto ---------- */
let LG = null;   // stato del leggio aperto
const lgUltima = {};   // 5.2.1: pagina a cui eri, per tornarci dopo essere passato alla sessione
let lgGiro = 0;        // apertura in corso: quella vecchia si ferma se intanto se n'è chiesta un'altra
let lgAsc = null;      // 5.4, nello slot: ascolto acceso ('su') o spento da te ('fermo'); vale anche cambiando brano, finché non esci
function leggioEsci(schermata) { if (schermata === 'suona' || schermata === 'spartito') return; lgGiro++; lgAsc = null; if (LG) lgChiudi(); }
function lgChiudi() {
  if (!LG) return;
  if (!LG.slot) lgUltima[LG.id] = LG.p;
  lgStop(true);
  document.removeEventListener('keydown', LG.keys);
  window.removeEventListener('resize', LG.resize);
  window.onAndroidKey = null;
  try { AND && AND.captureKeys && AND.captureKeys(false); AND && AND.fullscreen && AND.fullscreen(false); } catch (e) { }
  if (LG.sp && LG.sp.libera) LG.sp.libera();
  LG = null;   // lo schermo lo rilascia render(): qui spegnerebbe quello che #run ha appena chiesto
}
/* 5.3.2, scelta di Alessandro: ascolto 'tasto' (cerca solo quando premi Ascolta o Trova) o 'sempre' (si accende da solo quando apri lo
   spartito, resta acceso se giri a mano e cerca da solo dopo un giro a mano o una pausa) */
const LG_PAUSA = 1.2;   // s di silenzio dopo cui, con «sempre», cerca da dove riprendi (misurato: 1,2, 2 e 3 s)
const lgPref = () => Object.assign({ meta: true, anticipo: 1, cursore: 'battuta', ascolto: 'tasto' }, (D.leggio && D.leggio.pref) || {});
function lgSalvaPref(p) { D.leggio = Object.assign({ tempi: {} }, D.leggio || {}); D.leggio.pref = p; save(); }

SCREENS.suona = id => lgApri(id, null);
/* P = slot della sessione aperta (5.4, 65-spartito.js) oppure null: allora è il gira pagine di sempre. */
async function lgApri(id, P) {
  const io = ++lgGiro; if (!P) lgAsc = null;
  if (LG && (LG.id !== id || !!LG.slot !== !!P)) lgChiudi();
  app.innerHTML = `<div class="lg ${P ? 'conslot' : ''}" id="lg">${P ? lgStriscia(P) : ''}<div class="lgpag" id="lg-pag"></div>
    <button class="lgzona sx" id="lg-sx" aria-label="Pagina precedente"></button><button class="lgzona dx" id="lg-dx" aria-label="Pagina seguente"></button>
    <div class="lgbar" id="lg-bar">
      ${P ? '' : '<button class="lgb" id="lg-esci" aria-label="Esci">‹</button>'}
      <span class="lgnum" id="lg-num"></span>${D.sessione_aperta && !P ? `<button class="lgb lgses" id="lg-ses" aria-label="Torna alla sessione">Sessione <b data-live="sess">${fmtClock(D.sessione_aperta.timer.sess + tRun(D.sessione_aperta.timer))}</b></button>` : ''}
      <span class="lgstato grow" id="lg-stato" role="status"></span>
      <button class="lgb" id="lg-opz" aria-label="Opzioni">⋯</button>
      <button class="lgb big trova" id="lg-trova" hidden>Trova</button>
      <button class="lgb big" id="lg-ascolta">Ascolta</button>
    </div></div>`;
  const gia = LG && LG.sp && LG.rif !== undefined, sp = gia ? LG.sp : await lgSpartito(id);
  if (io !== lgGiro) { if (!gia && sp && sp.libera) sp.libera(); return; }
  if (!sp) { app.innerHTML = header('Gira pagine', '', '#leggio') + '<main class="wrap"><div class="empty"><b>Spartito non trovato</b><span>Forse è stato eliminato da questo dispositivo.</span></div></main>'; return; }
  if (!LG) LG = { id, p: lgUltima[id] || 0, sopra: false, ascolto: false };
  LG.sp = sp;
  if (!gia) { const L = LG, r = await lgNote(sp).catch(() => null); L.rif = r; if (io !== lgGiro || LG !== L) return; }
  if (LG.keys) { document.removeEventListener('keydown', LG.keys); window.removeEventListener('resize', LG.resize); }   // schermata ridisegnata con lo stesso spartito
  const coperto = () => LG && LG.slot && $('#ov').classList.contains('on');   // nello slot, col foglio del voto aperto, il pedale non gira
  LG.keys = e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || coperto()) return;
    if (['ArrowRight', 'PageDown', 'ArrowDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); lgGiraMano(1); }
    else if (['ArrowLeft', 'PageUp', 'ArrowUp', 'Backspace'].includes(e.key)) { e.preventDefault(); lgGiraMano(-1); }
  };
  document.addEventListener('keydown', LG.keys);
  window.onAndroidKey = k => { if (coperto()) return; if (k === 'volgiu' || k === 'avanti') lgGiraMano(1); else if (k === 'volsu' || k === 'indietro') lgGiraMano(-1); else if (k === 'playpausa') lgToggle(); };
  try { AND && AND.captureKeys && AND.captureKeys(true); AND && AND.fullscreen && AND.fullscreen(true); } catch (e) { }
  LG.resize = () => lgMostra();
  window.addEventListener('resize', LG.resize);
  const zona = d => () => { if (LG && LG.slot && Date.now() - lastRender < 450) return; lgGiraMano(d); };   // secondo tocco di un doppio tocco sul voto o su «Fatto»
  $('#lg-sx').addEventListener('click', zona(-1));
  $('#lg-dx').addEventListener('click', zona(1));
  $('#lg-pag').addEventListener('click', () => lgBarra(true));
  if ($('#lg-esci')) $('#lg-esci').addEventListener('click', () => goBack('#leggio'));
  if ($('#lg-ses')) $('#lg-ses').addEventListener('click', () => go('#run'));
  $('#lg-ascolta').addEventListener('click', () => lgToggle());
  $('#lg-trova').addEventListener('click', () => lgTrova());
  $('#lg-opz').addEventListener('click', () => lgOpzioni());
  requestWake();
  if (P) lgSlot(P);
  lgTasti(); lgMostra(); lgBarra(true);
  if (P && lgAsc) { if (lgAsc === 'su' && LG.rif && !LG.ascolto) lgStart(); } else lgSempre();
}
function lgTasti() {
  const b = $('#lg-ascolta'); if (!b || !LG) return;
  b.textContent = LG.ascolto ? 'Ferma' : 'Ascolta'; b.classList.toggle('on', !!LG.ascolto); $('#lg-trova').hidden = !(LG.A && LG.A.ins);
}
/* «Ascolta sempre»: si accende da solo, ma solo se c'è già qualcosa da seguire (la prova si comincia sempre col tasto) */
function lgSempre() { if (LG && LG.rif && !LG.ascolto && !LG.avvio && lgPref().ascolto === 'sempre') lgStart(); }
const lgDue = () => innerWidth > innerHeight * 1.15 && LG.sp.n > 1;   // tablet in orizzontale: due pagine affiancate
function lgMostra() {
  if (!LG || !$('#lg-pag')) return;
  const sp = LG.sp, n = sp.n, p = LG.p, el = $('#lg-pag'), inv = document.documentElement.dataset.theme === 'scuro' && lgPref().inverti;
  const img = (q, cls) => q < n ? `<img class="${cls || ''}" data-q="${q}" src="${esc(sp.url(q))}" alt="Pagina ${q + 1}" draggable="false">` : '<div class="lgvuota"></div>';
  el.className = 'lgpag' + (inv ? ' inv' : '');
  if (lgDue()) el.innerHTML = `<div class="lgdue">${img(p)}${img(p + 1)}</div>`;
  // 5.2.4: pagina che scorre. Sopra il rigo che stai suonando c'è già l'inizio della pagina seguente; dal tuo rigo in giù
  // la pagina attuale, ferma dov'era. La linea scende con te; in fondo alla pagina giri e sei già in alto.
  else if (LG.sopra && p + 1 < n) el.innerHTML = `<div class="lgmeta">${img(p + 1, 'alto')}${img(p, 'basso')}<div class="lgtaglio"></div></div>`;
  else el.innerHTML = `<div class="lguna">${img(p)}</div>`;
  $('#lg-num').textContent = lgDue() && p + 1 < n ? `${p + 1}-${p + 2} / ${n}` : `${p + 1} / ${n}`;
  el.insertAdjacentHTML('beforeend', '<div class="lgcur" id="lg-cur" hidden><div class="vsu"></div><div class="vsu"></div><div class="vgiu"></div><div class="riga"></div><div class="batt"></div><div class="linea"></div></div>');
  $$('img', el).forEach(im => { if (!im.complete) im.addEventListener('load', () => { lgTaglia(); lgCursore(); lgSegni(); }, { once: true }); });
  lgTaglia(); lgStato(); lgCursore(); lgSegni();
}
/* Dove tagliare (frazione dell'altezza della pagina): poco sopra il rigo che stai suonando. Con la posizione delle battute
   (geo) è l'alto del tuo sistema; senza, una stima dal punto della pagina in cui sei (sempre un po' più in alto). */
function lgTaglioDi(A) {
  const p = LG.p, d = lgDove(A);
  if (d && d.g) {
    if (d.g[0] !== p) return null;
    // a metà strada tra il sistema di sopra e il tuo, così restano visibili dinamiche e tagli addizionali sopra il tuo rigo
    let su = null; for (const g of A.geo) if (g && g[0] === p && g[2] < d.g[1] && (su == null || g[2] > su)) su = g[2];
    return Math.max(0, su != null ? (su + d.g[1]) / 2 : d.g[1] - 0.03);
  }
  if (!A || !A.ins) return null;
  const ini = lgInizio(p), next = lgInizio(p + 1), f = (A.ins.pos - ini) / Math.max(1, next - ini);
  return f >= 0 && f < 1 ? Math.max(0, 0.92 * f - 0.15) : null;
}
function lgTaglia() {
  const m = $('#lg-pag .lgmeta'); if (!m || !LG) return;
  const im = $('img.basso', m), t = LG.taglio != null ? LG.taglio : 0.5;
  // da frazione della pagina a frazione del riquadro (l'immagine è centrata con object-fit: contain)
  let q = t;
  if (im && im.naturalWidth) { const W = m.clientWidth, H = m.clientHeight, sc = Math.min(W / im.naturalWidth, H / im.naturalHeight), ch = im.naturalHeight * sc; q = ((H - ch) / 2 + t * ch) / H; }
  const pc = (100 * q).toFixed(2);
  $$('img.alto', m).forEach(x => { x.style.clipPath = `inset(0 0 ${(100 - q * 100).toFixed(2)}% 0)`; });
  $$('img.basso', m).forEach(x => { x.style.clipPath = `inset(${pc}% 0 0 0)`; });
  const l = $('.lgtaglio', m); if (l) l.style.top = pc + '%';
  lgSegni();
}
/* 5.2.3: cursore sulla pagina mentre suoni. Stile «battuta» (riga appena colorata, battuta più forte, linea) o «riga»
   (il resto della pagina attenuato, linea). Serve la posizione delle battute (geo), che hanno solo gli spartiti con le note. */
function lgDove(A) {
  if (!A || !A.mf || !A.geo || !A.ins) return null;
  const pos = A.vis != null ? A.vis : A.ins.pos, mf = A.mf; let i = 0; while (i + 1 < mf.length && mf[i + 1] <= pos) i++;
  const fine = i + 1 < mf.length ? mf[i + 1] : A.nRif;
  return { g: A.geo[i], i, f: Math.max(0, Math.min(1, (pos - mf[i]) / Math.max(1, fine - mf[i]))) };
}
/* Dove sta, nel riquadro, un tratto [y0, y1] della pagina q: l'immagine che lo mostra (nella pagina che scorre la parte sopra
   la linea è della pagina seguente, quella sotto della pagina attuale) e i pixel. null se non si vede. */
function lgRett(q, y0, y1) {
  const box = $('#lg-pag').getBoundingClientRect(), tg = LG.taglio != null ? LG.taglio : 0.5, ym = (y0 + y1) / 2;
  for (const im of $$(`#lg-pag img[data-q="${q}"]`)) {
    if (!im.naturalWidth) continue;
    if ((im.classList.contains('alto') && ym > tg) || (im.classList.contains('basso') && ym < tg)) continue;   // parte nascosta
    const r = im.getBoundingClientRect(), s = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight), cw = im.naturalWidth * s, ch = im.naturalHeight * s;
    const ox = r.left - box.left + (r.width - cw) / 2, oy = r.top - box.top + (r.height - ch) / 2;
    return { ox, oy, cw, ch, X: v => ox + v * cw, Y: v => oy + v * ch };
  }
  return null;
}
function lgCursore() {
  const c = $('#lg-cur'); if (!c || !LG) return;
  const A = LG.A, pr = lgPref(), stile = pr.cursore, d = LG.ascolto && stile !== 'no' && A && A.ins && A.ins.modo === 'segue' ? lgDove(A) : null;
  // 5.3.1: a ogni fotogramma dello schermo si muove solo la linea; il resto si ridisegna quando cambia battuta o pagina
  const K = d && d.g ? [d.i, LG.p, LG.sopra, LG.taglio, stile, pr.linea, innerWidth, innerHeight].join() : '';
  if (K && c.chiave === K) { c.children[5].style.left = c.xa + d.f * (c.xb - c.xa) - 2 + 'px'; return; }
  c.chiave = '';
  const R = d && d.g ? lgRett(d.g[0], d.g[1], d.g[2]) : null;
  if (!R) { c.hidden = true; return; }
  const [q, y0, y1, xa, xb] = d.g, { X, Y, ox, oy, cw, ch } = R;
  const px = (el, l, t, w, h) => { el.style.cssText = `left:${l}px;top:${t}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`; };
  c.hidden = false; c.className = 'lgcur ' + (stile === 'riga' ? 'riga' : 'battuta') + (pr.linea === false ? ' senzalinea' : '');
  const [su, mez, giu, riga, batt, linea] = c.children, x = X(xa + d.f * (xb - xa));
  c.chiave = K; c.xa = X(xa); c.xb = X(xb);
  // il sistema che stai suonando: dalla prima all'ultima stanghetta, non tutta la larghezza della pagina
  const sis = A.geo.filter(g => g && g[0] === q && g[1] === y0), sa = Math.min(...sis.map(g => g[3])), sb = Math.max(...sis.map(g => g[4]));
  px(riga, X(sa), Y(y0), X(sb) - X(sa), Y(y1) - Y(y0)); px(batt, X(xa), Y(y0), X(xb) - X(xa), Y(y1) - Y(y0)); px(linea, x - 2, Y(y0), 4, Y(y1) - Y(y0));
  // «Riga in evidenza»: tutto attenuato tranne il tuo sistema; sull'ultima battuta del sistema anche il seguente, per leggerlo in tempo
  const chiari = [[Y(y0), Y(y1)]];
  let j = d.i + 1; while (j < A.geo.length && !A.geo[j]) j++;
  const gN = A.geo[j];
  if (gN && (gN[0] !== q || gN[1] !== y0)) {
    const RN = lgRett(gN[0], gN[1], gN[2]);
    if (RN && Math.abs(RN.ox - ox) < 2) chiari.push([RN.Y(gN[1]), RN.Y(gN[2])]);   // nella stessa colonna (con due pagine affiancate l'altra non è attenuata)
  }
  chiari.sort((a, b) => a[0] - b[0]);
  const m = 6;   // un filo di margine sopra e sotto, per le note fuori dal pentagramma
  if (chiari.length === 1) { px(su, ox, oy, cw, chiari[0][0] - m - oy); px(mez, 0, 0, 0, 0); px(giu, ox, chiari[0][1] + m, cw, oy + ch - chiari[0][1] - m); }
  else { px(su, ox, oy, cw, chiari[0][0] - m - oy); px(mez, ox, chiari[0][1] + m, cw, chiari[1][0] - chiari[0][1] - 2 * m); px(giu, ox, chiari[1][1] + m, cw, oy + ch - chiari[1][1] - m); }
}
function lgBarra(mostra) {
  const b = $('#lg-bar'); if (!b) return;
  b.classList.toggle('nascosta', !mostra);
  clearTimeout(LG.barT);
  if (mostra && LG.ascolto) LG.barT = setTimeout(() => b.classList.add('nascosta'), 5000);
}
function lgVai(p, sopra) {
  const n = LG.sp.n; p = Math.max(0, Math.min(n - 1, p));
  if (p === LG.p && !!sopra === !!LG.sopra) return;
  LG.p = p; LG.sopra = !!sopra; if (!sopra) LG.taglio = null; lgMostra();
}
/* A mano (tocco, pedale, volume): se giri tu, vuol dire che l'app ha sbagliato o che stai solo leggendo: l'ascolto si spegne e resta
   la lettura normale (5.3.1). Ascolta lo riaccende e cerca dove sei, a partire dalla pagina aperta. Con «Ascolta sempre» (5.3.2)
   resta acceso e cerca da solo nella pagina aperta. Con la prova in corso registra il giro. */
function lgGiraMano(d) {
  if (!LG) return;
  const n = LG.sp.n, A = LG.A;
  if (d > 0 && LG.sopra) { LG.sopra = false; LG.taglio = null; LG.p = Math.min(n - 1, LG.p + 1); lgMostra(); }
  else lgVai(LG.p + d, false);
  if (d < 0 && LG.slot && LG.fr && LG.p === LG.fr.p && lgCavallo()) lgMostra();   // di nuovo all'inizio del frammento a cavallo: tornano le due pagine insieme
  if (A && A.prova) A.prova.gira(LG.p);
  else if (A && lgPref().ascolto === 'sempre') lgCercaQui(A);
  else if (A) lgStop();
}
/* Tasto «Trova»: cerca di nuovo il punto, a partire dalla pagina (o dalle due pagine) aperta. L'app può spostarsi lontano solo quando cerca. */
function lgTrova() {
  const A = LG && LG.A; if (!A || !A.ins) return;
  lgCercaQui(A); lgBarra(true);
}
function lgCerca(A, qui) { A.ins.cerca(lgInizio(LG.p), lgFineAperta(), qui); A.vis = null; LG.modo = 'cerca'; lgCursore(); lgStato(); }
function lgFineAperta() { const A = LG.A, q = LG.p + (lgDue() ? 2 : 1); return q < LG.sp.n ? lgInizio(q) : A.nRif; }
function lgInizio(p) {
  const A = LG.A; if (!A || !A.giri) return 0;
  return GPM.inizioPagina(A.giri, p, LG.sp.n, A.nRif);
}
function lgStato(t) {
  const el = $('#lg-stato'); if (!el || !LG) return;
  if (t != null) { el.textContent = t; return; }
  const A = LG.A;
  const cv = lgConv();
  if (!LG.ascolto) { el.textContent = cv ? `Leggo le note: pagina ${cv.fatte + 1} di ${LG.sp.n}` : LG.rif ? '' : 'Gira a mano, oppure premi Ascolta per la prova'; el.className = 'lgstato grow' + (cv ? ' pausa' : ''); return; }
  if (A && A.prova) { el.textContent = 'Prova: giri tu, io imparo'; el.className = 'lgstato grow rec'; return; }
  if (!A || !A.ins) return;
  const segue = A.ins.modo === 'segue', b = !segue ? null : LG.fr ? lgNumero(A) : A.battuta ? A.battuta(A.ins.pos) : null;
  el.className = 'lgstato grow ' + (A.muto ? 'pausa' : segue ? 'ok' : 'incerto');
  el.textContent = segue ? (b ? (innerWidth < 600 ? 'b. ' : 'Segue · b. ') + b : 'Segue') : A.muto || !A.ins.n ? 'In ascolto' : 'Cerco dove sei…';
}

/* ---------- ascolto ---------- */
/* conversione delle note in corso per lo spartito aperto (63-omr.js), o null */
function lgConv() { const c = LG && (LG.conv || LG.sp.conv); return c && c.fatte < LG.sp.n && !c.errore ? c : null; }
async function lgToggle() {
  if (LG.ascolto) return lgStop();
  if (!LG.rif && lgConv()) { toast(`Sto ancora leggendo le note (pagina ${lgConv().fatte + 1} di ${LG.sp.n}): intanto gira a mano.`, 4000); return; }
  await lgStart();
}
async function lgStart() {
  const L = LG; if (!L || L.avvio) return;
  L.avvio = true;   // il permesso del microfono può farsi attendere: un solo avvio alla volta
  try { await lgAccendi(); } finally { L.avvio = false; }
}
async function lgAccendi() {
  const L = LG;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Questo dispositivo non dà il microfono all\'app. Serve l\'aggiornamento dell\'app (versione 5.2).', 5000); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { lgAsc = 'fermo'; toast('Senza il permesso del microfono giri solo a mano.', 4000); return; }
  if (LG !== L) { stream.getTracks().forEach(t => t.stop()); return; }   // intanto è uscito o ha aperto un altro spartito
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), zero = ctx.createGain(); zero.gain.value = 0;
  const E = GPM.estrattore(ctx.sampleRate), A = { ctx, stream, src, proc, zero, E, muti: 0 };
  const R = LG.rif;
  if (R && R.tipo === 'note') {
    const X = LG.X && LG.X.R === R && LG.X.fps === E.fps ? LG.X.X : GPM.rifDaNote(R.P, E.fps, {}); LG.X = { R, fps: E.fps, X };
    A.frames = X.frames; A.giri = X.giri; A.nRif = X.frames.length; A.P = R.P; A.fDi = X.fDi;
    const mf = R.P.misure.map(q => X.fDi(q));
    A.mf = mf; A.geo = R.P.geo && R.P.geo.length === mf.length ? R.P.geo : null;
    A.battuta = R.P.numeri ? k => { let i = 0; while (i + 1 < mf.length && mf[i + 1] <= k) i++; return R.P.numeri[i]; } : null;
  } else if (R && R.tipo === 'prova') {
    A.frames = GPM.spacchetta(R.dati); A.giri = R.giri; A.nRif = A.frames.length;
  }
  if (A.frames && A.frames.length > 10) {
    const q = LG.p + (lgDue() ? 2 : 1), n = LG.sp.n;
    A.ins = GPM.inseguitore(A.frames, { fps: E.fps, da: GPM.inizioPagina(A.giri, LG.p, n, A.nRif), a: q < n ? GPM.inizioPagina(A.giri, q, n, A.nRif) : A.nRif });
    const z = lgZona(A); if (z) A.ins.passaggio(z[0], z[1]);   // 5.4: nello slot si sa quale frammento stai studiando
  }
  else { A.prova = GPM.prova(); A.prova.gira(LG.p); A.provaDa = LG.p; }
  proc.onaudioprocess = ev => {
    if (!LG || LG.A !== A) return;
    const fs = E.push(ev.inputBuffer.getChannelData(0));
    if (A.prova) { A.prova.aggiungi(fs); return; }
    fs.forEach(f => {
      if (f.muto) { A.ins.silenzio(); A.muti++; if (A.muti === 8) { A.muto = true; lgStato(); } return; }
      if (A.muto) { A.muto = false; A.sil = A.ins.pos; }
      if (A.muti > LG_PAUSA * E.fps && A.ins.modo === 'segue' && !A.ins.zona && lgPref().ascolto === 'sempre') lgCerca(A, A.ins.punto);
      A.muti = 0; A.ins.passo(f);
    });
    const ora = performance.now(); A.tA = ora; if (LG.A === A) lgAuto(A); if (!A.tS || ora - A.tS > 400) { A.tS = ora; lgStato(); }
  };
  src.connect(proc); proc.connect(zero); zero.connect(ctx.destination);
  LG.A = A; LG.ascolto = true; LG.modo = null; lgAsc = A.ins ? 'su' : null;
  lgTasti();
  if (A.geo && A.ins) requestAnimationFrame(() => lgScorri(A));
  lgStato(); lgBarra(true);
}
/* 5.3.1: il cursore scorre in modo continuo. Tra un blocco di audio e l'altro prosegue alla velocità attuale del motore, che rallenta
   e accelera con te; non torna mai indietro e non fa scatti (salta solo quando si aggancia dopo «Ascolta» o «Trova», o quando la guardia si accorge
   che ha perso il filo, 5.5.0). */
function lgScorri(A) {
  if (!LG || LG.A !== A) return;
  const ora = performance.now(), dt = Math.min(0.1, (ora - (A.tV || ora)) / 1000), ins = A.ins, fps = A.E.fps; A.tV = ora;
  if (ins.modo === 'segue') {
    const m = Math.min(A.nRif - 1, ins.punto + ins.v * fps * Math.min(0.25, (ora - (A.tA || ora)) / 1000));
    A.vis = A.vis == null ? m : A.vis + Math.max(0, m - A.vis) * Math.min(1, dt * 8);
    lgCursore();
  } else if (A.vis != null) { A.vis = null; lgCursore(); }
  requestAnimationFrame(() => lgScorri(A));
}
/* Giro automatico (5.3.1): agganciato, la pagina segue il cursore, che va solo avanti. Mentre cerca non gira niente; appena si aggancia
   apre la pagina del punto trovato. */
function lgAuto(A) {
  const ins = A.ins, n = LG.sp.n, pos = ins.pos, pr = lgPref(), p = LG.p, fps = A.E.fps, vel = Math.max(0.3, ins.tempo);
  // 5.4: hai ricominciato il frammento: il cursore è tornato indietro e la pagina con lui. 5.5.0: anche sul brano intero, quando si ritrova da solo
  const torna = ins.riprese !== (A.riprese || 0); if (torna) { A.riprese = ins.riprese; A.vis = null; A.sil = null; if (LG.sopra) { LG.sopra = false; LG.taglio = null; lgMostra(); } }
  const preso = torna || LG.modo !== 'segue' && ins.modo === 'segue'; if (LG.modo !== ins.modo) { LG.modo = ins.modo; lgStato(); }
  if (ins.modo !== 'segue') return;
  const due = lgDue(), ini = lgInizio(p), next = p < n - 1 ? lgInizio(p + 1) : Infinity;
  if (preso && (pos < ini || pos >= (due && p + 2 < n ? lgInizio(p + 2) : next))) { lgVai(GPM.paginaDi(A.giri, pos, n, A.nRif, 0), false); return; }
  // «Pagina che scorre» gira quando la seguente comincia; se no con l'anticipo scelto. Con due pagine affiancate, 1,5 s dopo
  let soglia = next + (due ? 1.5 : pr.meta ? 0 : -pr.anticipo) * fps * vel;
  // 5.4: il frammento finisce in questa pagina: quasi sempre lo ricominci, quindi si gira solo se prosegui davvero
  const vista = due ? (p + 2 < n ? lgInizio(p + 2) : Infinity) : next;   // fine di quello che si vede: con due pagine affiancate, la seconda
  if (ins.zona && vista >= ins.zona[1]) { if (A.muti) return; soglia = Math.max(soglia, (due ? ins.zona[1] : next) + 1.5 * fps * vel);
    // nel silenzio il cursore va avanti da solo: dopo una pausa si aspetta 1,5 s di musica, il tempo di capire se hai ricominciato
    if (A.sil != null) soglia = Math.max(soglia, Math.min(A.sil, next + 2 * fps * vel) + 1.5 * fps * vel); }
  if (pos >= soglia) { lgVai(Math.max(p + 1, GPM.paginaDi(A.giri, pos, n, A.nRif, 0)), false); return; }
  // pagina che scorre: appena hai finito il primo rigo, sopra il tuo rigo compare la pagina seguente, e la linea scende con te
  if (pr.meta && !due && p < n - 1) {
    const t = lgTaglioDi(A);
    if (t != null && t > 0.12) {
      if (!LG.sopra) { LG.sopra = true; LG.taglio = t; lgMostra(); return; }
      if (Math.abs(t - LG.taglio) > 0.005) { LG.taglio = t; lgTaglia(); }
    }
  }
}
async function lgStop(silenzioso) {
  const A = LG && LG.A; if (!A) return;
  try { A.proc.disconnect(); A.src.disconnect(); A.zero.disconnect(); A.stream.getTracks().forEach(t => t.stop()); A.ctx.close(); } catch (e) { }
  LG.A = null; LG.ascolto = false; if (!silenzioso) lgAsc = 'fermo'; lgCursore();
  lgTasti();
  lgStato(); lgBarra(true);
  if (A.prova && !silenzioso) {
    const r = A.prova.fine();
    if (A.prova.n < 100) { toast('Prova troppo corta: non la salvo.'); return; }
    if (A.provaDa > 0 && !(await ask({ title: 'Salvare la prova?', text: `È partita da pagina ${A.provaDa + 1}: le pagine prima resteranno da girare a mano finché non rifai la prova dall'inizio.`, ok: 'Salva' }))) return;
    await lgPut('note', LG.id, { tipo: 'prova', v: 2, dati: r.dati, giri: r.giri, fps: A.E.fps });
    const m = await lgGet('spartiti', LG.id); if (m) { m.note = 'prova'; await lgPut('spartiti', LG.id, m); }
    LG.rif = await lgNote(LG.sp); toast('Prova salvata: da adesso giro da solo.', 3000); lgStato();
  }
}
const LG_ASCOLTO = { tasto: 'Cerca dove sei quando premi Ascolta o Trova. Se perde il filo, dopo qualche secondo si ritrova da solo. Se giri a mano si spegne.', sempre: 'Si accende quando apri lo spartito. Se giri a mano o ti fermi un momento, cerca da solo dove riprendi.' };
function lgOpzioni() {
  const pr = lgPref(), R = LG.rif;
  openSheet(`${LG.slot ? lgOpzSlot() : ''}<h2>Opzioni del gira pagine</h2>
    <label class="opt"><input type="checkbox" id="lgo-meta" ${pr.meta ? 'checked' : ''}><span><b>Pagina che scorre</b><span class="small muted">Finito il primo rigo, sopra il rigo che stai suonando compare già l'inizio della pagina seguente; il tuo rigo resta dov'è. Un giro un po' in ritardo o in anticipo non ti ferma.</span></span></label>
    <label class="opt"><input type="checkbox" id="lgo-inv" ${pr.inverti ? 'checked' : ''}><span><b>Pagine scure col tema scuro</b><span class="small muted">Altrimenti restano bianche.</span></span></label>
    <div class="label" style="margin:12px 0 6px">Ascolto</div>
    <div class="seg wide" id="lgo-asc">${[['tasto', 'Solo col tasto'], ['sempre', 'Sempre']].map(([v, t]) => `<button data-v="${v}" class="${pr.ascolto === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <p class="small muted" id="lgo-asct" style="margin-top:6px">${LG_ASCOLTO[pr.ascolto]}</p>
    <div class="label" style="margin:12px 0 6px">Cursore mentre suoni</div>
    <div class="seg wide" id="lgo-cur">${[['battuta', 'Riga e battuta'], ['riga', 'Riga in evidenza'], ['no', 'Nessuno']].map(([v, t]) => `<button data-v="${v}" class="${pr.cursore === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <label class="opt" style="margin-top:8px"><input type="checkbox" id="lgo-linea" ${pr.linea !== false ? 'checked' : ''}><span><b>Linea che avanza</b><span class="small muted">La lineetta sulla battuta che stai suonando, in entrambi i modi.</span></span></label>
    ${R && R.tipo === 'prova' ? '<p class="small muted">Il cursore c\'è solo con le note dello spartito, non con la prova.</p>' : ''}
    <div class="label" style="margin:12px 0 6px">Anticipo del giro intero</div>
    <div class="seg wide" id="lgo-ant">${[0, 0.5, 1, 2, 3].map(v => `<button data-v="${v}" class="${pr.anticipo === v ? 'on' : ''}">${String(v).replace('.', ',')} s</button>`).join('')}</div>
    <p class="small muted">${R && R.tipo === 'note' ? 'Segue le note dello spartito.' : R && R.tipo === 'prova' ? 'Segue la tua prova registrata.' : 'Senza note: premi Ascolta e gira tu una volta (la prova), poi giro da solo.'}</p>
    ${R && R.tipo === 'prova' ? '<button class="btn" id="lgo-rifai">Rifai la prova</button>' : ''}
    <button class="btn" data-act="closesheet">Chiudi</button>`, sh => {
    const salva = () => { lgSalvaPref(Object.assign(lgPref(), { meta: $('#lgo-meta', sh).checked, inverti: $('#lgo-inv', sh).checked })); lgMostra(); };
    $('#lgo-linea', sh).addEventListener('change', e => { lgSalvaPref(Object.assign(lgPref(), { linea: e.target.checked })); lgCursore(); });
    $$('#lgo-asc button', sh).forEach(b => b.addEventListener('click', () => {
      const v = b.dataset.v; lgSalvaPref(Object.assign(lgPref(), { ascolto: v }));
      $$('#lgo-asc button', sh).forEach(x => x.classList.toggle('on', x === b)); $('#lgo-asct', sh).textContent = LG_ASCOLTO[v]; lgSempre();
    }));
    $('#lgo-meta', sh).addEventListener('change', salva); $('#lgo-inv', sh).addEventListener('change', salva);
    $$('#lgo-cur button', sh).forEach(b => b.addEventListener('click', () => { lgSalvaPref(Object.assign(lgPref(), { cursore: b.dataset.v })); $$('#lgo-cur button', sh).forEach(x => x.classList.toggle('on', x === b)); lgCursore(); }));
    $$('#lgo-ant button', sh).forEach(b => b.addEventListener('click', () => { lgSalvaPref(Object.assign(lgPref(), { anticipo: Number(b.dataset.v) })); $$('#lgo-ant button', sh).forEach(x => x.classList.toggle('on', x === b)); }));
    const rf = $('#lgo-rifai', sh); if (rf) rf.addEventListener('click', async () => { await lgDel('note', LG.id); const m = await lgGet('spartiti', LG.id); if (m) { delete m.note; await lgPut('spartiti', LG.id, m); } LG.rif = null; closeSheet(); lgStato(); toast('Premi Ascolta e gira tu: registro la nuova prova.'); });
  });
}
