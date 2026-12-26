
/* ================= SESSIONE ================= */
const newCur = () => ({ voto: null, stato: null, arresto: false, drop_out: false, note: '', bpm: {} });
function startSession(modo) {
  modo = modo === 'libero' ? 'libero' : 'scritti';
  const circ = modo === 'libero'
    ? D.bozza.circuiti_lib.filter(c => c.slot.length).map((c, i) => ({ n: i + 1, andate_previste: c.andate, slot: c.slot.map((s, j) => ({ etichetta: slotLab(j, i), frammento: null, brano: s.brano, battute: (s.battute || '').trim() })) }))
    : D.bozza.circuiti.filter(c => c.slot.length).map((c, i) => ({ n: i + 1, andate_previste: c.andate, slot: c.slot.filter(fid => !eNuovo(fid)).map((fid, j) => ({ etichetta: slotLab(j, i), frammento: fid })) })).filter(c => c.slot.length);   // 3.7: solo frammenti consolidati (lo slot di controllo non si crea più)
  if (!circ.length) { toast('Aggiungi almeno uno slot'); return; }
  const now = Date.now(); navDepth = 0;
  D.sessione_aperta = { tipo: 'circuito', modo, id: 's' + now.toString(36), data: todayStr(), inizio: new Date(now).toISOString(), circuiti: circ,
    pos: { c: 0, a: 1, s: 0, r: 1 }, cur: newCur(), dropout: {}, vincoli: {}, log: [],
    timer: { sess: 0, slot: 0, since: now, seen: now } };
  if (modo === 'scritti') riprendiRimasti(D.sessione_aperta);
  azzeraBozza();
  save(); replaceTo('#run');
}
/* 3.6: il circuito appena partito non resta nella composizione: il prossimo «nuovo circuito» parte da zero
   (per rifarlo uguale c'è «Ripeti la sessione»). Restano solo le preferenze (tipo, slot, andate). */
function azzeraBozza() { const B = D.bozza; B.selezionati = []; B.circuiti = []; B.circuiti_lib = []; }
/* 3.6: un'andata in più al circuito in corso (toglierne non serve: c'è il drop-out). */
function addAndata() {
  const S = D.sessione_aperta; if (!S || S.tipo !== 'circuito') return;
  const circ = S.circuiti[S.pos.c];
  if (circ.andate_previste >= LIM.andate[1]) { toast(`Al massimo ${LIM.andate[1]} andate`); return; }
  circ.andate_previste++; save(); toast(`Circuito ${circ.n}: ora ${circ.andate_previste} andate`); render(); runMenu();
}
function fold(T) { if (T.since) { const n = Date.now(), d = (n - T.since) / 1000; T.slot += d; T.sess += d; T.since = n; } }
const tRun = T => T.since ? (Date.now() - T.since) / 1000 : 0;
const slotKey = sl => sl.frammento || ('L|' + sl.brano + '|' + (sl.battute || ''));
function isDropped(S, c, a, sl) { const m = S.dropout[c + '|' + slotKey(sl)]; return m != null && a >= m; }   // 3.5: fuori già dall'andata in cui lo segni
function advance(S, p) {
  const CC = S.circuiti; let c = p.c, a = p.a, s = p.s + 1;
  for (let g = 0; g < 100000; g++) {
    if (c >= CC.length) return null;
    const ci = CC[c];
    if (!ci.slot.length) { c++; a = 1; s = 0; continue; }   // 5.0: circuito svuotato (i suoi passaggi sono stati spostati)
    if (s >= ci.slot.length) { s = 0; a++; }
    if (a > ci.andate_previste) { c++; a = 1; s = 0; continue; }
    if (!isDropped(S, c, a, ci.slot[s])) return { c, a, s, r: 1 };
    s++;
  }
  return null;
}
function retreat(S, p) {
  const CC = S.circuiti; let c = p.c, a = p.a, s = p.s - 1;
  for (let g = 0; g < 100000; g++) {
    if (s < 0) {
      a--;
      if (a < 1) { c--; if (c < 0) return null; a = CC[c].andate_previste; }
      s = CC[c].slot.length - 1; if (s < 0) continue;
    }
    if (!isDropped(S, c, a, CC[c].slot[s])) return { c, a, s };
    s--;
  }
  return null;
}
/* A che punto è la sessione: slot già passati e slot totali (esclusi quelli in drop-out). */
function progress(S) {
  let p = { c: 0, a: 1, s: -1 }, i = 0, cur = 0, n;
  while ((n = advance(S, p)) && i < 5000) { if (n.c === S.pos.c && n.a === S.pos.a && n.s === S.pos.s) cur = i; i++; p = n; }
  return { done: cur, tot: Math.max(1, i) };
}
/* Che cosa viene dopo lo slot corrente: lo dice il pulsante «Fatto». */
function nextInfo(S) {
  const n = advance(S, S.pos); if (!n) return 'poi: fine della sessione';
  const circ = S.circuiti[n.c], sl = circ.slot[n.s];
  const what = sl.frammento ? 'bb. ' + frLabel(sl.frammento) : branoCorto(sl.brano) + (sl.battute ? ' bb. ' + sl.battute : '');
  const pre = n.c !== S.pos.c ? `Circuito ${circ.n} · ` : n.a !== S.pos.a ? `Andata ${n.a} · ` : '';
  return `poi: ${pre}${sl.etichetta} · ${what}`;
}
function finalizeSlot(S, rc) {
  fold(S.timer);
  const circ = S.circuiti[S.pos.c], sl = circ.slot[S.pos.s], f = fr(sl.frammento), bpm = S.cur.bpm || {};
  const e = { circuito: circ.n, andata: S.pos.a, etichetta: sl.etichetta, frammento: sl.frammento || null, brano: f ? f.brano : (sl.brano || null),
    secondi: Math.round(S.timer.slot), rep_completate: rc, arresto: S.cur.arresto, drop_out: S.cur.drop_out, note: S.cur.note };
  if (S.modo === 'libero') { e.battute = sl.battute || ''; e.rep_completate = null; }
  else if (f) {
    if (sl.ctrl) { e.controllo = true; vincLog(e, S, sl.frammento, rc >= 1 ? Math.min(3, rc + 1) : 0); }
    else { vincLog(e, S, sl.frammento, rc); if (S.cur.test && S.cur.voto != null) { e.test = S.cur.test; e.voto = S.cur.voto; if (S.cur.stato) e.stato = S.cur.stato; if (S.cur.cieco) e.cieco = true; if (S.cur.tardi) e.tardi = true; e.app = APP_VERSION; } }
    if (bpm[2] != null) e.bpm_rep2 = bpm[2]; if (bpm[3] != null) e.bpm_rep3 = bpm[3];
  }
  if ((rc != null && rc > 0) || e.test || e.drop_out || e.secondi >= (S.modo === 'libero' ? 1 : 5)) S.log.push(e);   // 5.0: un drop-out resta sempre, così si può annullare
  S.timer.slot = 0; S.cur = newCur();
}
function moveNext(S) {
  const prev = S.pos, n = advance(S, prev);
  if (!n) { S.pos.r = 1; S.timer.slot = 0; closeSession(); return; }
  if (n.c !== prev.c) toast(`Circuito ${S.circuiti[n.c].n} · Andata 1`);
  else if (n.a !== prev.a) toast(`Andata ${n.a} di ${S.circuiti[n.c].andate_previste}`);
  S.pos = n; save(); render();
}
/* Da sessione aperta a voce dello storico (chiude lo slot o il tratto in corso). */
function chiudiVoce(S) {
  fold(S.timer);
  if (S.tipo === 'libera') freeSeg(S);
  else if (S.tipo === 'cucitura') { if (S.pos.r > 1 || S.timer.slot >= 5) cucFinalize(S, S.pos.r - 1); }
  else if (S.tipo === 'prova') { if (S.timer.slot >= 1) provaFinalize(S); }
  else if (S.pos.r > 1 || S.cur.rep || S.timer.slot >= 5) finalizeSlot(S, S.modo === 'libero' ? null : repOra(S));
  const ses = { id: S.id, tipo: S.tipo || 'circuito', modo: S.modo || null, data: S.data, inizio: S.inizio, fine: new Date().toISOString(), secondi_cronometro: Math.round(S.timer.sess), circuiti: S.circuiti || [], brani: S.brani || undefined, studiati: S.studiati || undefined, brano: S.brano || undefined, frammenti: S.frammenti || undefined, log: S.log };
  segnaMemoria([ses]);
  return ses;
}
function closeSession(silent) {
  const S = D.sessione_aperta; if (!S) return;
  const ses = chiudiVoce(S);
  D.sessioni.push(ses); D.sessione_aperta = null; salvaRimasti(S); save();
  if (!silent) { navDepth = 0; replaceTo('#summary/' + ses.id); }
}
/* ---- circuiti rimasti (5.0) ----
   «Termina e salva» tiene i passaggi preparati e mai suonati, circuito per circuito, in D.rimasti; Oggi li ripropone con
   «Riprendi». Escono dall'elenco quando li metti in una sessione o quando nel frattempo ricevono un voto. */
