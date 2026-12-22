
/* ================= SIGLE E REGOLE ================= */
const SLOT_LABELS = { rep1: 'Rep 1', rep2_3: 'Rep 2-3', rep4: 'Rep 4', andate: 'Andate', drop_out: 'Drop-out', arresto: 'Regola di arresto', da_annotare: 'Cosa annotare', verifica_2_settimane: 'Verifica a due settimane' };
SCREENS.rules = anchor => {
  const RS = CATALOGO.regole_slot, RC = CATALOGO.regole_circuito;
  // Arrivando da un'altra schermata (composizione, sessione) c'è la freccia per tornare indietro.
  app.innerHTML = (navDepth > 0 ? header('Sigle e regole', 'Solo consultazione', '#home') : topbar('Sigle e regole', 'Solo consultazione')) + `<main class="wrap tabbed">
    <details class="acc" ${anchor ? '' : 'open'}><summary><span class="grow">Sigle (${C.sigle.length})</span></summary><div class="accbody">
      ${C.sigle.map(s => `<div class="sigcard"><div class="sg">${esc(s.sigla)} <span style="color:var(--text);font-weight:600">· ${esc(s.nome)}</span></div><dl>
        <dt>Come si fa</dt><dd>${fmtText(s.come_si_fa)}</dd><dt>Cosa allena</dt><dd>${fmtText(s.cosa_allena)}</dd><dt>Origine</dt><dd>${esc(s.origine)}</dd></dl></div>`).join('')}</div></details>
    <details class="acc" id="metodo" ${anchor === 'metodo' ? 'open' : ''}><summary><span class="grow">Metodo, versione 3</span></summary><div class="accbody">
      ${(M3.regole || []).map(x => `<div class="sigcard"><div class="sg" style="color:var(--accent)">${esc(x.titolo)}</div><p style="margin:4px 0 0">${fmtText(x.testo)}</p></div>`).join('')}
      <div class="sigcard"><div class="label">Dall'errore alla variante (suggerimenti)</div>${(M3.errori || []).map(e => `<p style="margin:8px 0">${esc(e.errore)}<br>${linkSigle(esc(e.sigle.join(' · ')))}</p>`).join('')}</div>
      <div class="sigcard"><div class="label">Brani</div>${C.braniVis.filter(x => C.frammenti.some(f => f.brano === x.id)).map(x => `<p style="margin:8px 0"><b>${esc(x.nome)}</b><br><span class="muted">${(c => c.nuovi ? `${c.nuovi} nuovi, ${c.consolidati} consolidati` : 'consolidato')(contaStati(x.id))}${Array.isArray(x.resistenza) && x.resistenza.length ? ' · con frammenti di resistenza' : ''}</span></p>`).join('')}
        <p class="small muted" style="margin:8px 0 0">I frammenti di un brano si cambiano in Impostazioni, toccando il brano.</p></div>
      ${M3.fonte ? `<p class="small muted" style="margin:8px 0 0">Fonte: ${esc(M3.fonte)}</p>` : ''}</div></details>
    <details class="acc"><summary><span class="grow">Regole dello slot</span></summary><div class="accbody">
      ${Object.keys(RS).map(k => `<div class="sigcard"><div class="sg" style="color:var(--accent)">${esc(SLOT_LABELS[k] || k)}</div>${SUP[k]
        ? `<p style="margin:4px 0 0">${fmtText(SUP[k])}</p><details class="sub2"><summary>Testo del catalogo, superato dalla 3.5</summary><div class="muted">${fmtText(RS[k])}</div></details>`
        : `<p style="margin:4px 0 0">${fmtText(RS[k])}</p>`}</div>`).join('')}</div></details>
    <details class="acc" id="fable" ${anchor === 'fable' ? 'open' : ''}><summary><span class="grow">Regole del circuito (Fable)</span></summary><div class="accbody">
      <div class="sigcard"><div class="label">Struttura</div><p style="margin:4px 0 0">${fmtText(RC.struttura)}</p></div>
      <div class="sigcard"><div class="label">Composizione</div><ol class="fable">${(RC.fable_composizione || []).map(x => `<li>${fmtText(x)}</li>`).join('')}</ol></div>
      <div class="sigcard"><p class="muted small" style="margin:0">${esc(RC.nota)}</p></div></div></details>
  </main>` + tabs('rules');
  if (anchor === 'fable' || anchor === 'metodo') setTimeout(() => $('#' + anchor) && $('#' + anchor).scrollIntoView({ block: 'start' }), 30);
};

