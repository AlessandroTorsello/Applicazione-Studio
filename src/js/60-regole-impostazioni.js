
/* ================= SIGLE E REGOLE ================= */
/* 5.0: si apre da Impostazioni (e, come prima, da Componi, dalla sessione e dalle Novità). Solo la parte in vigore: ogni regola è un
   titolo da toccare; i testi del catalogo superati restano nei dati, non qui. */
const SLOT_LABELS = { rep1: 'Rep 1', rep2_3: 'Rep 2-3', rep4: 'Rep 4', andate: 'Andate', drop_out: 'Drop-out', arresto: 'Regola di arresto', verifica_2_settimane: 'Verifica a due settimane' };
SCREENS.rules = anchor => {
  const RC = CATALOGO.regole_circuito, voce = (tit, testo) => `<details class="sub2 reg"><summary>${esc(tit)}</summary><div>${testo}</div></details>`;
  app.innerHTML = header('Sigle e regole', 'Solo consultazione', '#settings') + `<main class="wrap">
    <details class="acc" id="metodo" ${!anchor || anchor === 'metodo' ? 'open' : ''}><summary><span class="grow">Regole del metodo</span></summary><div class="accbody">
      ${(M3.regole || []).map(x => voce(x.titolo, fmtText(x.testo))).join('')}
      ${voce('Dall\'errore alla variante (suggerimenti)', (M3.errori || []).map(e => `<p style="margin:0 0 8px">${esc(e.errore)}<br>${linkSigle(esc(e.sigle.join(' · ')))}</p>`).join(''))}
      ${M3.fonte ? `<p class="small muted" style="margin:8px 0 0">Fonte: ${esc(M3.fonte)}</p>` : ''}</div></details>
    <details class="acc" id="slot"><summary><span class="grow">Dentro lo slot</span></summary><div class="accbody">
      ${Object.keys(SLOT_LABELS).filter(k => slotTesto(k)).map(k => voce(SLOT_LABELS[k], fmtText(slotTesto(k)))).join('')}</div></details>
    <details class="acc" id="fable" ${anchor === 'fable' ? 'open' : ''}><summary><span class="grow">Composizione dei circuiti</span></summary><div class="accbody">
      <p style="margin:0 0 8px">${fmtText(RC.struttura)}</p>
      <p style="margin:0 0 8px">«Mescola» non mette mai lo stesso brano in due slot di fila e tiene in circuiti diversi i passaggi vicini in partitura.</p>
      <p class="muted small" style="margin:0 0 10px">${esc(RC.nota)}</p>
      <details class="sub2"><summary>Regole di Fable (priorità e famiglie)</summary><div><p class="muted small" style="margin:0 0 8px">Il testo di partenza. Priorità e famiglie non si vedono più nell'app dalle versioni 3.7 e 4.4.</p><ol class="fable">${(RC.fable_composizione || []).map(x => `<li>${fmtText(x)}</li>`).join('')}</ol></div></details></div></details>
    <details class="acc" id="sigle"><summary><span class="grow">Sigle</span><span class="pill">${C.sigle.length}</span></summary><div class="accbody">
      ${C.sigle.map(s => `<div class="sigcard"><div class="sg">${esc(s.sigla)} <span style="color:var(--text);font-weight:600">· ${esc(s.nome)}</span></div><dl>
        <dt>Come si fa</dt><dd>${fmtText(s.come_si_fa)}</dd><dt>Cosa allena</dt><dd>${fmtText(s.cosa_allena)}</dd><dt>Origine</dt><dd>${esc(s.origine)}</dd></dl></div>`).join('')}</div></details>
  </main>`;
  if (anchor === 'fable') setTimeout(() => $('#fable') && $('#fable').scrollIntoView({ block: 'start' }), 30);
};