const suonato = l => l.frammento && (l.rep_completate > 0 || l.test || l.drop_out);
const soloSlot = (cc, ok) => cc.map(c => ({ andate: c.andate, slot: c.slot.filter(ok) })).filter(c => c.slot.length);
function salvaRimasti(S) {
  if (S.tipo !== 'circuito' || S.modo === 'libero') return;
  const fatti = new Set(S.log.filter(suonato).map(l => l.frammento)), visti = new Set(), una = id => id && !fatti.has(id) && !visti.has(id) && !!visti.add(id);
  const nuovi = soloSlot(S.circuiti.map(c => ({ andate: c.andate_previste, slot: c.slot.map(x => x.frammento) })), una), prima = rimastiOra();
  if (nuovi.length) D.rimasti = { sid: S.id, data: S.data, ora: new Date().toISOString(), circuiti: [...nuovi, ...(prima ? soloSlot(prima.circuiti, una) : [])] };
}
function rimastiOra() {
  const R = D.rimasti; if (!R) return null;
  const M = mappaVoti(), dopo = new Set();
  allSessions().forEach(s => { if (s.id !== R.sid && s.inizio > R.ora) (s.log || []).filter(suonato).forEach(l => dopo.add(l.frammento)); });
  const circuiti = soloSlot(R.circuiti, id => { const f = fr(id), x = M.get(id); return f && !C.fnasc.has(id) && !C.hidden.has(f.brano) && !eNuovo(id) && !dopo.has(id) && !(x && x.ultimo.d >= R.data); });
  return circuiti.length ? { data: R.data, circuiti, n: circuiti.reduce((a, c) => a + c.slot.length, 0) } : null;
}
/* I passaggi della sessione che parte escono dai rimasti; se la scarti tornano (rimasti_prima). */
function riprendiRimasti(S) {
  const R = D.rimasti; if (!R) return;
  const dentro = new Set(S.circuiti.flatMap(c => c.slot.map(x => x.frammento)));
  if (!R.circuiti.some(c => c.slot.some(id => dentro.has(id)))) return;
  const cc = soloSlot(R.circuiti, id => !dentro.has(id));
  S.rimasti_prima = R; D.rimasti = cc.length ? Object.assign({}, R, { circuiti: cc }) : null;
}
async function riprendi() {
  const R = rimastiOra(), B = D.bozza; if (!R) return;
  if (B.selezionati.length && !(await ask({ title: 'Lasciare la scelta in corso?', text: `Hai già scelto ${B.selezionati.length === 1 ? 'un passaggio' : B.selezionati.length + ' passaggi'}: al loro posto entrano i circuiti rimasti.`, ok: 'Riprendi i circuiti rimasti' }))) return;
  B.cfg.tipo = 'circuito'; B.cfg.modo = 'scritti';
  B.circuiti = R.circuiti.map(c => ({ andate: c.andate, slot: [...c.slot] })); B.selezionati = R.circuiti.flatMap(c => c.slot);
  save(); go('#compose');
}
const nCircuiti = n => n === 1 ? '1 circuito' : n + ' circuiti', nPassaggi = n => n === 1 ? '1 passaggio' : n + ' passaggi';
function resumeIfPaused(S) { if (!S.timer.since) { S.timer.since = Date.now(); toast('Cronometro ripreso'); } }

