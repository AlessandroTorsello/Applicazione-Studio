
/* ================= SPARTITO NEL CIRCUITO (5.4) =================
   Chiesto da Alessandro il 25/12/2026: durante lo slot, il tasto «Spartito» apre a schermo intero la pagina del frammento da suonare,
   con lo stesso visualizzatore del gira pagine (64-girapagine.js). In alto resta una striscia con lo slot, il tempo e «Fatto»: si
   chiude lo slot e si passa al frammento dopo senza uscire. La schermata #spartito mostra sempre lo slot in corso, quindi tutto quello
   che fa avanzare la sessione (voto, bpm, salta, drop-out) funziona come in #run e qui basta ridisegnare.
   Il motore sa quale frammento stai studiando (passaggio): lo cerca solo lì e si accorge da solo quando lo ricominci.
   Dove sta ogni battuta: LEGGIO[brano].bat, da tools/girapagine/battute.py (data/leggio_battute.json). SPEC § 29. */

/* «24-31», «57», «1, 3, 5», «1-4, 9» → elenco delle battute, in ordine; [] se non sono numeri. */
function battuteElenco(t) {
  const s = new Set();
  for (const m of String(t || '').matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)) { const a = Number(m[1]), b = m[2] ? Number(m[2]) : a; if (b - a > 5000) continue; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) s.add(i); }
  return [...s].sort((a, b) => a - b);
}
/* Lo slot in corso, per lo spartito: null se non c'è un circuito aperto. */
function slotOra(S) {
  if (!S || S.tipo !== 'circuito') return null;
  const { c, a, s, r } = S.pos, circ = S.circuiti[c], sl = circ && circ.slot[s]; if (!sl) return null;
  const f = fr(sl.frammento), brano = f ? f.brano : sl.brano || null, libero = S.modo === 'libero';
  return { chiave: [S.id, c, a, s, slotKey(sl)].join('|'), brano, id: sl.frammento || '', battute: String((f ? f.battute : sl.battute || sl.frammento) || ''), titolo: f ? f.titolo || '' : '',
    contesto: !libero && !ctrlSlot(S) && !!f && r === 1 && !primaVolta(S, sl.frammento) };
}
const spBtn = S => { const P = slotOra(S); return P && LEGGIO[P.brano] ? '<button class="ib spb" data-act="spartito">Spartito</button>' : ''; };
/* Dove stanno le battute: { b: [battute], q: [semiminima iniziale, finale] o null, voci, sis, p, ult }. null = brano senza mappa o battute non trovate. */
function lgFrammento(P) {
  const M = LEGGIO[P.brano] && LEGGIO[P.brano].bat; if (!M || !M.s) return null;
  // Nabucco: due numerazioni, Sinfonia e Concertato. La sezione è nell'id o nel titolo; se non si sa (circuito libero, titolo tuo) e la battuta c'è in tutte e due, niente segni: meglio che sbagliati
  const sez = !M.c ? 'b' : /concertato/.test(P.id) || /^Concertato\b/i.test(P.titolo) ? 'c' : /sinfonia/.test(P.id) || /^Sinfonia\b/i.test(P.titolo) || Math.max(...battuteElenco(P.battute)) > M.c.length ? 'b' : null; if (!sez) return null;
  const V = M[sez], b = battuteElenco(P.battute).filter(n => V && V[n - 1]); if (!b.length) return null;
  const pag = n => M.s[V[n - 1][0]][0], ult = V[b[b.length - 1] - 1], dopo = V[b[b.length - 1]];
  // battute lontane tra loro («3, 40»): non è un tratto da suonare di fila, il motore cerca nella pagina aperta come nel gira pagine
  const vicine = b.every((n, i) => !i || n - b[i - 1] <= 8);
  return { b, V, s: M.s, p: pag(b[0]), ult: M.s[ult[4] != null ? ult[4] : ult[0]][0], q: vicine ? [V[b[0] - 1][3], dopo ? dopo[3] : Infinity] : null };
}
/* Il frammento in fotogrammi del riferimento, se la pagina aperta è una delle sue (se no stai cercando un altro punto). */
function lgZona(A) {
  const F = LG.fr; if (!F || !F.q || !A.fDi) return null;
  if (LG.p + (lgDue() ? 1 : 0) < F.p || LG.p > F.ult) return null;
  const da = A.fDi(F.q[0]), a = F.q[1] === Infinity ? A.nRif : A.fDi(F.q[1]);
  return [da, Math.max(da + 1, a)];
}
/* Cerca nel frammento se lo si conosce, se no nella pagina aperta (gira pagine di sempre). */
function lgCercaQui(A) {
  const z = lgZona(A); if (!z) return lgCerca(A);
  A.ins.passaggio(z[0], z[1]); A.vis = null; LG.modo = 'cerca'; lgCursore(); lgStato();
}
/* Numero di battuta del catalogo nel punto in cui sei. */
function lgNumero(A) {
  const F = LG.fr; if (!F || !A.fDi) return null;
  if (F.mfA !== A) { F.mfA = A; F.mf = F.V.map(v => v ? A.fDi(v[3]) : -1); }
  const pos = A.ins.pos; let n = null; for (let i = 0; i < F.mf.length; i++) if (F.mf[i] >= 0) { if (F.mf[i] > pos) break; n = i + 1; }
  return n;
}
/* Slot nuovo: apre la sua pagina e, se l'ascolto è acceso, dice al motore il frammento. */
function lgSlot(P) {
  const nuovo = !LG.slot || LG.slot.chiave !== P.chiave; LG.slot = P; if (!nuovo) return;
  LG.fr = lgFrammento(P); LG.sopra = false; LG.taglio = null;
  const F = LG.fr; LG.p = F ? F.p : LG.p;
  lgCavallo(); if (LG.A && LG.A.ins) lgCercaQui(LG.A);
}
/* Frammento a cavallo di due pagine: come nella pagina che scorre, sopra il suo primo rigo c'è già l'inizio della pagina seguente */
function lgCavallo() {
  const F = LG.fr, P = LG.slot;
  if (F && F.ult > F.p && !lgDue() && lgPref().meta) {
    const V = F.V[Math.max(1, F.b[0] - (P.contesto ? 2 : 0)) - 1], k = V && F.s[V[0]][0] === F.p ? V[0] : F.V[F.b[0] - 1][0], su = k > 0 && F.s[k - 1][0] === F.p ? F.s[k - 1][2] : null, t = su != null ? (su + F.s[k][1]) / 2 : 0;
    if (t > 0.12) { LG.sopra = true; LG.taglio = t; return true; }
  }
  return false;
}
/* Le battute del frammento, segnate sulla pagina; nella Rep di contesto anche le due prima e le due dopo, più chiare. */
function lgSegni() {
  const el = $('#lg-pag'); if (!el || !LG) return;
  $$('.lgseg', el).forEach(x => x.remove()); const F = LG.fr; if (!F || !LG.slot) return;
  const voci = F.b.map(n => [n, 0]), n0 = F.b[0], n1 = F.b[F.b.length - 1];
  if (LG.slot.contesto) voci.unshift(...[n0 - 2, n0 - 1].filter(n => n > 0).map(n => [n, 1])), voci.push(...[n1 + 1, n1 + 2].map(n => [n, 1]));
  const T = []; let u = null;   // tratti: battute di fila sullo stesso rigo
  for (const [n, c] of voci) {
    const v = F.V[n - 1]; if (!v) continue;
    for (let k = v[0], z = v[4] != null ? v[4] : v[0]; k <= z; k++) {
      const x0 = k === v[0] ? v[1] : 0.06, x1 = k === z && z === v[0] ? v[2] : 0.94;
      if (u && u.k === k && u.c === c && u.n === n - 1) { u.x1 = x1; u.n = n; } else T.push(u = { k, c, n, x0, x1 });
    }
  }
  for (const t of T) {
    const [p, y0, y1] = F.s[t.k], R = lgRett(p, y0, y1); if (!R) continue;
    const d = document.createElement('div'); d.className = 'lgseg' + (t.c ? ' ctx' : '');
    d.style.cssText = `left:${R.X(t.x0)}px;top:${R.Y(y0)}px;width:${Math.max(0, R.X(t.x1) - R.X(t.x0))}px;height:${R.Y(y1) - R.Y(y0)}px`; el.appendChild(d);
  }
}