/* ================= IMPOSTAZIONI ================= */
function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function branoUso(id) {
  let sec = 0, n = 0;
  allSessions().forEach(s => (s.log || []).forEach(l => { if (l.brano === id) { sec += l.secondi || 0; n++; } }));
  return { sec, n, fr: C.frammenti.filter(f => f.brano === id).length };
}
/* 5.0 (disposizione chiesta da Alessandro il 22/12/2026): il backup in cima, aperto; il resto in sezioni da aprire. */
const openImp = new Set();
SCREENS.settings = () => {
  const I = D.impostazioni, nSes = D.sessioni.length;
  const sez = (id, tit, html) => `<details class="acc" id="imp-${id}" data-imp="${id}" ${openImp.has(id) ? 'open' : ''}><summary><span class="grow">${tit}</span></summary><div class="accbody">${html}</div></details>`;
  const riga = (tit, attr) => `<button class="accrow" ${attr}><span class="grow">${tit}</span><span class="muted" aria-hidden="true">›</span></button>`;
  app.innerHTML = topbar('Impostazioni') + `<main class="wrap tabbed">
    <section class="card" id="imp-backup"><div class="label">Backup dei dati</div>
      <p class="small muted">${I.ultimo_export ? 'Ultimo: ' + new Date(I.ultimo_export).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : 'Nessun backup finora.'} Sessioni salvate: ${nSes}. ${SM.attiva ? 'Su Google Drive i backup si fanno anche da soli (sotto).' : 'I dati stanno solo su questo dispositivo: conserva il file altrove.'}</p>
      <button class="btn primary" data-act="export">Salva un backup (file JSON)</button>
      <button class="btn" data-act="pickfile" data-target="impdata" style="margin:0">Ripristina da un backup</button>
      <input type="file" id="impdata" accept="application/json,.json" hidden>
      ${stored(KEY_KO) ? '<button class="btn" data-act="salvako" style="margin:10px 0 0">Salva in un file i dati che non si leggevano</button>' : ''}
      ${stored(KEY_PREIMP) ? '<button class="btn" data-act="undoimport" style="margin:10px 0 0">Annulla l\'ultimo ripristino</button>' : ''}
    </section>
    ${syncCard()}
    ${sez('aspetto', 'Aspetto', `<div class="optrow" style="border-top:0"><span>Tema</span><div class="seg"><button data-act="tema" data-v="scuro" class="${I.tema === 'scuro' ? 'on' : ''}" aria-pressed="${I.tema === 'scuro'}">Scuro</button><button data-act="tema" data-v="chiaro" class="${I.tema === 'chiaro' ? 'on' : ''}" aria-pressed="${I.tema === 'chiaro'}">Chiaro</button><button data-act="tema" data-v="auto" class="${I.tema === 'auto' ? 'on' : ''}" aria-pressed="${I.tema === 'auto'}">Come il telefono</button></div></div>
      <div class="optrow"><span>Dimensione del testo</span><div class="seg">${[['piccolo', 'Testo piccolo', '.85em'], ['normale', 'Testo normale', '1em'], ['grande', 'Testo grande', '1.15em'], ['molto', 'Testo molto grande', '1.3em']].map(([v, lab, fs]) => `<button data-act="testo" data-v="${v}" class="${I.testo === v ? 'on' : ''}" style="font-size:${fs}" aria-label="${lab}" aria-pressed="${I.testo === v}">A</button>`).join('')}</div></div>
      <div class="optrow" style="display:block"><span>Stile</span>
        <div class="stili">${STILI.map(s => { const c = s[document.documentElement.dataset.theme === 'chiaro' ? 'chiaro' : 'scuro']; return `<button class="stile ${I.stile === s.id ? 'on' : ''}" data-act="stile" data-v="${s.id}" aria-pressed="${I.stile === s.id}">
          <span class="sw" style="background:${c[0]};color:${c[1]}"><b style="font-family:${s.titoli}">Rep 2</b><i style="font-family:${s.testo}">Senza pedale, a mp</i><u style="background:${c[2]};color:${c[3]};border-radius:${s.raggio};font-family:${s.ui}">Fatto</u></span>
          <span class="nm">${esc(s.nome)}<small>${esc(s.descr)}</small></span></button>`; }).join('')}</div></div>`)}
    ${sez('sessione', 'Sessione', `<div class="optrow" style="border-top:0"><span>Nello slot<br><span class="small muted">${I.rep_per_rep ? 'Un tocco per ogni Rep, con istruzioni.' : 'Un tocco chiude le 4 Rep.'}</span></span><div class="seg small"><button data-act="slotmodo" data-v="uno" class="${I.rep_per_rep ? '' : 'on'}" aria-pressed="${!I.rep_per_rep}">Un tocco</button><button data-act="slotmodo" data-v="rep" class="${I.rep_per_rep ? 'on' : ''}" aria-pressed="${!!I.rep_per_rep}">Rep per Rep</button></div></div>
      <p class="small muted" style="margin:0">Massimo al giorno, retention e pausa massima sono in Analisi › Carico.</p>`)}
    ${sez('registra', 'Registrazioni per il gira pagine', regScheda())}
    ${sez('brani', 'Brani e passaggi', `<p class="small muted" style="margin-top:0">Tocca un brano per dividerlo in frammenti, cambiare i frammenti, passarli ai consolidati, rinominarlo o nasconderlo. Lo storico non cambia.</p>
      ${perGruppo(C.brani, b => `<button class="brow" data-act="go" data-h="#brano/${encodeURIComponent(b.id)}"><span class="grow">${esc(b.nome)}</span>${(n => n ? `<span class="tag">${n} ${n === 1 ? 'nuovo' : 'nuovi'}</span>` : '')(contaStati(b.id).nuovi)}${C.hidden.has(b.id) ? '<span class="tag">nascosto</span>' : ''}${C.braniUtente.has(b.id) ? '<span class="tag">aggiunto</span>' : ''}<span class="muted">›</span></button>`)}
      <button class="btn" style="margin-top:10px" data-act="newbrano" data-then="settings">+ Aggiungi un brano</button>
      <button class="btn" data-act="pickfile" data-target="impcat">Importa un catalogo</button>
      <input type="file" id="impcat" accept="application/json,.json" hidden>
      <p class="small muted" style="margin:0">Un catalogo è l'analisi di un brano, con lo stesso schema di quelli già presenti: i frammenti con lo stesso id si aggiornano, gli altri si aggiungono. Ora sono ${C.frammenti.length} (${D.catalogo_importato.frammenti.length} importati, ${D.frammenti_utente.length} aggiunti o modificati da te).</p>`)}
    ${riga('Sigle e regole', 'data-act="go" data-h="#rules"')}
    ${riga('Novità della versione 5', 'data-act="news"')}
    ${sez('azzera', 'Zona pericolosa', `${stored(KEY_PRE2) ? '<button class="btn" data-act="restorepre2">Torna ai dati di prima dell\'aggiornamento alla 2.0</button>' : ''}
      <button class="btn danger" data-act="reset" style="margin:0">Azzera tutti i dati</button>`)}
    <p class="small muted" style="margin:16px 4px 0">Summum Studium ${APP_VERSION} · catalogo: ${CATALOGO.brani.filter(b => b.completo).length} brani, ${CATALOGO.frammenti.length} frammenti.</p>
  </main>` + tabs('settings');
  $$('details[data-imp]').forEach(d => d.addEventListener('toggle', () => { d.open ? openImp.add(d.dataset.imp) : openImp.delete(d.dataset.imp); })); gruppiToggle();
  regLista();
  $('#impdata').addEventListener('change', e => readJsonFile(e.target, importData));
  $('#impcat').addEventListener('change', e => readJsonFile(e.target, importCatalog));
};
function branoSheet(id) {
  const b = C.B.get(id); if (!b) return;
  const mine = C.braniUtente.has(id), hid = C.hidden.has(id), u = branoUso(id);
  openSheet(`<h2>${esc(b.nome)}</h2>
    <p class="small muted" style="margin-top:-6px">${u.fr} ${u.fr === 1 ? 'frammento' : 'frammenti'} in catalogo · ${fmtMinRound(u.sec)} registrati${mine ? '' : ' · brano del catalogo'}</p>
    ${mine ? `<div class="field"><label for="brn">Nome</label><input type="text" id="brn" value="${esc(b.nome)}"></div><button class="btn primary" id="brsave">Salva il nome</button>` : ''}
    <button class="btn" id="brhide">${hid ? 'Mostra di nuovo negli elenchi' : 'Nascondi dagli elenchi'}</button>
    <p class="small muted">${hid ? 'Ora non compare quando scegli brani e passaggi.' : 'Un brano nascosto non compare quando scegli brani e passaggi; minuti e storico restano.'}</p>
    ${mine && !u.n && !u.fr ? '<button class="btn danger" id="brdel">Elimina il brano</button>' : ''}
    <button class="btn" data-act="closesheet">Chiudi</button>`, sh => {
    if (mine) $('#brsave', sh).addEventListener('click', () => {
      const nome = $('#brn', sh).value.trim(); if (!nome) { toast('Il nome non può essere vuoto'); return; }
      const x = D.brani_utente.find(y => y.id === id); if (x) x.nome = nome; save(); buildCat(); render(); toast('Nome salvato');
    });
    $('#brhide', sh).addEventListener('click', () => {
      D.brani_nascosti = hid ? D.brani_nascosti.filter(x => x !== id) : [...D.brani_nascosti, id];
      save(); buildCat(); render(); toast(hid ? 'Brano di nuovo visibile' : 'Brano nascosto');
    });
    const del = $('#brdel', sh); if (del) del.addEventListener('click', () => {
      D.brani_utente = D.brani_utente.filter(x => x.id !== id); D.brani_nascosti = D.brani_nascosti.filter(x => x !== id);
      D.bozza.brani_liberi = D.bozza.brani_liberi.filter(x => x !== id); save(); buildCat(); render(); toast('Brano eliminato');
    });
  });
}
function applyPrefs() {
  const I = D.impostazioni, el = document.documentElement;
  /* 4.0: il nuovo design vale per tutti una volta, anche per chi aveva scelto a mano un altro stile (resta selezionabile). */
  if (!I.quadrante_40) { I.quadrante_40 = true; I.stile = 'quadrante'; I.stile_scelto = false; }
  if (!I.stile_scelto || !STILI.some(s => s.id === I.stile)) I.stile = STILE_PREDEFINITO; // finché non si sceglie a mano vale il predefinito
  el.dataset.theme = I.tema === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'chiaro' : 'scuro') : I.tema === 'chiaro' ? 'chiaro' : 'scuro';
  el.dataset.testo = I.testo || 'normale';
  el.dataset.stile = I.stile;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = (getComputedStyle(el).getPropertyValue('--bg') || '').trim() || '#0f1216';
}
function readJsonFile(input, cb) {
  const file = input.files && input.files[0]; if (!file) return;
  const rd = new FileReader();
  rd.onload = () => { try { cb(JSON.parse(rd.result)); } catch (e) { toast('File non valido: non è un JSON leggibile'); } input.value = ''; };
  rd.onerror = () => { toast('Non riesco a leggere il file'); input.value = ''; };
  rd.readAsText(file);
}
/* 4.2: il backup porta anche la divisione dei frammenti com'è oggi (catalogo + modifiche, nascosti compresi),
   le rinomine del catalogo e gli stati del voto con le pause, così si può analizzare senza il repository.
   «esportato» non rientra nei dati quando si importa il backup (normalize lo toglie). */
function elencoFrammenti() {
  return [...C.F.values()].map(f => Object.assign({ id: f.id, brano: f.brano, battute: f.battute, titolo: f.titolo || '', famiglia: f.famiglia || null,
    stato: statoFr(f.id), origine: eModificato(f.id) ? 'modificato' : C.userIds.has(f.id) ? 'aggiunto' : 'catalogo' },
    C.fnasc.has(f.id) ? { nascosto: true } : {}, C.hidden.has(f.brano) ? { brano_nascosto: true } : {}));
}
/* 5.1: la memoria di ogni passaggio com'è oggi, con i parametri e la taratura: per rivedere il modello sui voti. */
function memorieBackup() {
  const p = {}, r2 = x => Math.round(x * 100) / 100;
  mappaVoti().forEach((x, fid) => { const u = x.ultimo; p[fid] = { stabilita: r2(stabilita(u.m, statoVoto(u))), difficolta: r2(difficolta(u.m, memBrano(fid))), pausa: pausaDi(u, fid), confermato: !!u.prov }; });
  return { parametri: MEM, taratura: tara(), pausa_max: pausaMax(), passaggi: p };
}
function datiBackup() {
  return Object.assign({}, D, { esportato: { app: APP_VERSION, il: new Date().toISOString(),
    frammenti: elencoFrammenti(), brani: C.brani.map(b => ({ id: b.id, nome: b.nome, stato: statoDi(b.id) })),
    rinomine_catalogo: CATALOGO.rinomina_frammenti || {}, stati_voto: STATI.map(s => ({ id: s.id, nome: s.nome, da: s.da, valore: s.valore, pausa: pausaPartenza(s) })), memoria: memorieBackup() } });
}
async function exportData() {
  const name = `summum-studium-backup-${todayStr()}.json`, testo = JSON.stringify(datiBackup(), null, 2);
  if (window.AndroidApp) {
    window.onAndroidSave = ok => { if (ok) { D.impostazioni.ultimo_export = new Date().toISOString(); save(); render(); } };
    window.AndroidApp.saveFile(name, testo); return;
  }
  const blob = new Blob([testo], { type: 'application/json' });
  let done = false;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { await navigator.share({ files: [file], title: name }); done = true; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  if (!done) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  D.impostazioni.ultimo_export = new Date().toISOString(); save(); toast('Backup salvato'); render();
}
/* 4.9.4: salvataggio illeggibile. Si può salvare il testo originale, ripristinare un backup o ricominciare. */
function salvaIlleggibile() {
  const testo = datiKO || stored(KEY_KO); if (!testo) { toast('Nessun dato da salvare'); return; }
  const name = `summum-studium-illeggibile-${todayStr()}.txt`;
  if (window.AndroidApp) { window.onAndroidSave = ok => { if (ok) toast('File salvato'); }; window.AndroidApp.saveFile(name, testo); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([testo], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function datiKoSheet() {
  if (!datiKO) return;
  openSheet(`<h2>I dati salvati non si leggono</h2>
    <p class="asktext">Non li ho cancellati né modificati. Finché non scegli che cosa fare, l'app non salva nulla: non registrare sessioni.</p>
    <p class="small muted">Prima salva l'originale in un file, poi ripristina l'ultimo backup. Dal file si può provare a recuperare quello che nel backup manca.</p>
    <button class="btn primary xl" data-act="salvako">Salva l'originale in un file</button>
    <button class="btn" id="kobk">Ripristina da un backup</button>
    <button class="btn" data-act="closesheet">Chiudi</button>`, sh => {
    $('#kobk', sh).addEventListener('click', () => { closeSheet(); setTimeout(() => replaceTo('#settings'), 60); });
  });
}
/* 5.0: un backup di una versione prima non ha i voti a memoria segnati e ha date spostate con altre pause. */
function dopoImport() {
  if (!(parseInt(D.impostazioni.visto_versione, 10) >= 5)) D.bilancio = { giorno: null, voci: {} };
  segnaMemoria(D.sessioni); D.impostazioni.visto_versione = APP_VERSION;
}
function replaceAll(obj, msg) {
  const nuovi = normalize(obj);   // se il file non va bene l'errore arriva prima di toccare qualcosa
  if (!datiKO) try { localStorage.setItem(KEY_PREIMP, JSON.stringify(D)); } catch (e) { }
  datiKO = null; D = nuovi; dopoImport();
  save(); buildCat(); if (taraMemoria()) save(); applyPrefs(); navDepth = 0; toast(msg); replaceTo('#home');
}
async function importData(obj) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.sessioni)) { toast('Non è un backup di questa app'); return; }
  const r = await ask({ title: 'Ripristinare da questo backup?', text: `Nel file ci sono ${obj.sessioni.length} sessioni; ora nell'app ce ne sono ${D.sessioni.length}. I dati attuali vengono sostituiti da quelli del file. Ne tengo una copia: potrai annullare da Impostazioni.`, ok: 'Sostituisci con il backup' });
  if (r) replaceAll(obj, 'Dati ripristinati dal backup');
}
async function undoImport() {
  let prev = null; try { prev = JSON.parse(stored(KEY_PREIMP)); } catch (e) { }
  if (!prev || !Array.isArray(prev.sessioni)) { toast('Nessuna copia da ripristinare'); return; }
  const r = await ask({ title: 'Annullare l\'ultimo ripristino?', text: `Tornano i dati di prima (${prev.sessioni.length} sessioni) al posto di quelli attuali (${D.sessioni.length} sessioni).`, ok: 'Sì, torna ai dati di prima' });
  if (!r) return;
  const cur = JSON.stringify(D);
  D = normalize(prev); datiKO = null; dopoImport(); save(); buildCat(); if (taraMemoria()) save(); applyPrefs();
  try { localStorage.setItem(KEY_PREIMP, cur); } catch (e) { }
  toast('Fatto: dati di prima ripristinati'); render();
}
async function restorePre2() {
  let prev = null; try { prev = JSON.parse(stored(KEY_PRE2)); } catch (e) { }
  if (!prev || !Array.isArray(prev.sessioni)) { toast('Nessuna copia disponibile'); return; }
  const r = await ask({ title: 'Tornare ai dati di prima della 2.0?', text: `La copia fatta al primo avvio della 2.0 contiene ${prev.sessioni.length} sessioni; ora ce ne sono ${D.sessioni.length}. Tutto ciò che hai registrato dopo l'aggiornamento viene sostituito (potrai annullare con «Annulla l'ultimo ripristino»).`, ok: 'Sostituisci con la copia', danger: true });
  if (r) replaceAll(prev, 'Ripristinati i dati di prima dell\'aggiornamento');
}
function importCatalog(obj) {
  if (!obj || !Array.isArray(obj.frammenti)) { toast('Il file non contiene «frammenti»'); return; }
  const imp = D.catalogo_importato; let nuovi = 0, agg = 0;
  const known = new Set(C.frammenti.map(f => f.id));
  const up = (arr, items, key) => (items || []).forEach(x => { if (!x || x[key] == null) return; const i = arr.findIndex(y => y[key] === x[key]); if (i >= 0) arr[i] = x; else arr.push(x); });
  obj.frammenti.forEach(f => { if (f && f.id != null) known.has(f.id) ? agg++ : nuovi++; });
  // Nei file di un solo brano priorità, definizioni e fonte sono scritte una volta per tutto il file: le lego al brano.
  const soloBrano = Array.isArray(obj.brani) && obj.brani.length === 1;
  const braniImp = (obj.brani || []).map(b => !b || !soloBrano ? b : Object.assign({}, b, { priorita: b.priorita || obj.priorita, definizioni: b.definizioni || obj.definizioni, fonte: b.fonte || obj.fonte }));
  up(imp.brani, braniImp, 'id'); up(imp.frammenti, obj.frammenti, 'id'); up(imp.famiglie, obj.famiglie, 'id'); up(imp.sigle, obj.sigle, 'sigla');
  save(); buildCat(); toast(`Catalogo importato: ${nuovi} nuovi, ${agg} aggiornati`); render();
}
function resetSheet() {
  openSheet(`<h2>Azzerare tutti i dati?</h2>
    <p class="asktext">Vengono cancellati sessioni, frammenti e brani aggiunti o modificati, voti e impostazioni. Non si può annullare. Prima salva un backup, se non l'hai fatto.</p>
    <div class="field"><label for="rz">Per confermare scrivi AZZERA</label><input type="text" id="rz" autocomplete="off" autocapitalize="characters"></div>
    <button class="btn dangerfill xl" id="rzok">Azzera tutto</button><button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    $('#rzok', sh).addEventListener('click', () => {
      if ($('#rz', sh).value.trim().toUpperCase() !== 'AZZERA') { toast('Scrivi AZZERA per confermare'); return; }
      datiKO = null; D = defaultData(); D.impostazioni.visto_versione = APP_VERSION; save(); buildCat(); applyPrefs(); navDepth = 0; toast('Dati azzerati'); replaceTo('#home');
    });
  });
}
/* 5.0: solo le novità di questa versione; quelle di prima sono nella storia del progetto (SPEC). */
function newsSheet() {
  openSheet(`<h2>Novità della versione 5</h2>
    <ul class="news">
      <li><b>Registra nel circuito (5.5).</b> Il cerchio accanto a Pausa registra quello che suoni e segna il frammento.</li>
      <li><b>Spartito nel circuito (5.4).</b> «Spartito», nello slot, apre la pagina del frammento a schermo intero. «Fatto» passa a quello dopo senza uscire; il cronometro continua.</li>
      <li><b>Telefono e tablet insieme (5.2).</b> Collega lo stesso account in Impostazioni › Google Drive: i dati si uniscono da soli e ogni giorno un backup va nel tuo Drive.</li>
      <li><b>Gira pagine (5.2),</b> nella barra in basso e, durante la sessione, con l'icona in alto: un brano che studi o qualsiasi PDF. Ascolta e gira da sola.</li>
      <li><b>Pause come in Anki (5.1).</b> Contano tutti i voti del passaggio: Lento e poi Quasi torna prima di un Quasi al primo voto. Stabilità, difficoltà e tenuta sono nella sua pagina.</li>
      <li><b>Tarate sui tuoi ritest (5.1),</b> brano per brano. Molte si accorciano: all'inizio trovi più passaggi da ripassare. Se sono troppi, abbassa la retention in Analisi › Carico.</li>
      <li><b>Analisi</b>, nella barra in basso: Carico, Brani (la mappa, con le zone ferme) e Passaggi (chi è fermo, che cosa unire). Sigle e regole sono in Impostazioni.</li>
      <li><b>Un tocco per slot.</b> Dopo il voto, «Fatto, 4 su 4» chiude lo slot. Varianti, note e guida Rep per Rep sono in «Altro».</li>
      <li><b>Circuiti rimasti:</b> se chiudi prima, li ritrovi in Oggi.</li>
      <li><b>Unisci e dividi:</b> due passaggi vicini e stabili si uniscono con un tocco; se poi scendono, tornano com'erano.</li>
      <li><b>Cestino:</b> le sessioni scartate o eliminate restano 30 giorni in fondo a Storico, e subito dopo c'è «Annulla».</li>
    </ul>
    <button class="link" data-act="go" data-h="#rules/metodo" style="display:block;margin:0 0 10px">Leggi le regole</button>
    <button class="btn primary xl" data-act="closesheet">Ho capito</button>`);
}