/* ---- schermo acceso ---- */
let wake = null;
const AND = window.AndroidApp || null;
async function requestWake() { if (AND) { try { AND.keepScreenOn(true); } catch (e) { } return; } try { if ('wakeLock' in navigator && !wake && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; } }
function releaseWake() { if (AND) { try { AND.keepScreenOn(false); } catch (e) { } return; } try { if (wake) wake.release(); } catch (e) { } wake = null; }

/* ---- cronometro dimenticato acceso ---- */
/* Se l'app resta chiusa o in secondo piano a lungo con il cronometro in funzione, al ritorno chiede
   se quel tempo va contato. Non decide mai da sola. */
const STALE_MS = 15 * 60 * 1000;
function checkStale(from) {
  const S = D.sessione_aperta; if (!S || !S.timer.since || !from) return;
  const gap = Date.now() - Math.max(from, S.timer.since); if (gap < STALE_MS) return;
  const sec = Math.round(gap / 1000), T = S.timer;
  ask({ title: 'Il cronometro è rimasto acceso', text: `L'app è stata chiusa o in secondo piano per ${fmtMinRound(sec)} con il cronometro in funzione. Stavi studiando?`,
    ok: 'Sì, conta tutto il tempo', alt: `No, togli ${fmtMinRound(sec)}`, cancel: 'Decido dopo (per ora resta contato)' }).then(r => {
    if (r !== 'alt' || D.sessione_aperta !== S) return;
    fold(T); T.slot = Math.max(0, T.slot - sec); T.sess = Math.max(0, T.sess - sec); save(); render(); toast(`Tolti ${fmtMinRound(sec)}`);
  });
}
document.addEventListener('visibilitychange', () => {
  const S = D.sessione_aperta;
  if (document.visibilityState === 'hidden') { if (S) S.timer.hid = Date.now(); save(); return; }
  if (!S) return;
  if ((location.hash === '#run' && S.timer.since) || location.hash === '#spartito') requestWake();
  const from = S.timer.hid; delete S.timer.hid;
  checkStale(from);
});

/* ================= ESECUZIONE ================= */
function runHead(S, extra) {
  const { c, a, s } = S.pos, circ = S.circuiti[c], sl = circ.slot[s], T = S.timer, running = !!T.since, pr = progress(S);
  const chips = circ.slot.map((x, i) => `<span class="chip ${i === s ? 'cur' : i < s ? 'done' : ''} ${isDropped(S, c, a, x) ? 'drop' : ''}">${esc(x.etichetta)}</span>`).join('');
  return `<div class="runh ${running ? '' : 'paused'}">
    <div class="l1"><span class="grow">Circuito ${circ.n} · Andata ${a}/${circ.andate_previste} · Slot ${esc(sl.etichetta)}</span>${spBtn(S)}${gpBtn()}<button class="ib" data-act="runmenu" aria-label="Menu della sessione">⋯</button></div>
    ${extra.lines || ''}
    <div class="pos">${chips}${extra.dots || ''}</div>
    <div class="progrow"><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.tot}" aria-valuenow="${pr.done}" aria-label="Avanzamento della sessione"><span style="width:${(pr.done / pr.tot * 100).toFixed(1)}%"></span></div><span>slot ${pr.done + 1} di ${pr.tot}</span></div>
    <div class="timers"><span>Slot <b id="t-slot">${fmtClock(T.slot + tRun(T))}</b></span><span>Sessione <b id="t-sess">${fmtClock(T.sess + tRun(T))}</b></span>
      ${regBtn(S)}<button class="ib pausebtn" data-act="pause">${running ? 'Pausa' : 'Riprendi'}</button></div>
  </div>`;
}
/* 4.0: l'anello della Rep (avanzamento delle 4 Rep dello slot, con il tempo dello slot al centro). */
function repRing(o, S) {
  const R = 52, L = 2 * Math.PI * R, fr = Math.max(0, Math.min(1, o.frac || 0)), T = S.timer;
  return `<div class="repring" aria-hidden="true"><svg viewBox="0 0 120 120"><circle class="rt" cx="60" cy="60" r="${R}"/>${fr > 0 ? `<circle class="rf" cx="60" cy="60" r="${R}" stroke-dasharray="${(L * fr).toFixed(1)} ${L.toFixed(1)}"/>` : ''}</svg>
    <div class="ri"><span class="rl">${esc(o.lab)}</span>${o.big !== '' ? `<span class="rb">${esc(o.big)}<small>${esc(o.of || '')}</small></span>` : ''}${o.sub ? `<span class="rsub">${o.sub}</span>` : ''}<span class="rs" id="t-ring">slot ${fmtClock(T.slot + tRun(T))}</span></div></div>`;
}
function runTicker(S, extra) {
  let beat = 0;
  ticker = setInterval(() => {
    const T = S.timer, ts = $('#t-slot'), tt = $('#t-sess'); if (!tt) return;
    if (ts) ts.textContent = fmtClock(T.slot + tRun(T)); tt.textContent = fmtClock(T.sess + tRun(T));
    const tr = $('#t-ring'); if (tr) tr.textContent = 'slot ' + fmtClock(T.slot + tRun(T));
    if (extra) extra(T);
    if (++beat % 20 === 0) save();
  }, 1000);
  if (S.timer.since) requestWake(); else releaseWake();
}
SCREENS.run = () => {
  const S = D.sessione_aperta; if (!S) { replaceTo('#home'); return; }
  if (S.tipo === 'libera') return renderFree(S);
  if (S.tipo === 'cucitura') return renderCuc(S);
  if (S.tipo === 'prova') return renderProva(S);
  if (S.modo === 'libero') return renderLib(S);
  if (ctrlSlot(S)) return renderCtrl(S);
  if (unTocco(S)) return renderTocco(S);
  const { c, a, s, r } = S.pos, circ = S.circuiti[c], sl = circ.slot[s], f = fr(sl.frammento) || { battute: sl.frammento, titolo: '(frammento non trovato)', andate: {} };
  /* 3.5: Rep 1 (test a freddo) solo alla prima andata del frammento nella sessione; dopo, una Rep di contesto.
     Rep 2 e Rep 3 con la variante scelta da te; Rep 4 è un'esecuzione, senza metronomo né domande. */
  const fid = sl.frammento, res = isResistenza(f), prima = primaVolta(S, fid);
  const eTest = r === 1 && chiedeTest(S, fid), sOggi = r === 3 ? statoOggi(S, fid) : null;
  const x = r === 2 || r === 3 ? varianteDi(S, fid, r) : null;
  let body, avvisi = '';
  if (r === 1 && prima) body = fmtText(slotTesto('rep1')) + (eTest && AVV.test ? `<p>${fmtText(AVV.test)}</p>` : '');
  else if (r === 1) body = `<p>${fmtText(AVV.contesto || '')}</p>${contestoBatt(f) ? `<p><b class="bat">${esc(contestoBatt(f))}</b></p>` : ''}`;
  else if (x) {
    body = varianteBody(f, x, r);
    if (res) avvisi += avviso('Frammento di resistenza: dinamica scritta, test di PESO', AVV.resistenza);
    else if (r === 3 && sOggi && sOggi.liv >= LIV(VOTO.rep3_reale_da)) avvisi += avviso('Rep 3 con dinamica e pedale reali', AVV.reali);
  }
  else body = fmtText(slotTesto('rep4')) + (f.rep4_verifica ? `<span class="vlabel">Verifica</span>` + fmtText(f.rep4_verifica) : '');
  const nome = r === 1 ? (prima ? 'Rep 1' : 'Contesto') : 'Rep ' + r;
  const dots = `<span class="dots" aria-label="${nome}, passo ${r} di 4">${[1, 2, 3, 4].map(i => `<span class="dot ${i < r ? 'done' : i === r ? 'cur' : ''}"></span>`).join('')}</span>`;
  const poi = r === 1 ? (eTest ? 'poi: voto del test, quindi Rep 2' : 'poi: Rep 2') : (r === 2 || r === 3) && usaMetronomo(x) ? `poi: bpm (facoltativi), quindi ${r === 2 ? 'Rep 3' : 'Rep 4'}` : r === 2 ? 'poi: Rep 3' : r === 3 ? 'poi: Rep 4' : nextInfo(S);
  app.innerHTML = runHead(S, { dots, lines: `<div class="l2">${esc(branoNome(f.brano))}</div>
    <div class="l3"><span class="grow"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo)}</span>${fr(fid) && !eNuovo(fid) ? cicloBtn(fid) : ''}${scoreBtn(f, 'run:')}</div>` }) + `
  <main class="wrap" style="padding-bottom:calc(200px + env(safe-area-inset-bottom))">
    ${pausedBanner(S)}
    ${scoreBox(f, 'run:')}
    ${repRing(r === 1 && !prima ? { lab: 'Contesto', big: '', sub: esc(contestoBatt(f) || '±2 battute') + ' · 85-90%', frac: 0 } : { lab: 'Rep', big: r, of: '/4', frac: (r - 1) / 4 }, S)}
    <div class="repnum sr">${r === 1 && !prima ? 'Contesto' : 'Rep ' + r}<small>${r === 1 && !prima ? esc(contestoBatt(f) || '±2 battute') + ' · 85-90%' : 'di 4'}</small></div>
    ${r > 1 && S.cur.voto != null ? `<p class="diag">Test di oggi: ${esc(nomeVoto({ v: S.cur.voto, s: S.cur.stato }))}</p>` : ''}
    ${senzaStato(S, fid) ? `<p class="diag">Oggi senza stato · <button class="link" data-act="statotardi">Dai lo stato</button></p>` : ''}
    ${eTest ? `<p class="diag">Rep 1 è il test del giorno${infoVoto(fid) ? '' : ' · primo voto'}</p>` : ''}
    ${x ? `<div class="vrow"><span>Variante di Rep ${r} · <b>${esc(varianteNome(x))}</b></span><button class="link" data-act="vincolo">${x === LIBERO ? 'Scegli variante' : 'Cambia variante'}</button></div>${suggRiga(S, f, r)}` : ''}
    ${avvisi}
    ${istruzioni(r === 1 ? (prima ? 'Istruzioni di Rep 1' : 'Istruzioni della Rep di contesto') : x ? titoloIstr('Rep ' + r, x) : 'Istruzioni di Rep 4', body)}
    <div class="toggles">
      <label class="tg"><input type="checkbox" id="arresto" ${S.cur.arresto ? 'checked' : ''}> <span>Regola di arresto applicata</span></label>
    </div>
    <button class="btn dropb" data-act="dropnow">Drop-out: esce subito dal circuito</button>
    <details class="sub2" ${S.cur.note ? 'open' : ''}><summary>Note${S.cur.note ? ' ✎' : ''}</summary><div><textarea id="note" placeholder="Annotazioni su questo slot">${esc(S.cur.note)}</textarea></div></details>
    <details class="sub2"><summary>Nodo motorio</summary><div>${fmtText(f.nodo_motorio)}</div></details>
    ${f.note ? `<details class="sub2"><summary>Note del frammento</summary><div>${fmtText(f.note)}</div></details>` : ''}
    <details class="sub2"><summary>Regole fisse</summary><div><div class="label">Rep 2-3</div><p>${fmtText(slotTesto('rep2_3'))}</p><div class="label">Varianti e andate</div><p>${fmtText(slotTesto('andate'))}</p><div class="label">Regola di arresto</div><p>${fmtText(slotTesto('arresto'))}</p></div></details>
    <button class="link" data-act="repperrep">Un tocco per slot</button>
  </main>
  <div class="bar"><div class="inner">
    <div class="sec">${backBtn(S)}<button class="btn" data-act="skipslot">Salta slot ›</button></div>
    <button class="btn primary fatto" data-act="fatto">Fatto<small>${esc(poi)}</small></button>
  </div></div>`;
  $('#arresto').addEventListener('change', e => { S.cur.arresto = e.target.checked; save(); });
  $('#note').addEventListener('input', e => { S.cur.note = e.target.value; save(); });
  bindIstruzioni();
  runTicker(S);
};
/* ---- un tocco per slot (5.0) ----
   Quasi tutti gli slot finiscono a 4 Rep su 4: dopo il voto un solo tasto chiude lo slot. Rep fatte, varianti,
   arresto, note e istruzioni stanno sotto «Altro», con la guida Rep per Rep della 3.5 (D.impostazioni.rep_per_rep). */
const unTocco = S => S.tipo === 'circuito' && S.modo !== 'libero' && !D.impostazioni.rep_per_rep && !ctrlSlot(S);
const fidOra = S => S.circuiti[S.pos.c].slot[S.pos.s].frammento;
const chiudeSlot = S => !(S.pos.r === 1 && chiedeTest(S, fidOra(S)));   // falso solo quando manca ancora il test
const repFatte = S => S.cur.rep >= 1 && S.cur.rep <= 4 ? S.cur.rep : 4;
/* Rep da scrivere se lo slot si chiude prima di «Fatto» (fine della sessione, slot saltato). */
const repOra = S => S.cur.rep ? S.cur.rep : S.pos.r - 1;
let altroDi = null;   // slot con «Altro» aperto: passando al successivo si richiude
function renderTocco(S) {
  const { c, a, s, r } = S.pos, sl = S.circuiti[c].slot[s], fid = sl.frammento, f = fr(fid) || { battute: fid, titolo: '(frammento non trovato)', andate: {} };
  const test = !chiudeSlot(S), prima = primaVolta(S, fid), n = repFatte(S), qui = `${c}|${a}|${s}`, vr = [2, 3].map(k => [k, varianteDi(S, fid, k)]);
  const usate = vr.filter(x => x[1] !== LIBERO).map(x => `Rep ${x[0]}: ${varianteNome(x[1])}`), sOggi = statoOggi(S, fid), ctx = contestoBatt(f) || '±2 battute';
  const istr = (test || r > 1 || prima ? `<span class="vlabel">Rep 1</span>${fmtText(slotTesto('rep1'))}` : `<span class="vlabel">Rep 1, in contesto</span>${fmtText(AVV.contesto || '')}`)
    + `<span class="vlabel">Rep 2-3</span>${fmtText(slotTesto('rep2_3'))}<span class="vlabel">Rep 4</span>${fmtText(slotTesto('rep4'))}${f.rep4_verifica ? `<span class="vlabel">Verifica</span>${fmtText(f.rep4_verifica)}` : ''}`;
  app.innerHTML = runHead(S, { lines: `<div class="l2">${esc(branoNome(f.brano))}</div>
    <div class="l3"><span class="grow"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo)}</span>${fr(fid) && !eNuovo(fid) ? cicloBtn(fid) : ''}${scoreBtn(f, 'run:')}</div>` }) + `
  <main class="wrap" style="padding-bottom:calc(200px + env(safe-area-inset-bottom))">
    ${pausedBanner(S)}
    ${scoreBox(f, 'run:')}
    ${repRing(test ? { lab: 'Rep', big: 1, of: '/4', frac: 0 } : { lab: 'Rep', big: r < 4 ? r + '-4' : 4, frac: (r - 1) / 4 }, S)}
    <div class="repnum sr">${test ? 'Rep 1<small>di 4</small>' : r < 4 ? `Rep da ${r} a 4` : 'Rep 4'}</div>
    ${test ? `<p class="diag">Rep 1 è il test del giorno${infoVoto(fid) ? '' : ' · primo voto'}</p>` : ''}
    ${r > 1 && S.cur.voto != null ? `<p class="diag">Test di oggi: ${esc(nomeVoto({ v: S.cur.voto, s: S.cur.stato }))} · <button class="link" data-act="votocambia">Cambia</button></p>` : ''}
    ${senzaStato(S, fid) ? `<p class="diag">Oggi senza stato · <button class="link" data-act="statotardi">Dai lo stato</button></p>` : ''}
    ${r === 1 && !prima ? `<p class="diag">Rep 1 in contesto: ${esc(ctx)}, all'85-90%</p>` : ''}
    ${usate.length ? `<p class="diag">${esc(usate.join(' · '))}</p>` : ''}
    ${isResistenza(f) ? avviso('Frammento di resistenza: dinamica scritta, test di PESO', AVV.resistenza) : sOggi && sOggi.liv >= LIV(VOTO.rep3_reale_da) && !test ? '<p class="diag">Rep 3 con dinamica e pedale reali</p>' : ''}
    <button class="btn dropb" data-act="dropnow">Drop-out: esce subito dal circuito</button>
    <details class="sub2 altro" id="altro" ${altroDi === qui ? 'open' : ''}><summary>Altro${S.cur.note ? ' ✎' : ''}</summary><div>
      ${test ? '' : `<div class="optrow"><span>Rep fatte</span><div class="seg small">${[1, 2, 3, 4].map(k => `<button data-act="repfatte" data-n="${k}" class="${k === n ? 'on' : ''}" aria-pressed="${k === n}">${k}</button>`).join('')}</div></div>`}
      <label class="tg"><input type="checkbox" id="arresto" ${S.cur.arresto ? 'checked' : ''}> <span>Regola di arresto applicata</span></label>
      <textarea id="note" placeholder="Annotazioni su questo slot" aria-label="Note">${esc(S.cur.note)}</textarea>
      <details class="sub2"><summary>Varianti di Rep 2 e Rep 3</summary><div>${vr.map(([k, x]) => `<div class="vrow"><span>Rep ${k} · <b>${esc(varianteNome(x))}</b></span><button class="link" data-act="vincolo" data-rep="${k}">${x === LIBERO ? 'Scegli variante' : 'Cambia variante'}</button></div>${suggRiga(S, f, k)}`).join('')}</div></details>
      <details class="sub2"><summary>Istruzioni</summary><div class="instr">${istr}</div></details>
      <details class="sub2"><summary>Nodo motorio</summary><div>${fmtText(f.nodo_motorio)}</div></details>
      ${f.note ? `<details class="sub2"><summary>Note del frammento</summary><div>${fmtText(f.note)}</div></details>` : ''}
      <button class="link" data-act="repperrep">Guidami Rep per Rep</button>
    </div></details>
  </main>
  <div class="bar"><div class="inner">
    <div class="sec">${backBtn(S)}<button class="btn" data-act="skipslot">Salta slot ›</button></div>
    <button class="btn primary fatto" data-act="fatto">${test ? 'Fatto<small>poi: il voto</small>' : `Fatto, ${n} su 4<small>${esc(nextInfo(S))}</small>`}</button>
  </div></div>`;
  $('#arresto').addEventListener('change', e => { S.cur.arresto = e.target.checked; save(); });
  $('#note').addEventListener('input', e => { S.cur.note = e.target.value; save(); });
  $('#altro').addEventListener('toggle', e => { if (e.target.id === 'altro') altroDi = e.target.open ? qui : null; });
  runTicker(S);
}
/* «Fatto, 4 su 4»: chiude lo slot. Con MET o CLIC chiede prima i bpm, facoltativi. */
function chiudiTocco(S) {
  const fid = fidOra(S), n = repFatte(S), reps = [2, 3].filter(k => k <= n && usaMetronomo(varianteDi(S, fid, k)));
  const passo = i => { if (i < reps.length) return bpmSheet(S, reps[i], () => passo(i + 1)); finalizeSlot(S, n); moveNext(S); };
  passo(0);
}
/* Il voto del test con un tocco solo (cambia = da «Cambia», a voto già dato). */
function votoTocco(S, cambia) {
  const prima = votoPrima(fidOra(S)), era = S.cur.voto != null ? statoVoto({ v: S.cur.voto, s: S.cur.stato }).id : null;
  openSheet(`<h2>Voto del test</h2>
    <p class="small muted" style="margin:-6px 0 4px">${cambia ? 'Tocca lo stato giusto.' : prima ? 'Alla cieca: il voto precedente lo vedi dopo.' : 'Primo voto di questo frammento.'}</p>
    ${statiKeys(era)}
    <button class="btn" id="r1no" style="margin-top:10px">${era ? 'Togli il voto' : 'Avanti senza voto'}</button>`, sh => {
    /* cambiare stato dopo aver visto il voto precedente non è più alla cieca */
    const fine = id => { segnaTest(S, id, !prima || !era || (id === era && S.cur.cieco !== false)); S.pos.r = Math.max(2, S.pos.r); save(); render(); };
    $$('[data-sk]', sh).forEach(b => b.addEventListener('click', () => fine(b.dataset.sk)));
    $('#r1no', sh).addEventListener('click', () => fine(null));
  });
}
/* Scrive il voto del test nello slot in corso (null = nessun voto) e dice quando torna e com'era prima. */
function segnaTest(S, id, cieco) {
  const fid = fidOra(S), st = STATO.get(id), prima = votoPrima(fid);
  if (!st) { S.cur.voto = null; delete S.cur.stato; delete S.cur.cieco; delete S.cur.test; return; }
  S.cur.voto = st.valore; S.cur.stato = st.id; S.cur.cieco = cieco !== false; S.cur.test = { g: todayStr() }; chiudiRinvio(fid, 'voto');
  setTimeout(() => toast(`${st.nome} · ${tornaTesto(fid)}${prima ? ` · prima: ${nomeVoto(prima)}, ${giorniTra(prima.d, todayStr()) === 1 ? 'ieri' : giorniTra(prima.d, todayStr()) + ' giorni fa'}` : ''}`, 4000), 60);
}

/* Prima volta del frammento in questa sessione (vale anche per un frammento aggiunto a sessione in corso). */
/* 4.9.4: uno slot saltato alla Rep 1 (nessuna Rep fatta, nessun voto) non conta: il test si chiede all'andata dopo. */
const primaVolta = (S, fid) => !S.log.some(l => l.frammento === fid && (l.rep_completate == null || l.rep_completate > 0 || l.test));
/* 4.9.4: il passaggio è già stato suonato in questo slot o prima, ma oggi non ha uno stato: si può dare con un tocco. */
const senzaStato = (S, fid) => S.tipo === 'circuito' && !!fr(fid) && !eNuovo(fid) && !testatoOggi(S, fid) && (S.pos.r > 1 || !primaVolta(S, fid));
/* La Rep 1 di questo slot chiede il voto? Sì alla prima volta del frammento, se oggi non ha già un test con voto
   (o se il voto l'hai dato proprio in questo slot e sei tornato indietro per cambiarlo). */
const chiedeTest = (S, fid) => primaVolta(S, fid) && !!fr(fid) && (!!S.cur.test || !testatoOggi(S, fid));
/* Battute della Rep di contesto: 2 prima e 2 dopo il frammento. */
function contestoBatt(f) {
  const n = numeri(f); if (!n.length || !eIntervallo(f)) return '';
  return `bb. ${Math.max(1, n[0] - 2)}-${n[n.length - 1] + 2}`;
}
function renderLib(S) {
  const { c, s } = S.pos, circ = S.circuiti[c], sl = circ.slot[s], T = S.timer;
  app.innerHTML = runHead(S, {}) + `
  <main class="wrap" style="padding-bottom:calc(200px + env(safe-area-inset-bottom))">
    ${pausedBanner(S)}
    <div class="label" style="margin-top:14px">Circuito libero · solo tempi</div>
    <div class="cur-b">${esc(branoNome(sl.brano))}</div>
    ${sl.battute ? `<div style="font-size:var(--t-lg);font-weight:700" class="bat">bb. ${esc(sl.battute)}</div>` : ''}
    <div class="bigclock" id="t-big" style="margin-top:10px">${fmtClock(T.slot + tRun(T))}</div>
    <div class="small muted" style="margin-bottom:16px">tempo di questo slot</div>
    <button class="btn dropb" data-act="dropnow">Drop-out: esce subito dal circuito</button>
    <details class="sub2" ${S.cur.note ? 'open' : ''}><summary>Note${S.cur.note ? ' ✎' : ''}</summary><div><textarea id="note" placeholder="Annotazioni su questo slot">${esc(S.cur.note)}</textarea></div></details>
  </main>
  <div class="bar"><div class="inner">
    <div class="sec">${backBtn(S)}<button class="btn" data-act="runmenu">Menu</button></div>
    <button class="btn primary fatto" data-act="fatto">Fatto<small>${esc(nextInfo(S))}</small></button>
  </div></div>`;
  $('#note').addEventListener('input', e => { S.cur.note = e.target.value; save(); });
  runTicker(S, T2 => { const b = $('#t-big'); if (b) b.textContent = fmtClock(T2.slot + tRun(T2)); });
}
/* Drop-out manuale e immediato (3.5): lo slot si chiude con le Rep fatte e il frammento esce dal circuito
   già nell'andata in corso. S.dropout[circuito|slot] = andata da cui è fuori (isDropped: a >= quella). */
async function dropNow() {
  const S = D.sessione_aperta; if (!S || !S.circuiti) return;
  const sl = S.circuiti[S.pos.c].slot[S.pos.s], lab = sl.frammento ? 'bb. ' + frLabel(sl.frammento) : branoCorto(sl.brano), testo = `${lab} esce subito dal circuito, per tutte le andate che restano. Il tempo fatto finora resta registrato.`;
  const conta = unTocco(S) && chiudeSlot(S);   // 5.0: con un tocco per slot le Rep fatte non si sanno, quindi le chiede qui
  const n = conta ? await quanteRep(testo, S.pos.r > 1 ? 1 : 0) : (await ask({ title: 'Drop-out?', text: testo, ok: 'Drop-out' })) ? repOra(S) : null;
  if (n == null || D.sessione_aperta !== S) return;
  resumeIfPaused(S);
  S.cur.drop_out = true;
  finalizeSlot(S, S.modo === 'libero' ? null : n);
  S.dropout[S.pos.c + '|' + slotKey(sl)] = S.pos.a;
  toast(`Drop-out: ${lab}`);
  moveNext(S);
}
/* Conferma del drop-out con le Rep fatte: un tocco sul numero basta. Restituisce il numero oppure null. */
function quanteRep(testo, da) {
  return new Promise(res => {
    openSheet(`<h2>Drop-out: quante Rep hai fatto?</h2><p class="asktext">${esc(testo)}</p>
      <div class="yn">${[0, 1, 2, 3, 4].filter(k => k >= da).map(k => `<button data-rp="${k}">${k}</button>`).join('')}</div>
      <button class="btn" id="ask-no">Annulla</button>`, sh => {
      askResolve = res;
      const done = v => { askResolve = null; closeOverlays(); res(v); };
      $$('[data-rp]', sh).forEach(b => b.addEventListener('click', () => done(Number(b.dataset.rp))));
      $('#ask-no', sh).addEventListener('click', () => done(null));
    });
  });
}
function onFatto() {
  const S = D.sessione_aperta; if (!S) return;
  if (Date.now() - lastRender < (unTocco(S) ? 700 : 350)) return; // evita che un doppio tocco salti una Rep o uno slot
  resumeIfPaused(S);
  if (S.tipo === 'cucitura') return cucFatto(S);
  if (S.tipo === 'prova') { provaFinalize(S); S.pos.r = 1; S.timer.slot = 0; closeSession(); return; }
  if (S.modo === 'libero') { finalizeSlot(S, null); moveNext(S); return; }
  if (ctrlSlot(S)) return ctrlFatto(S);
  if (unTocco(S)) return chiudeSlot(S) ? chiudiTocco(S) : votoTocco(S);
  const r = S.pos.r, fid = S.circuiti[S.pos.c].slot[S.pos.s].frammento;
  if (r === 1) {
    if (chiedeTest(S, fid)) return rep1Sheet(S);
    S.pos.r = 2; save(); render(); return;
  }
  if (r === 4) { finalizeSlot(S, 4); moveNext(S); return; }
  const go = () => { S.pos.r = r + 1; save(); closeSheet(); render(); };
  if (usaMetronomo(varianteDi(S, fid, r))) return bpmSheet(S, r, go);
  S.pos.r = r + 1; save(); render();
}
/* Dopo la Rep 1 della prima andata: solo il voto del test (3.5: niente diagnosi né altre domande).
   4.2: uno dei cinque stati, alla cieca: il voto precedente compare solo dopo, nel messaggio di conferma. */
function rep1Sheet(S) {
  const fid = S.circuiti[S.pos.c].slot[S.pos.s].frammento;
  const prima = votoPrima(fid);
  let scelto = S.cur.voto != null ? statoVoto({ v: S.cur.voto, s: S.cur.stato }).id : null;
  openSheet(`<h2>Voto del test</h2>
    <p class="small muted" style="margin:-6px 0 4px">${prima ? 'Alla cieca: il voto precedente lo vedi dopo.' : 'Primo voto di questo frammento.'}</p>
    ${statiKeys(scelto)}
    <p class="small muted" style="margin:6px 0 0">Senza uno stato il test non conta e te lo richiede la prossima volta.</p>
    <button class="btn primary xl" id="r1ok">Avanti a Rep 2</button>`, sh => {
    bindStatiKeys(sh, id => { scelto = id; });
    $('#r1ok', sh).addEventListener('click', () => {
      segnaTest(S, scelto);
      S.pos.r = 2; save(); render();
    });
  });
}
/* 4.9.4: stato dato dopo la Rep 1 (se l'avevi lasciato vuoto). Vale come test del giorno; nel registro ha «tardi». */
function statoTardiSheet() {
  const S = D.sessione_aperta; if (!S || !S.circuiti) return;
  const fid = S.circuiti[S.pos.c].slot[S.pos.s].frammento; if (!senzaStato(S, fid)) return;
  openSheet(`<h2>Stato di oggi</h2><p class="small muted" style="margin:-6px 0 4px">Com'era la prima volta che l'hai suonato, a freddo.</p>${statiKeys(null)}<button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    bindStatiKeys(sh, id => { const st = STATO.get(id); if (!st) return;
      Object.assign(S.cur, { voto: st.valore, stato: st.id, cieco: true, tardi: true, test: { g: todayStr() } }); chiudiRinvio(fid, 'voto');
      save(); closeSheet(); render(); toast(st.nome + ' salvato'); });
  });
}
/* Dove porta «Slot precedente». 5.0: se l'ultima cosa fatta è un drop-out, torna su quel passaggio e lo rimette in circuito
   (prima lo scavalcava e riapriva quello ancora prima, che finiva registrato due volte). */