/* ================= IMPOSTAZIONI ================= */
function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function branoUso(id) {
  let sec = 0, n = 0;
  allSessions().forEach(s => (s.log || []).forEach(l => { if (l.brano === id) { sec += l.secondi || 0; n++; } }));
  return { sec, n, fr: C.frammenti.filter(f => f.brano === id).length };
}
SCREENS.settings = () => {
  const I = D.impostazioni, nSes = D.sessioni.length;
  app.innerHTML = topbar('Impostazioni') + `<main class="wrap tabbed">
    <section class="card"><div class="label" style="margin-bottom:8px">Aspetto</div>
      <div class="optrow"><span>Tema</span><div class="seg"><button data-act="tema" data-v="scuro" class="${I.tema === 'scuro' ? 'on' : ''}" aria-pressed="${I.tema === 'scuro'}">Scuro</button><button data-act="tema" data-v="chiaro" class="${I.tema === 'chiaro' ? 'on' : ''}" aria-pressed="${I.tema === 'chiaro'}">Chiaro</button><button data-act="tema" data-v="auto" class="${I.tema === 'auto' ? 'on' : ''}" aria-pressed="${I.tema === 'auto'}">Come il telefono</button></div></div>
      <div class="optrow"><span>Dimensione del testo</span><div class="seg">${[['piccolo', 'Testo piccolo', '.85em'], ['normale', 'Testo normale', '1em'], ['grande', 'Testo grande', '1.15em'], ['molto', 'Testo molto grande', '1.3em']].map(([v, lab, fs]) => `<button data-act="testo" data-v="${v}" class="${I.testo === v ? 'on' : ''}" style="font-size:${fs}" aria-label="${lab}" aria-pressed="${I.testo === v}">A</button>`).join('')}</div></div>
      <div class="optrow" style="display:block"><span>Stile</span>
        <div class="stili">${STILI.map(s => { const c = s[document.documentElement.dataset.theme === 'chiaro' ? 'chiaro' : 'scuro']; return `<button class="stile ${I.stile === s.id ? 'on' : ''}" data-act="stile" data-v="${s.id}" aria-pressed="${I.stile === s.id}">
          <span class="sw" style="background:${c[0]};color:${c[1]}"><b style="font-family:${s.titoli}">Rep 2</b><i style="font-family:${s.testo}">Senza pedale, a mp</i><u style="background:${c[2]};color:${c[3]};border-radius:${s.raggio};font-family:${s.ui}">Fatto</u></span>
          <span class="nm">${esc(s.nome)}<small>${esc(s.descr)}</small></span></button>`; }).join('')}</div></div>
    </section>
    <section class="card"><div class="label">Backup dei dati</div>
      <p class="small muted">I dati stanno solo su questo dispositivo. Salva ogni tanto un backup e conservalo altrove (Drive, email…). ${I.ultimo_export ? 'Ultimo backup: ' + new Date(I.ultimo_export).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : 'Nessun backup finora.'} Sessioni salvate: ${nSes}.</p>
      <button class="btn primary" data-act="export">Salva un backup (file JSON)</button>
      <button class="btn" data-act="pickfile" data-target="impdata">Ripristina da un backup</button>
      <input type="file" id="impdata" accept="application/json,.json" hidden>
      ${stored(KEY_KO) ? '<button class="btn" data-act="salvako">Salva in un file i dati che non si leggevano</button>' : ''}
      ${stored(KEY_PREIMP) ? '<button class="btn" data-act="undoimport">Annulla l\'ultimo ripristino</button>' : ''}
    </section>
    <section class="card"><div class="label">Brani</div>
      <p class="small muted">Tocca un brano per dividerlo in frammenti, cambiare i frammenti, passarli ai consolidati, rinominarlo o nasconderlo. Lo storico non cambia.</p>
      ${perGruppo(C.brani, b => `<button class="brow" data-act="go" data-h="#brano/${encodeURIComponent(b.id)}"><span class="grow">${esc(b.nome)}</span>${(n => n ? `<span class="tag">${n} ${n === 1 ? 'nuovo' : 'nuovi'}</span>` : '')(contaStati(b.id).nuovi)}${C.hidden.has(b.id) ? '<span class="tag">nascosto</span>' : ''}${C.braniUtente.has(b.id) ? '<span class="tag">aggiunto</span>' : ''}<span class="muted">›</span></button>`)}
      <button class="btn" style="margin-top:10px" data-act="newbrano" data-then="settings">+ Aggiungi un brano</button>
    </section>
    <section class="card"><div class="label">Catalogo dei passaggi</div>
      <p class="small muted">Per dividere un brano in frammenti o cambiarli, tocca il brano qui sopra. Qui importi l'analisi di un altro brano, con lo stesso schema di quelle già presenti. I frammenti con lo stesso id vengono aggiornati, i nuovi aggiunti; lo storico resta intatto.</p>
      <button class="btn" data-act="pickfile" data-target="impcat">Importa un catalogo</button>
      <input type="file" id="impcat" accept="application/json,.json" hidden>
      <p class="small muted" style="margin:0">Frammenti nel catalogo: ${C.frammenti.length} (${D.catalogo_importato.frammenti.length} importati, ${D.frammenti_utente.length} aggiunti a mano).</p>
    </section>
    <section class="card"><div class="label">Informazioni</div>
      <button class="btn" style="margin-top:8px" data-act="news">Novità della versione 4</button>
      <p class="small muted" style="margin:0">Summum Studium ${APP_VERSION} · catalogo: ${CATALOGO.brani.filter(b => b.completo).length} brani, ${CATALOGO.frammenti.length} frammenti. Le regole e la fonte del metodo sono in Sigle e regole.</p>
    </section>
    <section class="card"><div class="label">Zona pericolosa</div>
      ${stored(KEY_PRE2) ? '<button class="btn" data-act="restorepre2" style="margin-top:8px">Torna ai dati di prima dell\'aggiornamento alla 2.0</button>' : ''}
      <button class="btn danger" data-act="reset" style="margin-top:8px">Azzera tutti i dati</button></section>
  </main>` + tabs('settings');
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
function datiBackup() {
  return Object.assign({}, D, { esportato: { app: APP_VERSION, il: new Date().toISOString(),
    frammenti: elencoFrammenti(), brani: C.brani.map(b => ({ id: b.id, nome: b.nome, stato: statoDi(b.id) })),
    rinomine_catalogo: CATALOGO.rinomina_frammenti || {}, stati_voto: STATI.map(s => ({ id: s.id, nome: s.nome, da: s.da, valore: s.valore, pausa: s.pausa })) } });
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
function replaceAll(obj, msg) {
  const nuovi = normalize(obj);   // se il file non va bene l'errore arriva prima di toccare qualcosa
  if (!datiKO) try { localStorage.setItem(KEY_PREIMP, JSON.stringify(D)); } catch (e) { }
  datiKO = null; D = nuovi; D.impostazioni.visto_versione = APP_VERSION;
  save(); buildCat(); applyPrefs(); navDepth = 0; toast(msg); replaceTo('#home');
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
  D = normalize(prev); datiKO = null; D.impostazioni.visto_versione = APP_VERSION; save(); buildCat(); applyPrefs();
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
function newsSheet() {
  openSheet(`<h2>Novità della versione 4</h2>
    <p class="small muted" style="margin-top:-6px">Le novità più recenti in cima. Il metodo è cambiato più volte (3.0, 3.2, 3.3, 3.5, 3.6, 3.7); le regole di composizione dei circuiti restano quelle di prima. Tutti i dati sono stati mantenuti.</p>
    <ul class="news">
      <li><b>4.9.4 · Spostamenti che durano</b>: un passaggio spostato, dal bilanciamento o perché hai ridotto un giorno, tiene la nuova data anche nei giorni dopo, finché non gli dai un voto. Prima l'app ricalcolava tutto ogni mattina. Se resti indietro, gli arretrati oltre il massimo si distribuiscono sulle due settimane dopo, prima i più consolidati.</li>
      <li><b>4.9.4 · Stato dato dopo</b>: se finisci la Rep 1 senza scegliere lo stato, nello slot compare «Dai lo stato». Uno slot saltato non fa più perdere il test.</li>
      <li><b>4.9.4 · Dati al sicuro</b>: se il salvataggio non si legge, l'app si ferma e te lo dice invece di ripartire vuota. Togliere un voto riattiva il rinvio che aveva chiuso. Un ciclo intensivo mai iniziato segna i giorni di ritardo.</li>
      <li><b>4.9.1 · Giorni ridotti</b>: in Storico › Carico tocca un giorno e scegli quanta parte del previsto vuoi fare (0-100%); il resto passa ai giorni vicini.</li>
      <li><b>4.9 · Retention per brano</b>: in Storico › Carico, sotto la retention globale, ogni brano può avere la sua (70-97%). Quella del brano ha la precedenza sulla globale; «Usa quella globale» la toglie.</li>
      <li><b>4.8 · Carico, previsione, retention</b>: in Storico, scheda «Carico», vedi quanti passaggi tornano nei prossimi 7, 14, 30 o 60 giorni (barre colorate per stato; tocca una barra per l'elenco). Se un giorno supera il massimo (automatico o scelto da te), i passaggi più consolidati passano ai giorni dopo con meno carico: mai prima della scadenza e al massimo di un quarto della pausa (Pronto 5 giorni, Quasi 3, Pulito lento 1; Sufficiente e Non regge non si spostano; ciclo intensivo e rinvii restano fermi). L'elenco di oggi si fissa all'apertura del giorno. «Retention desiderata» (70-97%, di partenza 90%): più bassa, pause più lunghe e meno passaggi al giorno; Non regge resta 1 giorno.</li>
      <li><b>4.7 · Un passaggio senza voto, a caso</b>: nella scelta dei passaggi ogni brano ha in cima il tasto «+ Un passaggio senza voto, a caso», che aggiunge alla selezione uno dei suoi passaggi consolidati mai votati e non ancora scelti. Il numero tra parentesi dice quanti ne restano; se non ce ne sono il tasto è spento.</li>
      <li><b>4.6 · Brani suonati a lezione</b>: in «Aggiungi lezione pratica» puoi spuntare i brani che hai suonato. Ogni loro passaggio torna dopo metà della pausa del suo stato, contata dalla lezione (Pronto 11 giorni, Quasi 7, Pulito lento 3, Sufficiente e Non regge 1), mai prima di quando toccava e mai oltre il doppio della pausa dal suo ultimo voto. Nella freccetta «Passaggi spostati» togli quelli che non hai suonato. Un voto nuovo chiude lo spostamento; eliminare la lezione lo annulla.</li>
      <li><b>4.5 · Mescola</b>: nella composizione dei circuiti il tasto «Mescola» ridistribuisce i frammenti alternando i brani e allontanando i frammenti vicini nella partitura (in circuiti diversi, o primo e a metà dello stesso circuito). Ogni tocco dà un ordine diverso.</li>
      <li><b>4.4 · Intensivo ovunque, elenco dei brani, meno cose</b>: il tasto «Intensivo» è anche nel circuito in corso, accanto al frammento, e in Storico › Brani, dove trovi tutti i brani con tutti i frammenti. «Per scadenza» mostra su ogni riga fra quanti giorni tocca. Famiglie e trillo 3-5 non compaiono più (restano nei dati) e non spostano più i frammenti in «Da ripassare».</li>
      <li><b>4.3 · Per scadenza e ciclo intensivo</b>: nella scelta dei passaggi «Per voto» diventa «Per scadenza»: prima i passaggi scaduti, dal ritardo più grande, poi quelli in pausa, dal più vicino. «Ciclo intensivo» (pagina del frammento o sua scheda) lo fa studiare per alcuni giorni (3 di partenza) e poi lo mette in pausa (6 di partenza); se salti un giorno si sposta tutto. Finché è attivo decide lui quando torna in «Da ripassare», non lo stato. «Togli dal ciclo intensivo» lo riporta alla pausa dello stato.</li>
      <li><b>4.2.1 · Sufficiente, rinvii, partiture</b>: Inciampa si chiama Sufficiente e torna dopo 2 giorni, anche quando viene da una prova. Un passaggio da ripassare si può rinviare di quanti giorni vuoi: «Rinvia…» in «Da ripassare oggi» o «Rinvia» nella pagina del frammento; un voto nuovo chiude il rinvio. Nella scelta dei passaggi la freccetta della partitura apre sempre il ritaglio sotto la sua riga.</li>
      <li><b>4.2 · Cinque stati al posto del voto in decimi</b>: al test scegli Pronto, Quasi, Pulito lento, Sufficiente o Non regge. Il voto non cala più: ogni stato ha una pausa prima del ritest (Pronto 21 giorni, Quasi 14, Pulito lento 6, Sufficiente 2, Non regge 1). «Da ripassare» elenca i passaggi con la pausa finita, dal ritardo più grande. I voti in decimi già dati valgono lo stato della loro fascia (9,5-10 Pronto, 8-9 Quasi, 7-7,5 Pulito lento, 4,5-6,5 Sufficiente, sotto Non regge) e restano nello storico col numero.</li>
      <li><b>4.2 · Voto alla cieca</b>: mentre scegli lo stato non vedi il voto precedente; compare dopo, nel messaggio di conferma.</li>
      <li><b>4.2 · Backup più completo</b>: il file porta anche la divisione dei frammenti com'è oggi, le rinomine del catalogo, gli stati con le pause e, da adesso, la storia di divisioni, unioni e modifiche delle battute. Ogni voto registra se era alla cieca e con quale versione dell'app.</li>
      <li><b>4.0 · Nuovo design</b>: stile Quadrante, nero e azzurro (in chiaro carta e arancione; il tema può seguire il telefono). Anello della Rep con il tempo dello slot, voto con una tastiera di numeri, home con i conteggi e i tre passaggi col voto più basso. Gli stili di prima restano in Impostazioni. Funzioni e dati non cambiano.</li>
      <li><b>4.1.2 · Nuovi da testare senza scadenza</b>: un passaggio segnato come studiato resta in «Nuovi da testare» finché non scegli Regge o Non regge, anche se lo ristudi e lo risegni nei giorni dopo. I passaggi spariti con le versioni precedenti sono stati recuperati dallo storico delle sessioni.</li>
      <li><b>4.1.1 · Nabucco a frammenti lunghi</b>: 34 frammenti da 8 a 16 battute (28 della Sinfonia, 6 del concertato) al posto degli 84 da 3-6. Tempi, voti e stati dei vecchi frammenti passano al frammento lungo che li contiene; è consolidato solo se lo erano tutti i pezzi che contiene. Nella scheda il nodo motorio e la verifica restano divisi per battute.</li>
      <li><b>4.1 · Colore del voto</b>: nella scelta dei passaggi e nei circuiti ogni frammento votato ha il colore del suo voto attuale, rosso sotto 6 e poi sfumato fino al verde del 10; quelli mai votati restano come prima. La freccetta della partitura c'è anche sugli slot quando componi i circuiti.</li>
      <li><b>4.0 · Battute in partitura</b>: la freccetta accanto a un frammento apre il ritaglio delle sue battute (Oggi, scelta dei passaggi, durante la Rep, nuovi da testare, scheda del frammento). Per ora: Beethoven op. 111 I e II (Arietta), Liszt Mephisto-Walzer n. 1, Chopin op. 25 n. 7, Rachmaninov op. 23 n. 6 e op. 39 n. 6, Scriabin op. 9 n. 1 (4.0.1: aggiunti Arietta e Mephisto).</li>
      <li><b>3.7.1 · Rachmaninov op. 39 n. 6</b>: nuovo brano, 19 frammenti divisi da te, tutti nuovi, con l'analisi (nodo motorio, suggerimenti, famiglie).</li>
      <li><b>3.8 · Per voto</b>: nella scelta dei passaggi, sotto «Da ripassare oggi», una sezione richiudibile con tutti i frammenti consolidati dal voto più basso al più alto; in fondo quelli mai votati.</li>
      <li><b>3.7.1 · Scriabin op. 9</b>: Preludio (8 frammenti) e Notturno per la mano sinistra (28 frammenti: gruppi di due battute, la cadenza da sola, l'ultimo gruppo di quattro), nuovi, con l'analisi. I due brani stanno sotto «Scriabin op. 9».</li>
      <li><b>3.7.1 · Chopin, Studio op. 25 n. 7</b>: nuovo brano, 9 frammenti divisi da te (il recitativo iniziale è dentro 1-8), tutti nuovi, con l'analisi.</li>
      <li><b>3.7.1 · Rachmaninov, Preludio op. 23 n. 6</b>: nuovo brano, 7 frammenti divisi da te, tutti nuovi, con l'analisi.</li>
      <li><b>3.7.1 · Niente metrica e niente priorità</b>: il voto del test tiene insieme pulizia al tempo e suono, per tutti i brani. Le priorità non compaiono più (i dati restano).</li>
      <li><b>3.7.1 · Suggerimenti in vista</b>: in Rep 2 e Rep 3 compare il suggerimento del catalogo per l'andata in corso; tocca una sigla per usarla. La variante resta una tua scelta.</li>
      <li><b>3.7.1 · Brano «Altro»</b>: per il tempo di tutto il resto, in sessione libera, nel circuito libero e nella registrazione a mano.</li>
      <li><b>3.7 · Frammenti nuovi e consolidati</b>: lo stato vale per ogni frammento. Nei circuiti vanno solo i consolidati; i nuovi (oggi il Nabucco) si studiano in sessione libera.</li>
      <li><b>3.7 · Nuovi da testare</b>: in sessione libera segni, se vuoi, i passaggi nuovi studiati. Dal giorno dopo li trovi in home: «Regge» li passa ai consolidati, «Non regge» li lascia nuovi. Il primo voto arriva al primo circuito.</li>
      <li><b>3.7 · Passa ai consolidati</b>: anche a mano, dalla scheda del brano o dalla pagina del frammento. Per un tocco sbagliato c'è «Riporta tra i nuovi».</li>
      <li><b>3.6 · Slot e andate a scelta</b>: oltre ai pulsanti, con «Altro…» scrivi tu il numero di slot (fino a 20) e di andate (da 2 a 12). Durante un circuito, dal menu ⋯, puoi aggiungere un'andata.</li>
      <li><b>3.6 · Da ripassare sotto 6</b>: entrano solo i frammenti col voto attuale sotto 6, in un solo elenco dal voto più basso. Accanto agli altri voti non compare più «da ripassare tra…».</li>
      <li><b>3.6 · Nuovo circuito da zero</b>: dopo l'avvio di un circuito la scelta dei passaggi si azzera; per rifarlo uguale c'è «Ripeti la sessione».</li>
      <li><b>3.6 · Lezione pratica</b>: dalla home o dallo storico aggiungi una lezione col solo tempo. Entra nei totali come «Lezione pratica».</li>
      <li><b>3.5 · Varianti scelte da te</b>: per Rep 2 e Rep 3 scegli tu la variante, una per una (sigla, tecnica tua o nessuna). Il catalogo non prescrive più varianti: i suoi testi e la tabella degli errori restano come suggerimenti.</li>
      <li><b>3.5 · Rep di contesto</b>: il test a freddo solo alla prima andata del frammento; nelle andate dopo, il frammento con 2 battute prima e 2 dopo, all'85-90%.</li>
      <li><b>3.5 · Metronomo solo in MET e CLIC</b>: nuova sigla MET. I bpm si segnano solo dopo MET o CLIC e si possono lasciare vuoti. Rep 4 è un'esecuzione, senza metronomo e senza domande. Il tempo target non c'è più.</li>
      <li><b>3.5 · Drop-out immediato e circuito modificabile</b>: il frammento esce subito dal circuito. Durante un circuito puoi aggiungere frammenti non previsti o toglierne altri.</li>
      <li><b>3.5 · Meno domande</b>: resta solo il voto del test. Niente diagnosi, niente «senza errori» negli slot di controllo, niente domande dopo Rep 4.</li>
      <li><b>3.5 · Altro</b>: nella scelta dei passaggi i frammenti sono in ordine di battuta; la sessione Cucitura non c'è più; la verifica a due settimane avvisa solo se il voto del test non sale e resta sotto 8,5. Un test chiuso senza voto non conta più come fatto, così il ripasso successivo chiede di nuovo il voto.</li>
      <li><b>3.4 · Libero o tecnica tua</b>: in «Cambia vincolo» puoi suonare Rep 2 e Rep 3 senza nessuna tecnica («Libero») oppure scrivere una tecnica che non sta tra le sigle. Vale per tutte le andate della sessione e resta nello storico.</li>
      <li><b>3.3 · Niente riascolto settimanale</b>: basta il voto che dai al test a freddo. Per i brani «suono» la verifica a due settimane guarda il voto del test. I voti di riascolto già dati restano e contano.</li>
      <li><b>3.2 · Voto in decimi</b>: al posto dei livelli e di «Rep 1 pulita sì/no», dopo la prima Rep 1 del giorno dai un voto da 0 a 10 sulla metrica del brano (pulizia al tempo o suono). Il voto cala da solo di 0,25 al giorno: un 10 torna da ripassare dopo 12 giorni.</li>
      <li><b>3.2 · Da ripassare oggi</b>: niente più date fisse. In cima alla scelta dei passaggi trovi i frammenti col voto sceso a 7 o meno, dal più basso; quelli di una famiglia studiata negli ultimi 2 giorni vanno in fondo.</li>
      <li><b>3.2 · Dati di prima</b>: i voti di riascolto da 1 a 3 già dati sono stati convertiti (1 = 3, 2 = 7, 3 = 10) e contano ancora; i vecchi livelli restano nel backup ma non si usano più.</li>
      <li><b>3.1 · Nuovo nome</b>: l'app ora si chiama Summum Studium. È la stessa app: dati e backup precedenti restano validi.</li>
      <li><b>3.1 · Brani nuovi e consolidati</b>: un brano nuovo lavora a ripetizioni di controllo al 50-65%, senza test a freddo e senza Rep 4; quando lo passi a consolidato usa lo slot da 4 Rep. Il Nabucco entra nel catalogo come brano nuovo.</li>
      <li><b>3.1 · Editor</b>: da Impostazioni, toccando un brano, lo dividi in frammenti per battute, cambi battute e testi di qualsiasi frammento, ne dividi uno in due o lo unisci al seguente. Gli originali del catalogo si possono sempre ripristinare.</li>
      <li><b>Una coppia di vincoli per sessione</b> (superato dalla 3.5: ora le varianti le scegli tu): ogni frammento usava gli stessi vincoli di Rep 2 e Rep 3 in tutte le andate, e la coppia cambiava da un giorno all'altro.</li>
      <li><b>Condizioni reali più spesso</b>: con voto del test di oggi da Pulito lento in su (fino alla 4.1: da 7) la Rep 3 è con dinamica e pedale reali. I frammenti di resistenza del Mephisto lavorano nella dinamica scritta fin dall'inizio.</li>
      <li><b>Prova</b> (la Cucitura è stata tolta nella 3.5): un'esecuzione unica; al riascolto segni i punti sporchi e quei frammenti finiscono in «Da ripassare».</li>
      <li><b>Un solo voto</b>: il voto del test tiene insieme pulizia al tempo e suono, per tutti i brani. L'app non registra l'audio.</li>
    </ul>
    <button class="link" data-act="go" data-h="#rules/metodo" style="display:block;margin:0 0 10px">Leggi le regole complete</button>
    <details class="sub2" style="margin-bottom:12px"><summary>Novità della versione 2</summary><div><ul class="news">
      <li><b>Barra in basso</b> con Oggi, Storico, Sigle e regole, Impostazioni. «Per frammento» ora è una scheda dello Storico.</li>
      <li><b>Ripeti l'ultima sessione</b> dalla home, oppure «Ripeti questa sessione» da qualsiasi riepilogo.</li>
      <li><b>Durante lo studio</b> il pulsante Fatto dice che cosa viene dopo, una barra mostra a che punto sei e la pausa si vede bene. Toccando Fatto il cronometro in pausa riparte.</li>
      <li><b>Registra a mano</b> lo studio fatto senza l'app e <b>aggiungi brani</b> col solo nome, per la sessione libera.</li>
      <li><b>Stili e dimensione del testo</b>: in Impostazioni scegli tra più stili, con caratteri diversi, e quattro misure del testo.</li>
      <li><b>Quattro brani nel catalogo</b>: op. 111 I e II movimento, Mephisto Valzer n. 1, Fantasia op. 28 di Scriabin, ognuno con le sue priorità.</li>
      <li><b>Meno errori</b>: puoi scartare una sessione partita per sbaglio, e se il cronometro resta acceso con l'app chiusa, al ritorno ti chiede se contare quel tempo.</li>
    </ul></div></details>
    <button class="btn primary xl" data-act="closesheet">Ho capito</button>`);
}
