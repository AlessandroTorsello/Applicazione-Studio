/* ================= SELEZIONE ================= */
const openBrani = new Set(['op111']);
let LAST = new Map(); // ultimo studio per frammento, ricalcolato quando si apre la selezione
let VMAP = null;      // voti per frammento, ricalcolati insieme
let openVoto = false; // 3.8: sezione richiudibile (chiusa all'inizio); dalla 4.3 «Per scadenza», prima «Per voto»
let GMAP = null;      // 4.3: giorni di studio per frammento (per i cicli)
/* 4.3: «Per scadenza», tutti i frammenti consolidati in ordine di quando toccano: prima i scaduti (dal ritardo più grande),
   poi quelli in pausa dal più vicino; scadenza dalla pausa dello stato o dal ciclo intensivo, rinvii compresi.
   4.4: un solo elenco con i giorni su ogni riga («+2 g», «oggi», «fra 5 g»); in fondo quelli senza voto né ciclo. */
function perScadenzaHtml(sel) {
  const ord = new Map(C.brani.map((b, i) => [b.id, i]));
  const tutti = C.frammenti.filter(f => !C.hidden.has(f.brano) && !eNuovo(f.id)).map(f => ({ f, x: scadenza(f.id, VMAP, GMAP) }));
  if (!tutti.length) return '';
  const pos = x => ord.get(x.f.brano) - 0, bat = x => primaBattuta(x.f), liv = x => x.x.i ? x.x.i.liv : -1;
  const conS = tutti.filter(x => x.x).sort((a, b) => b.x.rit - a.x.rit || liv(a) - liv(b) || pos(a) - pos(b) || bat(a) - bat(b)), senza = tutti.filter(x => !x.x);
  const riga = x => fragRow(x.f, sel, true, 'pv:', scadChip(x.x));
  return `<details class="sez" id="pervoto" ${openVoto ? 'open' : ''}><summary><span class="grow">Per scadenza</span><span class="pill">${conS.length}</span></summary>
    <div class="accbody">${conS.map(riga).join('')}
    ${senza.length ? `<div class="famrec">Mai votati · ${senza.length}</div>${senza.sort((a, b) => pos(a) - pos(b) || bat(a) - bat(b)).map(riga).join('')}` : ''}</div></details>`;
}
/* 4.1: colore del voto; 4.2: una tinta per stato, dal rosso di Non regge al verde di Pronto (tintaLiv). */
const vcVars = h => `--vc:hsl(${h} 72% 48%);--vcb:hsla(${h},72%,48%,.13);--vt:${h >= 30 && h <= 110 ? '#111' : '#fff'}`;
function votoStyle(fid, M) {
  const i = infoVoto(fid, M); if (!i) return '';
  return ` data-vc style="${vcVars(tintaLiv(i.liv))}"`;
}
function votoChip(fid, M) {
  const i = infoVoto(fid, M); return i ? `<span class="vchip" style="${vcVars(tintaLiv(i.liv))}">${esc(i.s.breve || i.s.nome)}</span>` : '';
}
function fragMeta(f) {
  const x = LAST.get(f.id), liv = votoTesto(f.id, VMAP, GMAP), p = [];
  if (x && x.data) p.push(`Studiato ${esc(fmtAgo(x.data))}${x.bpm != null ? ' · ' + esc(x.bpm) + ' bpm' : ''}`);
  if (liv) p.push(esc(liv));
  return p.length ? `<span class="fmeta">${p.join(' · ')}</span>` : '';
}
/* 4.2.1: ogni sezione ha la sua chiave per la partitura (rip:, pv:, sel:). Con la stessa chiave la freccetta di un
   frammento presente in più sezioni apriva il ritaglio della prima copia, spesso dentro «Per voto» (ora «Per scadenza») chiuso. */