function indietro(S) {
  const p = retreat(S, S.pos), u = S.log[S.log.length - 1], ord = x => (x.c * 1e3 + x.a) * 1e3 + x.s;
  if (u && u.drop_out) {
    const c = S.circuiti.findIndex(x => x.n === u.circuito), i = c < 0 ? -1 : S.circuiti[c].slot.findIndex(x => x.etichetta === u.etichetta && (x.frammento || null) === (u.frammento || null));
    if (i >= 0 && isDropped(S, c, u.andata, S.circuiti[c].slot[i])) { const d = { c, a: u.andata, s: i, drop: true }; if (!p || ord(d) > ord(p)) return d; }
  }
  return p;
}
function backBtn(S) {
  const p = S.pos.r > 1 ? {} : indietro(S);
  return `<button class="btn" data-act="repback" ${p ? '' : 'disabled'}>${S.pos.r > 1 ? '‹ Indietro' : p && p.drop ? '‹ Annulla drop-out' : '‹ Slot precedente'}</button>`;
}
function repBack() {
  const S = D.sessione_aperta; if (!S) return;
  if (S.pos.r > 1) { if (unTocco(S)) S.pos.r = 1; else S.pos.r--; save(); render(); return; }
  const p = indietro(S); if (!p) return;
  fold(S.timer);
  const circ = S.circuiti[p.c], sl = circ.slot[p.s], cur = S.timer.slot;
  let k = S.log.length - 1; while (k >= 0 && !(S.log[k].circuito === circ.n && S.log[k].andata === p.a && S.log[k].etichetta === sl.etichetta && (S.log[k].frammento || null) === (sl.frammento || null))) k--;
  if (p.drop) { delete S.dropout[p.c + '|' + slotKey(sl)]; toast('Di nuovo nel circuito'); }
  if (k >= 0) {
    const last = S.log.splice(k, 1)[0], rc = last.rep_completate || 0;
    S.cur = Object.assign(newCur(), { voto: last.voto == null ? null : last.voto, stato: last.stato || null, arresto: !!last.arresto, note: last.note || '' });
    if (last.cieco) S.cur.cieco = true; if (last.tardi) S.cur.tardi = true;
    if (last.test) { S.cur.test = last.test; if (!last.cieco) S.cur.cieco = false; }
    if (last.bpm_rep2 != null) S.cur.bpm[2] = last.bpm_rep2; if (last.bpm_rep3 != null) S.cur.bpm[3] = last.bpm_rep3;
    S.timer.slot = (last.secondi || 0) + cur;
    S.pos = { c: p.c, a: p.a, s: p.s, r: 1 };
    if (S.modo !== 'libero') {
      if (sl.ctrl) S.pos.r = Math.min(CTRL_MAX, Math.max(1, last.rep_completate || 1));
      else if (unTocco(S)) { S.pos.r = last.test || rc ? 2 : 1; if (S.pos.r === 2 && !last.test && !primaVolta(S, sl.frammento)) S.pos.r = 1; if (rc) S.cur.rep = Math.min(4, rc); }
      else S.pos.r = rc >= 4 ? 4 : Math.max(1, rc + 1);
    }
  } else { S.timer.slot = cur; S.cur = newCur(); S.pos = { c: p.c, a: p.a, s: p.s, r: 1 }; }   // slot non registrato (saltato subito): riparte dalla Rep 1
  save(); render();
}
function runMenu() {
  const S = D.sessione_aperta; if (!S) return;
  openSheet(`<h2>Sessione</h2>
    <p class="small muted" style="margin-top:-6px">${esc(sesDescr(S))}</p>
    <button class="btn" data-act="pause">${S.timer.since ? 'Metti in pausa il cronometro' : 'Riprendi il cronometro'}</button>
    ${S.tipo === 'circuito' ? `<button class="btn dropb" data-act="addandata">Aggiungi un'andata<small>circuito ${S.circuiti[S.pos.c].n}: ora ${S.circuiti[S.pos.c].andate_previste} andate</small></button>` : ''}
    ${S.tipo === 'circuito' && S.modo !== 'libero' ? '<button class="btn" data-act="circedit">Modifica il circuito: aggiungi o togli frammenti</button>' : ''}
    ${S.tipo !== 'libera' && S.modo !== 'libero' ? '<button class="btn" data-act="go" data-h="#rules">Sigle e regole</button>' : ''}
    <button class="btn" data-act="go" data-h="#leggio">Gira pagine (la sessione resta aperta)</button>
    <button class="btn" data-act="go" data-h="#home">Vai alla home (la sessione resta aperta)</button>
    <button class="btn primary" data-act="endsession">Termina e salva la sessione</button>
    <button class="btn" data-act="closesheet">Chiudi</button>
    <button class="btn danger" data-act="discard" style="margin-top:34px">Scarta la sessione (non salvarla)</button>`);
}

/* ---- circuito modificabile durante la sessione (3.5) ----
   Si possono aggiungere frammenti non previsti al circuito in corso (entrano in fondo, già nell'andata in corso)
   e toglierne altri, tranne lo slot in cui sei. Le voci già registrate restano. */
let circAddBrano = null;
function circEditSheet() {
  const S = D.sessione_aperta; if (!S || S.tipo !== 'circuito' || S.modo === 'libero') return;
  const c = S.pos.c, circ = S.circuiti[c];
  openSheet(`<h2>Circuito ${circ.n} · andata ${S.pos.a} di ${circ.andate_previste}</h2>
    <p class="small muted" style="margin-top:-6px">Togli i frammenti che non servono o aggiungine altri: entrano in fondo al circuito, già da questa andata.</p>
    ${circ.slot.map((sl, i) => { const f = fr(sl.frammento), cur = i === S.pos.s, drop = isDropped(S, c, S.pos.a, sl);
      return `<div class="slot"><span class="lab">${esc(sl.etichetta)}</span><span class="nm"><b class="bat">${esc(f ? f.battute : sl.frammento)}</b><span class="t">${drop ? 'drop-out · ' : ''}${esc(f ? branoCorto(f.brano) + (f.titolo ? ' · ' + f.titolo : '') : '')}</span></span>${cur ? '<span class="small muted">in corso</span>' : `<button class="ib" data-togli="${i}" aria-label="Togli ${esc(sl.etichetta)}">✕</button>`}</div>`; }).join('')}
    <button class="btn primary" id="ceadd" style="margin-top:12px">+ Aggiungi un frammento</button>
    <button class="btn" data-act="closesheet">Fatto</button>`, sh => {
    $$('[data-togli]', sh).forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.togli), sl = circ.slot[i]; if (i === S.pos.s || !sl) return;
      circ.slot.splice(i, 1); if (i < S.pos.s) S.pos.s--;
      save(); toast(`Tolto ${sl.etichetta} · bb. ${frLabel(sl.frammento)}`); render(); circEditSheet();
    }));
    $('#ceadd', sh).addEventListener('click', () => circAddSheet());
  });
}
function circAddSheet() {
  const S = D.sessione_aperta; if (!S) return;
  const c = S.pos.c, circ = S.circuiti[c], dentro = new Set(circ.slot.filter(sl => !isDropped(S, c, S.pos.a, sl)).map(sl => sl.frammento));
  const vis = C.braniVis.filter(b => C.frammenti.some(f => f.brano === b.id && !eNuovo(f.id))); if (!vis.length) return;
  if (!circAddBrano || !vis.some(b => b.id === circAddBrano)) { const f0 = fr(circ.slot[S.pos.s].frammento); circAddBrano = f0 && vis.some(b => b.id === f0.brano) ? f0.brano : vis[0].id; }
  const list = tuttiDi(circAddBrano).filter(f => !dentro.has(f.id) && !eNuovo(f.id)), M = mappaVoti();
  openSheet(`<h2>Aggiungi un frammento</h2>
    <div class="field"><label for="cab">Brano</label><select class="sel" id="cab" style="width:100%">${vis.map(b => `<option value="${esc(b.id)}" ${b.id === circAddBrano ? 'selected' : ''}>${esc(b.nome)}</option>`).join('')}</select></div>
    ${list.map(f => `<button class="btn two" data-add="${esc(f.id)}"><b><span class="bat">${esc(f.battute)}</span> ${esc(f.titolo)}</b><span>${esc(votoTesto(f.id, M) || 'nessun voto finora')}</span></button>`).join('') || '<p class="muted">Tutti i frammenti di questo brano sono già nel circuito.</p>'}
    <button class="btn" id="cano">Torna al circuito</button>`, sh => {
    $('#cab', sh).addEventListener('change', e => { circAddBrano = e.target.value; circAddSheet(); });
    $$('[data-add]', sh).forEach(b => b.addEventListener('click', async () => {
      const fid = b.dataset.add, poi = S.circuiti.findIndex((x, k) => k > c && x.slot.some(sl => sl.frammento === fid));
      if (poi >= 0) {   // 5.0: è già previsto più avanti: meglio saperlo prima di suonarlo due volte
        const r = await ask({ title: `È già nel circuito ${S.circuiti[poi].n}`, text: `bb. ${frLabel(fid)} è previsto più avanti in questa sessione.`, ok: 'Spostalo qui', alt: 'Aggiungilo anche qui' });
        if (D.sessione_aperta !== S || S.pos.c !== c) return;
        if (!r) { circAddSheet(); return; }
        if (r === true) S.circuiti.forEach((x, k) => { if (k > c) x.slot = x.slot.filter(sl => sl.frammento !== fid); });
      }
      const sl = aggiungiSlot(S, c, fid);
      save(); toast(`Aggiunto ${sl.etichetta} · bb. ${frLabel(fid)}`); render(); circEditSheet();
    }));
    $('#cano', sh).addEventListener('click', () => circEditSheet());
  });
}
/* Mette un passaggio in fondo al circuito in corso. 5.0: se era in drop-out riusa il suo slot (prima ne creava un secondo e il
   passaggio tornava due volte per andata). */
function aggiungiSlot(S, c, fid) {
  const slot = S.circuiti[c].slot, i = slot.findIndex(x => x.frammento === fid);
  if (i >= 0) {
    const sl = slot[i]; delete S.dropout[c + '|' + slotKey(sl)];
    if (c === S.pos.c && i < S.pos.s) { slot.splice(i, 1); slot.push(sl); S.pos.s--; }   // in questa andata il suo turno era già passato
    return sl;
  }
  const usate = new Set(slot.map(x => x.etichetta)); let k = slot.length; while (usate.has(slotLab(k, c))) k++;
  const sl = { etichetta: slotLab(k, c), frammento: fid };
  slot.push(sl); return sl;
}