/* ---------- striscia dello slot ---------- */
/* Testo del tasto che chiude la Rep o lo slot: come in #run. */
function fattoTesto(S) {
  const r = S.pos.r;
  if (S.modo === 'libero') return ['Fatto', nextInfo(S)];
  if (ctrlSlot(S)) return r >= CTRL_MIN ? ['Slot finito', nextInfo(S)] : ['Fatto', `poi: ripetizione ${r + 1}`];
  if (unTocco(S)) return chiudeSlot(S) ? [`Fatto, ${repFatte(S)} su 4`, nextInfo(S)] : ['Fatto', 'poi: il voto'];
  return [`Fatto Rep ${r}`, r === 1 && chiedeTest(S, fidOra(S)) ? 'poi: il voto' : r < 4 ? `poi: Rep ${r + 1}` : nextInfo(S)];
}
/* «Scriabin» non basta quando i brani di Scriabin sono tre */
function lgNomeCorto(b) { const n = branoCorto(b); return C.brani.filter(x => branoCorto(x.id) === n).length > 1 ? branoNome(b) : n; }
function lgStriscia(P) {
  const S = D.sessione_aperta, T = S.timer, corre = !!T.since, circ = S.circuiti[S.pos.c], sl = circ.slot[S.pos.s], [t, poi] = fattoTesto(S);
  return `<div class="lgslot ${corre ? '' : 'paused'}">
    <button class="lgb" data-act="back" data-h="#run" aria-label="Torna alla sessione">‹</button>
    <div class="lsinfo grow"><b class="bat">${esc(P.battute ? 'bb. ' + P.battute : branoCorto(P.brano))}</b><span>${esc(sl.etichetta)} · andata ${S.pos.a}/${circ.andate_previste}${P.contesto ? ' · in contesto' : ''}${P.brano ? ' · ' + esc(lgNomeCorto(P.brano)) : ''}</span></div>
    ${regBtn(S).replace('class="ib regb', 'class="lgb regb')}
    <button class="lgb lstempo" data-act="pause" aria-label="${corre ? 'Metti in pausa' : 'Riprendi'} il cronometro"><b id="t-slot">${fmtClock(T.slot + tRun(T))}</b><span>${corre ? `<span id="t-sess">${fmtClock(T.sess + tRun(T))}</span>` : '<span id="t-sess" hidden></span>in pausa'}</span></button>
    <button class="lgb big lsfatto" data-act="fatto">${esc(t)}<small>${esc(poi)}</small></button>
  </div>`;
}
/* Il resto dei comandi dello slot, nelle opzioni (⋯). */
function lgOpzSlot() {
  const S = D.sessione_aperta; if (!S) return '';
  return `<h2>Slot</h2>${backBtn(S)}<button class="btn" data-act="skipslot">Salta slot ›</button><button class="btn dropb" data-act="dropnow">Drop-out: esce subito dal circuito</button>
    <button class="btn" data-act="back" data-h="#run" style="margin-bottom:22px">Torna alla sessione</button>`;
}
SCREENS.spartito = () => {
  const S = D.sessione_aperta, P = slotOra(S); if (!P) { replaceTo('#run'); return; }
  if (LEGGIO[P.brano]) lgApri(lgCat(P.brano), P).catch(e => { console.error(e); toast('Lo spartito non si apre: torna alla sessione'); });
  else {   // il frammento dopo è di un brano senza pagine: la sessione va avanti lo stesso
    lgGiro++; if (LG) lgChiudi();
    app.innerHTML = `<div class="lg conslot senza" id="lg">${lgStriscia(P)}<button class="lgb" id="lg-opz" aria-label="Opzioni">⋯</button><div class="lgpag"><div class="empty"><b>Questo brano non ha le pagine nell'app</b><span>${esc(P.titolo || (P.brano ? branoNome(P.brano) : ''))}</span></div></div></div>`;
    $('#lg-opz').addEventListener('click', () => openSheet(lgOpzSlot()));
  }
  runTicker(S);
};