const scadChip = x => !x ? '' : `<span class="dchip${x.rit >= 0 ? ' due' : ''}">${x.rit > 0 ? '+' + x.rit + ' g' : x.rit === 0 ? 'oggi' : 'fra ' + (-x.rit) + ' g'}</span>`;
function fragRow(f, sel, conBrano, key, extra) {
  const k = key || 'sel:';
  return `<div class="frow"${votoStyle(f.id, VMAP)}><label class="chk"><input type="checkbox" data-sel="${esc(f.id)}" ${sel.has(f.id) ? 'checked' : ''} aria-label="Seleziona ${esc(f.battute)}"></label>
  <button class="fbody" data-act="preview" data-id="${esc(f.id)}"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo)}${C.userIds.has(f.id) ? '<span class="tag">aggiunto</span>' : ''}${D.cicli[f.id] ? '<span class="tag">intensivo</span>' : ''}${conBrano ? `<span class="fmeta">${esc(branoBreve(f.brano))}</span>` : ''}${fragMeta(f)}</button>${extra || ''}${votoChip(f.id, VMAP)}${scoreBtn(f, k)}</div>${scoreBox(f, k)}`;
}
/* 3.5: i frammenti in ordine di battuta, dall'inizio alla fine del brano (per estratto, se il brano ne ha più d'uno);
   (3.7.1: niente più priorità; 4.4: niente più famiglie). */
function prioritaHtml(list, sel, bid) {
  const sez = sezioniDi(bid);
  let h = '', ultima = null;
  tuttiDi(bid).forEach(f => {
    if (eNuovo(f.id)) return;   // 3.7: nei circuiti solo frammenti consolidati
    const z = sez.length ? sezioneDi(f) : '';
    if (z && z !== ultima) { h += `<div class="famh" style="margin-top:8px">${esc(z)}</div>`; ultima = z; }
    h += fragRow(f, sel);
  });
  return h;
}
SCREENS.select = () => {
  D.bozza.selezionati = D.bozza.selezionati.filter(id => fr(id) && !eNuovo(id));
  const sel = new Set(D.bozza.selezionati);
  LAST = lastStudied(); VMAP = mappaVoti(); GMAP = giorniStudio();
  /* In cima i frammenti con la pausa finita, dal ritardo più grande (4.2; un solo elenco, col brano su ogni riga; 4.4 senza famiglie). */
  const due = daRipassare(), dueN = due;
  const dueHtml = due.length ? `<section class="card due"><div class="cardh"><span class="label">Da ripassare oggi · ${due.length}</span><span class="cardl"><button class="link" data-act="rinviadue">Rinvia…</button>${dueN.every(f => sel.has(f.id)) ? '' : '<button class="link" data-act="seldue">Seleziona tutti</button>'}</span></div>
    <div class="fam">${dueN.map(f => fragRow(f, sel, true, 'rip:')).join('')}</div></section>` : '';
  const body = perGruppo(C.braniVis.filter(b => !b.solo_tempo), b => {   // «Altro» non ha frammenti: serve solo per il tempo
    const tutti = C.frammenti.filter(f => f.brano === b.id), list = tutti.filter(f => !eNuovo(f.id)), nN = tutti.length - list.length;
    const nSel = list.filter(f => sel.has(f.id)).length;
    return `<details class="acc" data-brano="${esc(b.id)}" ${openBrani.has(b.id) ? 'open' : ''}><summary><span class="grow">${esc(b.nome)}${nN ? ` <span class="tag">${nN} ${nN === 1 ? 'nuovo' : 'nuovi'}</span>` : ''}</span><span class="pill" data-count="${esc(b.id)}">${nSel}/${list.length}</span></summary>
    <div class="accbody">${list.length ? senzaVotoBtn(b.id, sel) : ''}${prioritaHtml(list, sel, b.id)}${nN ? `<p class="small muted" style="margin:8px 0 0">${nN} ${nN === 1 ? 'frammento nuovo' : 'frammenti nuovi'}: si studiano in sessione libera.</p>` : ''}
      ${!b.completo && !list.length ? `<div class="todo"><h4>Frammenti da inserire</h4><p class="muted small">Questo brano non ha ancora frammenti. Puoi dividerlo in frammenti per battute, inserirli a mano uno per uno, o importare un'analisi da Impostazioni.</p><button class="btn primary" data-act="go" data-h="#dividi/${encodeURIComponent(b.id)}">Dividi il brano in frammenti</button><button class="btn" data-act="go" data-h="#form/${encodeURIComponent(b.id)}">Aggiungi frammento</button></div>`
      : `<div class="todo"><div class="row"><button class="btn" data-act="go" data-h="#form/${encodeURIComponent(b.id)}">Aggiungi frammento</button><button class="btn" data-act="go" data-h="#brano/${encodeURIComponent(b.id)}">Gestisci i frammenti</button></div></div>`}
    </div></details>`;
  });
  app.innerHTML = header('Scegli i passaggi', `Circuito a ${D.bozza.cfg.slot} slot`, '#new') +
    `<main class="wrap" style="padding-bottom:calc(150px + env(safe-area-inset-bottom))">${steps(['Tipo', 'Passaggi', 'Circuiti'], 1)}
    <p class="lead">Spunta per scegliere, tocca il titolo per la scheda.</p>${dueHtml}${perScadenzaHtml(sel)}${body}
    <button class="btn" data-act="newbrano" data-then="brano">+ Nuovo brano</button></main>
    <div class="bar"><div class="inner"><p class="barnote" id="selnote">${esc(selNote(sel.size))}</p><div class="row"><button class="btn" data-act="deselall" style="flex:0 0 auto;width:auto">Azzera</button><button class="btn primary" data-act="go" data-h="#compose" id="gocompose" ${sel.size ? '' : 'disabled'}>Avanti: componi i circuiti</button></div></div></div>`;
  $$('details.acc').forEach(d => d.addEventListener('toggle', () => { d.open ? openBrani.add(d.dataset.brano) : openBrani.delete(d.dataset.brano); })); gruppiToggle();
  const pv = $('#pervoto'); if (pv) pv.addEventListener('toggle', () => { openVoto = pv.open; });
  $$('input[data-sel]').forEach(inp => inp.addEventListener('change', () => toggleSel(inp.dataset.sel, inp.checked)));
};
/* 4.7: per ogni brano, i passaggi consolidati mai votati che non sono già tra quelli scelti; il tasto ne aggiunge uno a caso. */
const senzaVotoDi = (bid, sel) => tuttiDi(bid).filter(f => !eNuovo(f.id) && !infoVoto(f.id, VMAP) && !sel.has(f.id));
function senzaVotoBtn(bid, sel) {
  const n = senzaVotoDi(bid, sel).length;
  return `<button class="btn" data-act="addsenzavoto" data-brano="${esc(bid)}" ${n ? '' : 'disabled'} style="margin-bottom:8px">${n ? `+ Un passaggio senza voto, a caso (${n})` : 'Nessun passaggio consolidato senza voto da aggiungere'}</button>`;
}
function aggiungiSenzaVoto(bid) {
  const l = senzaVotoDi(bid, new Set(D.bozza.selezionati));
  if (!l.length) { toast('Nessun passaggio consolidato senza voto da aggiungere'); return; }
  const f = l[Math.floor(Math.random() * l.length)];
  toggleSel(f.id, true);
  const b = $(`[data-act="addsenzavoto"][data-brano="${CSS.escape(bid)}"]`); if (b) b.outerHTML = senzaVotoBtn(bid, new Set(D.bozza.selezionati));
  toast(`Aggiunto bb. ${f.battute}${f.titolo ? ' · ' + f.titolo : ''}`, 3000);
}
function selNote(n) {
  const k = D.bozza.cfg.slot || 3;
  if (!n) return 'Nessun passaggio scelto';
  const c = Math.ceil(n / k);
  return `${n} ${n === 1 ? 'passaggio scelto' : 'passaggi scelti'} · ${c} ${c === 1 ? 'circuito' : 'circuiti'} da ${k} slot${n % k ? ' (l\'ultimo da ' + (n % k) + ')' : ''}`;
}
function toggleSel(id, on) {
  const s = D.bozza.selezionati.filter(x => x !== id); if (on) s.push(id);
  D.bozza.selezionati = s; save();
  $$(`input[data-sel="${CSS.escape(id)}"]`).forEach(i => i.checked = on);
  const f = fr(id); if (f) { const list = C.frammenti.filter(x => x.brano === f.brano && !eNuovo(x.id)); const c = $(`[data-count="${CSS.escape(f.brano)}"]`); if (c) c.textContent = `${list.filter(x => s.includes(x.id)).length}/${list.length}`; }
  const g = $('#gocompose'); if (g) g.disabled = !s.length;
  const sn = $('#selnote'); if (sn) sn.textContent = selNote(s.length);
}
function previewHtml(f, noScore) {
  const keys = Object.keys(f.andate || {}).sort();
  return `<div class="label">${esc(branoNome(f.brano))}</div>
  <h2><span class="bat">${esc(f.battute)}</span> ${esc(f.titolo)}</h2>
  ${noScore ? "" : scoreOpen(f)}
  ${f.parti ? `<p class="small muted" style="margin:-6px 0 12px">Parti: ${f.parti.map(esc).join(' + ')}</p>` : ''}
  <div class="label">Nodo motorio</div><p>${fmtText(f.nodo_motorio)}</p>
  ${isResistenza(f) ? `<div class="hint">${fmtText(AVV.resistenza)}</div>` : ''}
  ${keys.map(k => `<div class="card" style="margin-bottom:10px"><div class="label">Suggerimenti del catalogo · andata ${esc(k)}</div><p style="margin:6px 0"><b>Rep 2.</b> ${fmtText(f.andate[k].rep2)}</p><p style="margin:6px 0"><b>Rep 3.</b> ${fmtText(f.andate[k].rep3)}</p></div>`).join('')}
  <div class="label">Verifica Rep 4</div><p>${fmtText(f.rep4_verifica)}</p>
  ${f.note ? `<div class="label">Note</div><p>${fmtText(f.note)}</p>` : ''}
`;
}
function openPreview(id) {
  const f = fr(id); if (!f) return;
  const on = D.bozza.selezionati.includes(id);
  openSheet(previewHtml(f) + `
    <button class="btn ${on ? '' : 'primary'}" data-act="presel" data-id="${esc(id)}">${on ? 'Togli dalla selezione' : 'Seleziona'}</button>
    ${eNuovo(id) ? '' : `<button class="btn" data-act="ciclo" data-id="${esc(id)}">${D.cicli[id] ? `Ciclo intensivo ${D.cicli[id].n}+${D.cicli[id].m}` : 'Ciclo intensivo'}</button>`}
    <button class="btn" data-act="go" data-h="#frag/${encodeURIComponent(id)}">Cronologia del frammento</button>
    <button class="btn" data-act="go" data-h="#form/${encodeURIComponent(f.brano)}/${encodeURIComponent(id)}">Modifica${eModificato(id) ? ' (già modificato)' : ''}</button>
    <button class="btn" data-act="closesheet">Chiudi</button>`);
}

/* ================= FORM FRAMMENTO ================= */
SCREENS.form = (brano, fid) => {
  const f = fid ? fr(fid) : null;   // anche un frammento del catalogo: salvando se ne fa una copia modificata
  if (fid && (!f || C.fnasc.has(fid))) { replaceTo('#select'); return; }
  const cat = !!fid && C.orig.has(fid), segue = fid ? seguente(fid) : null;
  const v = f || { battute: '', titolo: '', priorita: 1, famiglia: null, nodo_motorio: '', andate: {}, rep4_verifica: '', note: '' };
  const A = n => (v.andate && v.andate[n]) || { rep2: '', rep3: '' };
  const andataFields = n => `<div class="field"><label>Andata ${n} · Rep 2</label><textarea data-f="a${n}r2">${esc(A(n).rep2)}</textarea></div><div class="field"><label>Andata ${n} · Rep 3</label><textarea data-f="a${n}r3">${esc(A(n).rep3)}</textarea></div>`;
  app.innerHTML = header(f ? 'Modifica frammento' : 'Aggiungi frammento', branoNome(brano), '#select') + `<main class="wrap">
    ${cat ? `<div class="hint">${eModificato(fid) ? 'Frammento del catalogo già modificato da te.' : 'Frammento del catalogo: salvando ne tieni una versione tua.'} L'originale resta e si può ripristinare.</div>` : ''}
    ${f ? statoRiga(fid) : ''}
    <p class="muted small">Per i frammenti uniti scrivi una riga per parte con il prefisso, es. «bb. 16-18: …» e a capo «bb. 18-19: …».</p>
    <div class="field"><label>Battute *</label><input type="text" data-f="battute" value="${esc(v.battute)}" placeholder="es. 24-28"></div>
    <div class="field"><label>Titolo</label><input type="text" data-f="titolo" value="${esc(v.titolo)}"></div>
    <div class="field"><label>Nodo motorio</label><textarea data-f="nodo">${esc(v.nodo_motorio)}</textarea></div>
    ${andataFields(1)}${andataFields(2)}
    <details class="sub2" ${(v.andate && (v.andate['3'] || v.andate['4'])) ? 'open' : ''}><summary>Andate 3 e 4 (facoltative)</summary><div>${andataFields(3)}${andataFields(4)}</div></details>
    <div class="field"><label>Verifica Rep 4</label><textarea data-f="rep4">${esc(v.rep4_verifica)}</textarea></div>
    <div class="field"><label>Note</label><textarea data-f="note">${esc(v.note || '')}</textarea></div>
    ${f ? `<section class="card" style="margin-top:6px"><div class="label" style="margin-bottom:8px">Cambiare la divisione</div>
      ${eIntervallo(f) && ultimaBattuta(f) > primaBattuta(f) ? `<button class="btn" data-act="frsplit" data-id="${esc(fid)}">Dividi in due</button>` : ''}
      ${segue && eIntervallo(f) && eIntervallo(segue) ? `<button class="btn" data-act="frmerge" data-id="${esc(fid)}">Unisci al seguente (bb. ${esc(segue.battute)})</button>` : ''}
      ${eModificato(fid) ? `<button class="btn" data-act="frrestore" data-id="${esc(fid)}">Ripristina l'originale del catalogo</button>` : ''}
      <button class="btn danger" data-act="delfrag" data-id="${esc(fid)}" style="margin-bottom:0">${cat ? 'Nascondi dagli elenchi' : 'Elimina il frammento'}</button>
      <p class="small muted" style="margin:8px 0 0">Dividere e unire usano il frammento com'è salvato: se hai cambiato qualcosa qui sopra, prima salva.</p></section>` : ''}
  </main><div class="bar"><div class="inner"><button class="btn primary" data-act="savefrag" data-brano="${esc(brano)}" data-id="${esc(fid || '')}">Salva frammento</button></div></div>`;
};
function slug(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30); }
function saveFrag(brano, fid) {
  const g = k => { const el = $(`[data-f="${k}"]`); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  if (!g('battute')) { toast('Scrivi le battute'); return; }
  const fam = (fid && fr(fid) && fr(fid).famiglia) || null;   // 4.4: famiglie e trillo 3-5 non si mostrano più; restano nei dati
  const andate = {};
  [1, 2, 3, 4].forEach(n => { const r2 = g(`a${n}r2`), r3 = g(`a${n}r3`); if (n <= 2 || r2 || r3) andate[String(n)] = { rep2: r2, rep3: r3 }; });
  // modificando un frammento esistente si conservano i campi che il modulo non mostra (es. «parti»)
  const obj = Object.assign(fid && fr(fid) ? JSON.parse(JSON.stringify(fr(fid))) : {}, {
    id: fid || `${brano}-${slug(g('battute'))}-u${Date.now().toString(36)}`,
    brano, battute: g('battute'), titolo: g('titolo'), priorita: (fid && fr(fid) && fr(fid).priorita) || 1, famiglia: fam,   // 3.7.1: la priorità non si mostra più; resta nei dati
    nodo_motorio: g('nodo'), andate, rep4_verifica: g('rep4')
  });
  if (g('note')) obj.note = g('note'); else delete obj.note;
  if (!fid) D.stato_frammenti[obj.id] = 'nuovo';   // 3.7: un frammento aggiunto a mano parte nuovo
  const prima = fid ? fr(fid) : null;   // 4.2: storia dei frammenti
  if (!fid) segnaStoria('aggiunta', { brano, in: [frRif(obj)] });
  else if (prima && prima.battute !== obj.battute) segnaStoria('modifica', { brano, frammento: frRif(obj), battute_prima: prima.battute });
  const i = D.frammenti_utente.findIndex(x => x.id === obj.id);
  if (i >= 0) D.frammenti_utente[i] = obj; else D.frammenti_utente.push(obj);
  save(); buildCat(); openBrani.add(brano); toast('Frammento salvato'); goBack('#select');
}

/* ================= COMPOSIZIONE ================= */
const slotLab = (i, ci) => (i < 26 ? String.fromCharCode(65 + i) : 'Z' + (i - 25)) + (ci + 1);
SCREENS.compose = () => {
  const B = D.bozza, sel = B.selezionati.filter(id => fr(id) && !eNuovo(id));
  if (!sel.length) { replaceTo('#select'); return; }
  const okA = n => Number.isInteger(n) && n >= LIM.andate[0] && n <= LIM.andate[1];
  B.circuiti = (B.circuiti || []).map(c => ({ andate: okA(c.andate) ? c.andate : 3, slot: (c.slot || []).filter(id => sel.includes(id)) }));
  if (!B.circuiti.some(c => c.slot.length)) B.circuiti = chunk(sel, B.cfg.slot || 3).map(s => ({ andate: B.cfg.andate || 3, slot: s }));
  save();
  const placed = new Set(B.circuiti.flatMap(c => c.slot));
  const tray = sel.filter(id => !placed.has(id));
  const VM = mappaVoti();
  const fname = id => { const f = fr(id); return f ? `<b class="bat">${esc(f.battute)}</b><span class="t">${esc(branoNome(f.brano).split(',')[0])}${f.titolo ? ' · ' + esc(f.titolo) : ''}</span>` : esc(id); };
  const circs = B.circuiti.map((c, ci) => `<section class="circ"><div class="circh"><h3>Circuito ${ci + 1}</h3>
      <span class="small muted">Andate</span>${numSeg([2, 3, 4, 5], c.andate, n => `data-act="andate" data-ci="${ci}" data-n="${n}"`, `data-act="andatenum" data-ci="${ci}"`)}</div>
      ${c.slot.map((id, i) => `<div class="slot"${votoStyle(id, VM)}><span class="lab">${slotLab(i, ci)}</span><span class="nm">${fname(id)}</span>${votoChip(id, VM)}${fr(id) ? scoreBtn(fr(id), `c${ci}-${i}:`) : ''}
        <button class="ib" data-act="mv" data-ci="${ci}" data-i="${i}" data-d="-1" aria-label="Sposta su"${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="ib" data-act="mv" data-ci="${ci}" data-i="${i}" data-d="1" aria-label="Sposta giù"${i === c.slot.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="ib" data-act="slotmenu" data-ci="${ci}" data-i="${i}" aria-label="Altre azioni sullo slot ${slotLab(i, ci)}">⋯</button></div>${fr(id) ? scoreBox(fr(id), `c${ci}-${i}:`) : ''}`).join('') || '<p class="muted small">Nessuno slot: aggiungine uno qui sotto, altrimenti questo circuito viene ignorato.</p>'}
      <select class="sel" data-addslot="${ci}" style="margin-top:8px;width:100%" aria-label="Aggiungi uno slot al circuito ${ci + 1}"><option value="">+ Aggiungi slot…</option>${sel.map(id => `<option value="${esc(id)}">${esc(frLabel(id))} · ${esc((fr(id) || {}).titolo || '')}</option>`).join('')}</select>
    </section>`).join('');
  const nCirc = B.circuiti.filter(c => c.slot.length).length, nSlot = B.circuiti.reduce((a, c) => a + c.slot.length, 0);
  app.innerHTML = header('Componi i circuiti', 'Ordine degli slot e numero di andate', '#select') + `<main class="wrap" style="padding-bottom:calc(150px + env(safe-area-inset-bottom))">
    ${steps(['Tipo', 'Passaggi', 'Circuiti'], 2)}
    <p class="lead">Frecce: ordine. ⋯: sposta o togli. <button class="link" data-act="go" data-h="#rules/fable">Regole di Fable</button> (solo da consultare)</p>
    ${tray.length ? `<section class="card"><div class="label">Da collocare</div>${tray.map(id => `<div class="slot"${votoStyle(id, VM)}><span class="nm">${fname(id)}</span>${votoChip(id, VM)}${fr(id) ? scoreBtn(fr(id), 'tray:') : ''}${B.circuiti.map((c, ci) => `<button class="ib" data-act="place" data-id="${esc(id)}" data-ci="${ci}">C${ci + 1}</button>`).join('')}</div>${fr(id) ? scoreBox(fr(id), 'tray:') : ''}`).join('')}</section>` : ''}
    ${nSlot > 1 ? '<button class="btn" data-act="mescola">Mescola</button>' : ''}
    ${circs}
    <button class="btn" data-act="addcirc">+ Nuovo circuito</button>
  </main><div class="bar"><div class="inner"><p class="barnote">${nCircuiti(nCirc)} · ${nSlot} slot in tutto${durataTesto(B.circuiti)}</p><button class="btn primary xl" data-act="start">Inizia</button></div></div>`;
  $$('select[data-addslot]').forEach(s => s.addEventListener('change', () => { if (!s.value) return; B.circuiti[+s.dataset.addslot].slot.push(s.value); save(); render(); }));
};
/* 5.0: quanto durerà, a occhio. Secondi per slot nei circuiti delle ultime quattro settimane, secondo lo stato che il
   passaggio aveva prima (-1 = mai votato). È un'informazione, non un tempo da rispettare. */
function durataTesto(circuiti) {
  const t = todayStr(), M = mappaVoti(), per = new Map(), tot = [0, 0];
  D.sessioni.forEach(s => {
    if (s.tipo !== 'circuito' || s.modo === 'libero' || aMemoria(s) || giorniTra(s.data, t) > 28) return;
    const vis = new Map(); s.log.forEach(l => { if (l.frammento) { const k = l.circuito + '|' + l.frammento, x = vis.get(k) || { c: l.circuito, fid: l.frammento, sec: 0 }; x.sec += l.secondi || 0; vis.set(k, x); } });
    vis.forEach(x => {
      const c = (s.circuiti || []).find(y => y.n === x.c), v = M.get(x.fid), prima = v ? v.storia.filter(e => e.d < s.data).pop() : null; if (!c || !(c.andate_previste > 0)) return;
      const liv = prima ? statoVoto(prima).liv : -1, y = per.get(liv) || [0, 0], m = x.sec / c.andate_previste; y[0] += m; y[1]++; per.set(liv, y); tot[0] += m; tot[1]++;
    });
  });
  if (tot[1] < 10) return '';
  const sec = circuiti.reduce((a, c) => a + c.andate * c.slot.reduce((b, id) => { const v = M.get(id), y = per.get(v ? statoVoto(v.ultimo).liv : -1); return b + (y && y[1] >= 5 ? y[0] / y[1] : tot[0] / tot[1]); }, 0), 0);
  return sec ? ` · circa ${fmtMinRound(Math.max(1, Math.round(sec / 300)) * 300)}` : '';
}
/* 4.5: «Mescola». Ridistribuisce i frammenti già nei circuiti (stesso numero di slot per circuito, andate invariate).
   In ordine di importanza: 1) mai due frammenti dello stesso brano uno dopo l'altro (anche dall'ultimo slot al primo,
   perché il circuito si ripete); 2) frammenti vicini nella partitura in circuiti diversi; se devono stare nello stesso
   circuito, il più lontano possibile (uno primo, l'altro a metà). Ricerca casuale con scambi: ogni tocco dà una soluzione diversa. */
function costoMescola(circ, pos) {
  let c = 0;
  circ.forEach(sl => {
    const n = sl.length, half = Math.floor(n / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (j === i || (n === 2 && i === 1)) continue;
      const a = fr(sl[i]), b = fr(sl[j]);
      if (a && b && a.brano === b.brano) c += 1000;
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = fr(sl[i]), b = fr(sl[j]);
      if (!a || !b || a.brano !== b.brano || Math.abs(pos[sl[i]] - pos[sl[j]]) !== 1) continue;
      const d = Math.min(j - i, n - (j - i));
      c += 30 + 5 * (half - d) + (i === 0 ? 0 : 1);
    }
  });
  return c;
}
function mescolaCircuiti(circuiti, prove) {
  const ids = circuiti.flatMap(c => c.slot), lens = circuiti.map(c => c.slot.length);
  if (ids.length < 2) return circuiti;
  const pos = {};
  new Set(ids.map(id => (fr(id) || {}).brano)).forEach(bid => { if (bid) tuttiDi(bid).forEach((f, k) => { pos[f.id] = k; }); });
  const taglia = arr => { let k = 0; return lens.map(n => arr.slice(k, k += n)); };
  let best = null, bestC = Infinity;
  for (let r = 0; r < (prove || 40); r++) {
    const a = ids.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    let cur = costoMescola(taglia(a), pos), migliora = true;
    while (migliora) {
      migliora = false;
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        [a[i], a[j]] = [a[j], a[i]];
        const c = costoMescola(taglia(a), pos);
        if (c < cur) { cur = c; migliora = true; } else [a[i], a[j]] = [a[j], a[i]];
      }
    }
    if (cur < bestC) { bestC = cur; best = a.slice(); }
    if (bestC === 0) break;
  }
  const out = taglia(best);
  return circuiti.map((c, k) => Object.assign({}, c, { slot: out[k] }));
}
function slotMenu(ci, i) {
  const B = D.bozza, id = B.circuiti[ci].slot[i];
  openSheet(`<h2>Slot ${slotLab(i, ci)} · ${esc(frLabel(id))}</h2>
    <div class="label" style="margin-bottom:6px">Sposta nel circuito</div>
    <div class="row" style="flex-wrap:wrap;margin-bottom:12px">${B.circuiti.map((c, k) => k === ci ? '' : `<button class="btn" style="flex:0 0 auto;width:auto" data-act="moveto" data-ci="${ci}" data-i="${i}" data-to="${k}">Circuito ${k + 1}</button>`).join('')}
    <button class="btn" style="flex:0 0 auto;width:auto" data-act="moveto" data-ci="${ci}" data-i="${i}" data-to="new">Nuovo circuito</button></div>
    <button class="btn" data-act="preview" data-id="${esc(id)}">Anteprima</button>
    <button class="btn danger" data-act="rmslot" data-ci="${ci}" data-i="${i}">Togli dal circuito</button>
    <button class="btn" data-act="closesheet">Chiudi</button>`);
}
