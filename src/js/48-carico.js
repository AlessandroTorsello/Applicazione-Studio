/* ================= CARICO (app 4.8.0) =================
   1) Bilanciamento: se un giorno ha troppi passaggi in scadenza, i più consolidati si spostano ai giorni dopo con meno
      carico. Mai prima della scadenza; al massimo di un quarto della pausa del loro stato (Pronto 5 giorni, Quasi 3,
      Pulito lento 1, Sufficiente e Non regge mai), arretrati a parte (4.9.4). I passaggi con ciclo intensivo o rinvio non si toccano.
   2) Previsione: quanti passaggi tornano nei prossimi giorni (solo la prossima scadenza di ciascuno).
   3) Retention desiderata: scala le pause degli stati (Non regge resta 1 giorno); retention più bassa = pause più lunghe. */
const CARICO = { tolleranza: 0.25, tetto_min: 6, margine: 1.25, arretrati: 14 };
const RET_RIF = 0.90, RET_MIN = 0.70, RET_MAX = 0.97;
const retDesiderata = () => { const r = Number(D.impostazioni.retention); return r >= RET_MIN - 1e-9 && r <= RET_MAX + 1e-9 ? r : RET_RIF; };
const validaRet = r => { r = Number(r); return r >= RET_MIN - 1e-9 && r <= RET_MAX + 1e-9 ? r : null; };
/* 4.9: retention per brano (D.impostazioni.retention_brani { brano: 0,85 }); se manca vale quella globale. */
const retBrano = bid => validaRet((D.impostazioni.retention_brani || {})[bid]);
const retDi = fid => { const f = fid && fr(fid); return (f && retBrano(f.brano)) || null; };   // null = quella globale
const fattoreRet = r => Math.log(r == null ? retDesiderata() : r) / Math.log(RET_RIF);
/* Pausa di uno stato con la retention scelta; Non regge (lo stato più indietro) non cambia. */
function pausaStato(s, r) { return s.liv === 0 ? s.pausa : Math.max(1, Math.round(s.pausa * fattoreRet(r))); }
const bilanciaAttivo = () => D.impostazioni.bilancia !== false;
/* 4.10: capacità del giorno (D.impostazioni.capacita { 'AAAA-MM-GG': 0-1 }): 0,5 = solo metà del carico previsto, 0 = giorno di pausa.
   I passaggi in eccesso passano ai giorni dopo con più spazio, anche oltre la tolleranza del bilanciamento e anche con il bilanciamento spento. */
const capGiorno = d => { const c = (D.impostazioni.capacita || {})[d]; return c != null && c >= 0 && c < 1 ? Number(c) : 1; };
const haCap = () => Object.keys(D.impostazioni.capacita || {}).some(d => d >= todayStr() && capGiorno(d) < 1);
/* Il piano serve anche dopo l'ultimo giorno ridotto, finché restano date promesse (con il bilanciamento spento). */
const pianoAttivo = () => bilanciaAttivo() || haCap() || Object.keys((D.bilancio && D.bilancio.voci) || {}).length > 0;

/* 4.9.4: gli spostamenti durano. D.bilancio = { giorno, voci, limiti }: «voci» tiene la data promessa di ogni passaggio
   spostato { fid: { d: data dell'ultimo voto, dn: scadenza naturale, fino } } finché non arriva un voto, un rinvio o la data
   stessa; «limiti» tiene quanti passaggi restano in un giorno ridotto { 'AAAA-MM-GG': n }, deciso quando lo riduci (così la
   percentuale non si riapplica ogni mattina a quel che è rimasto). Chi è in ritardo oltre il massimo di oggi si
   distribuisce sui giorni dopo (fino a CARICO.arretrati giorni), prima i più consolidati, anche oltre un quarto della pausa. */
function calcolaPiano(t, B, apertura) {
  const frozen = B.voci || {}, limiti = {};
  const M = mappaVoti(), G = giorniStudio(), voci = [], idx = d => Math.max(0, giorniTra(t, d));
  let flusso = 0;
  C.frammenti.forEach(f => {
    if (C.hidden.has(f.brano) || eNuovo(f.id)) return;
    const x = scadenzaGrezza(f.id, M, G); if (!x) return;
    const pa = x.i ? pausaStato(x.i.s, retDi(f.id)) : 0, dn = dayAdd(t, -x.rit), ud = x.i ? x.i.u.d : null;
    flusso += x.z ? x.z.c.n / (x.z.c.n + x.z.c.m) : pa ? 1 / pa : 0;
    const v = { fid: f.id, brano: f.brano, dn, ud, liv: x.i ? x.i.liv : -1, pausa: pa, fisso: !!x.z || !!x.rinvio, spostato: false, data: dn };
    v.ciclo = !!x.z; v.anti = v.fisso ? 0 : Math.floor(pa * CARICO.tolleranza);   // giorni di anticipo ammessi (un quarto della pausa, come la tolleranza)
    v.tol = bilanciaAttivo() && !v.fisso ? Math.floor(pa * CARICO.tolleranza) : 0;
    const z = frozen[f.id];
    if (z && !v.ciclo && z.d === ud && (z.dn == null || z.dn === dn) && z.fino >= t) { v.fisso = true; v.data = z.fino; v.spostato = z.fino !== dn; v.prom = !x.rinvio; }   // data già promessa
    v.lim = idx(dayAdd(dn, v.tol)); v.a = idx(v.data);
    v.tardi = !v.fisso && dn < t && v.tol > 0;   // arretrato (Sufficiente e Non regge restano a oggi)
    voci.push(v);
  });
  const capD = Object.keys(D.impostazioni.capacita || {}).filter(d => d >= t && capGiorno(d) < 1).map(d => idx(d)), extra = capD.length ? 14 : 0;
  const N = Math.max(2, voci.some(v => v.tardi) ? CARICO.arretrati + 1 : 0, ...voci.map(v => Math.max(v.a, v.lim) + 1), ...capD.map(k => k + 1)) + extra, giorni = Array.from({ length: N }, () => []);
  voci.forEach(v => giorni[v.a].push(v));
  const auto = Math.max(CARICO.tetto_min, Math.ceil(flusso * CARICO.margine)), manuale = Number(D.impostazioni.carico_max);
  const tetto = manuale >= 1 ? Math.round(manuale) : auto;
  const fc = k => capGiorno(dayAdd(t, k)), prev = giorni.map((_, i) => voci.filter(v => idx(v.dn) === i).length), tk = k => { const f = fc(k); return f >= 1 ? tetto : limiti[dayAdd(t, k)]; };
  capD.forEach(k => { const d = dayAdd(t, k), n = (B.limiti || {})[d]; limiti[d] = n >= 0 ? n : Math.floor(prev[k] * fc(k) + 1e-9); });   // giorno ridotto: percentuale di quanto è previsto quel giorno
  const primo = apertura ? 0 : 1;   // a giornata aperta l'elenco di oggi non riceve altri passaggi
  const sposta = (v, j) => { const k = v.a; giorni[k].splice(giorni[k].indexOf(v), 1); giorni[j].push(v); v.a = j; v.spostato = true; v.data = dayAdd(t, j); };
  if (capD.length) {   // giorni ridotti: l'eccesso passa ai giorni dopo con più spazio (prima i più consolidati)
    for (let k = 0; k < N; k++) {
      while (fc(k) < 1 && giorni[k].length > tk(k)) {
        const cand = giorni[k].filter(x => !x.ciclo).sort((a, b) => b.liv - a.liv || b.pausa - a.pausa || (a.fid < b.fid ? -1 : 1)); if (!cand.length) break;
        const libero = j => fc(j) >= 1 || giorni[j].length < tk(j);
        let v = null, best = -1;   // passaggio e giorno di arrivo: il meno carico, anche prima (solo entro l'anticipo ammesso) oppure fino a 7 giorni dopo
        for (const x of cand) {
          let bj = -1;
          for (let j = Math.max(primo, k - x.anti); j < Math.min(N, k + 8); j++) { if (j === k || !libero(j)) continue; if (bj < 0 || giorni[j].length < giorni[bj].length || (giorni[j].length === giorni[bj].length && Math.abs(j - k) < Math.abs(bj - k))) bj = j; }
          if (bj >= 0 && (best < 0 || giorni[bj].length < giorni[best].length)) { v = x; best = bj; }
        }
        if (best < 0) for (const x of cand) { for (let j = k + 8; j < N; j++) if (libero(j)) { v = x; best = j; break; } if (best >= 0) break; }
        if (best < 0) break;
        sposta(v, best);
      }
    }
  }
  if (bilanciaAttivo()) {
    /* arretrati: oltre il massimo di oggi (all'apertura del giorno, se non basta, anche quelli promessi per oggi), ognuno al giorno meno carico della settimana; se è piena, della seconda */
    if (fc(0) >= 1) while (giorni[0].length > tetto) {
      const v = giorni[0].filter(x => x.tardi || (apertura && x.prom && x.pausa * CARICO.tolleranza >= 1)).sort((a, b) => !!a.prom - !!b.prom || b.liv - a.liv || b.pausa - a.pausa || (a.dn < b.dn ? 1 : a.dn > b.dn ? -1 : a.fid < b.fid ? -1 : 1))[0]; if (!v) break;
      const cerca = (da, a) => { let best = -1; for (let j = da; j <= a && j < N; j++) if (giorni[j].length < tk(j) && (best < 0 || giorni[j].length < giorni[best].length)) best = j; return best; };
      let j = cerca(1, 7); if (j < 0) j = cerca(8, CARICO.arretrati); if (j < 0) break;
      sposta(v, j); v.lim = j;
    }
    for (let k = 0; k < N; k++) {
      while (giorni[k].length > tk(k) && fc(k) >= 1) {
        const cand = giorni[k].filter(v => !v.fisso && v.lim > k).sort((a, b) => b.liv - a.liv || b.pausa - a.pausa || b.lim - a.lim || (a.fid < b.fid ? -1 : 1));
        let mossa = null;
        for (const v of cand) {
          let best = -1; for (let j = k + 1; j <= v.lim && j < N; j++) if ((fc(j) >= 1 || giorni[j].length < tk(j)) && (best < 0 || giorni[j].length < giorni[best].length)) best = j;
          if (best >= 0 && giorni[best].length + 1 < giorni[k].length) { mossa = [v, best]; break; }
        }
        if (!mossa) break;
        giorni[k].splice(giorni[k].indexOf(mossa[0]), 1); giorni[mossa[1]].push(mossa[0]);
        mossa[0].a = mossa[1]; mossa[0].spostato = true; mossa[0].data = dayAdd(t, mossa[1]);
      }
    }
  }
  const mappa = new Map(voci.map(v => [v.fid, v]));
  return { t, voci: mappa, giorni, tetto, auto, nSpostati: voci.filter(v => v.spostato).length, flusso, limiti };
}
/* Il piano di oggi. A ogni ricalcolo si salvano le date promesse: quello che vedi la sera vale anche la mattina dopo. */
function pianoCarico() {
  const t = todayStr();
  if (PIANO && PIANO.t === t) return PIANO;
  const B = D.bilancio && typeof D.bilancio === 'object' ? D.bilancio : { giorno: null, voci: {} };
  const p = calcolaPiano(t, B, B.giorno !== t);
  const voci = {}; p.voci.forEach((v, fid) => { if (v.spostato && !v.ciclo && v.data >= t) voci[fid] = { d: v.ud, dn: v.dn, fino: v.data }; });
  const nuovo = { giorno: t, voci, limiti: p.limiti };
  if (pianoAttivo() && JSON.stringify(nuovo) !== JSON.stringify(B)) { D.bilancio = nuovo; save(); }
  PIANO = p; return p;
}
const azzeraBilancio = () => { D.bilancio = { giorno: null, voci: {} }; save(); };
/* Scadenza con il bilanciamento del carico (bil = {da, a} se il passaggio è stato spostato). */
function scadenza(fid, M, G) {
  const x = scadenzaGrezza(fid, M, G); if (!x || !pianoAttivo()) return x;
  const v = pianoCarico().voci.get(fid); if (!v || !v.spostato) return x;
  return Object.assign({}, x, { rit: giorniTra(v.data, todayStr()), bil: { da: v.dn, a: v.data } });
}
/* Passaggi al giorno a regime con una retention (somma di 1/pausa di quelli votati, senza ciclo). */
function flussoStimato(r, bid) {   // r sostituisce la retention globale (quelle dei brani restano); con bid: solo quel brano, con r
  const M = mappaVoti(); let s = 0;
  C.frammenti.forEach(f => { if (C.hidden.has(f.brano) || eNuovo(f.id) || D.cicli[f.id] || (bid && f.brano !== bid)) return; const x = M.get(f.id); if (x) s += 1 / pausaStato(statoVoto(x.ultimo), bid ? r : (retDi(f.id) || r)); });
  return s;
}
/* Quanti ritest non sono peggiorati rispetto al voto precedente (indicativo: non è la retention vera e propria). */
function ritestOsservati() {
  let tot = 0, ok = 0;
  mappaVoti().forEach(x => { for (let k = 1; k < x.storia.length; k++) { tot++; if (statoVoto(x.storia[k]).liv >= statoVoto(x.storia[k - 1]).liv) ok++; } });
  return { tot, ok };
}

/* ---------------- schermata Carico ---------------- */
let caricoN = 14, caricoSel = null;
const fmtGiornoCorto = d => dparse(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
function righeCarico(P, n) {
  return Array.from({ length: n }, (_, k) => ({ k, d: dayAdd(P.t, k), voci: P.giorni[k] || [] }));
}
SCREENS.carico = () => {
  const P = pianoCarico(), n = caricoN, righe = righeCarico(P, n), tot = righe.map(r => r.voci.length);
  const max = Math.max(1, P.tetto, ...tot), somma = tot.reduce((a, b) => a + b, 0), picco = righe.reduce((a, r) => r.voci.length > a.voci.length ? r : a, righe[0]);
  const arretrati = (P.giorni[0] || []).filter(v => v.dn < P.t).length;
  const col = r => {
    const per = new Map(); r.voci.forEach(v => per.set(v.liv, (per.get(v.liv) || 0) + 1));
    const segs = [...per.entries()].sort((a, b) => a[0] - b[0]).map(([liv, c]) => `<i style="height:${(c / max * 100).toFixed(1)}%;background:${liv < 0 ? 'var(--muted)' : `hsl(${tintaLiv(liv)} 62% 48%)`}"></i>`).join('');
    const lab = n <= 14 ? dparse(r.d).toLocaleDateString('it-IT', { weekday: 'short' }).slice(0, 2) + '<br>' + dparse(r.d).getDate() : (r.k % 5 === 0 ? dparse(r.d).getDate() : '');
    return `<button class="ccol${r.k === 0 ? ' today' : ''}${caricoSel === r.d ? ' sel' : ''}" data-act="cgiorno" data-d="${r.d}" aria-label="${esc(fmtGiornoCorto(r.d))}: ${r.voci.length} passaggi"><span class="cn">${n <= 14 && r.voci.length ? r.voci.length : ''}${n <= 14 && capGiorno(r.d) < 1 ? '<sup>' + Math.round(capGiorno(r.d) * 100) + '%</sup>' : ''}</span><span class="cbar">${segs}</span><span class="cd">${lab}</span></button>`;
  };
  const sel = caricoSel && righe.find(r => r.d === caricoSel);
  const dettaglio = sel ? `<section class="card"><div class="cardh"><span class="label">${esc(fmtGiornoCorto(sel.d))}${sel.k === 0 ? ' · oggi' : ''} · ${sel.voci.length}</span><button class="link" data-act="cgiorno" data-d="${sel.d}">Chiudi</button></div>
    <div class="optrow"><span>Carico del giorno<br><span class="small muted">${capGiorno(sel.d) < 1 ? Math.round(capGiorno(sel.d) * 100) + '% del previsto' + (capGiorno(sel.d) === 0 ? ' (giorno di pausa)' : '') : '100% (normale)'}</span></span><button class="btn inline" style="margin:0" data-act="ccap" data-d="${sel.d}">Ridimensiona</button></div>
    ${sel.voci.length ? [...sel.voci].sort((a, b) => a.brano.localeCompare(b.brano) || primaBattuta(fr(a.fid)) - primaBattuta(fr(b.fid))).map(v => { const f = fr(v.fid); if (!f) return ''; const s = v.liv >= 0 ? STATI[v.liv] : null;
      return `<div class="frow"${v.liv >= 0 ? ` data-vc style="${vcVars(tintaLiv(v.liv))}"` : ''}><button class="fbody" data-act="go" data-h="#frag/${esc(encodeURIComponent(f.id))}"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo || '')}<span class="fmeta">${[esc(branoBreve(f.brano)), s ? esc(s.nome) : 'ciclo intensivo', v.spostato && v.dn !== v.data ? 'spostato da ' + esc(fmtDayMonth(v.dn)) : v.fisso && !v.spostato ? (D.cicli[f.id] ? 'intensivo' : 'rinviato') : ''].filter(Boolean).join(' · ')}</span></button></div>`; }).join('')
      : '<p class="muted small" style="margin:0">Nessun passaggio in scadenza.</p>'}</section>` : '';
  const ritest = ritestOsservati(), R = retDesiderata();
  app.innerHTML = topbar('Storico', 'Carico: passaggi in scadenza') + `<main class="wrap tabbed">${histSeg('carico')}
    <section class="card"><div class="cardh"><span class="label">Previsione</span>
      <div class="seg small">${[7, 14, 30, 60].map(v => `<button data-act="cgiorni" data-v="${v}" class="${n === v ? 'on' : ''}" aria-pressed="${n === v}">${v} g</button>`).join('')}</div></div>
      <div class="cchart" style="--capf:${(P.tetto / max).toFixed(3)}">${bilanciaAttivo() ? '<span class="ccap" aria-hidden="true"></span>' : ''}${righe.map(col).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">Oggi ${tot[0]}${arretrati ? ` (${arretrati} in ritardo)` : ''} · domani ${tot[1] || 0} · prossimi ${n} giorni: ${somma}, in media ${fmtN(somma / n)} al giorno · picco ${picco.voci.length} il ${esc(fmtDayMonth(picco.d))}.</p>
      <p class="small muted" style="margin:6px 0 0">Conta la prossima scadenza di ciascun passaggio votato: i ritest successivi dipendono dagli stati che darai. Tocca una barra per vedere i passaggi.</p></section>
    ${dettaglio}
    <section class="card"><div class="label">Bilanciamento</div>
      <div class="optrow"><span>Distribuisci il carico</span><div class="seg small"><button data-act="cbil" data-v="1" class="${bilanciaAttivo() ? 'on' : ''}">Sì</button><button data-act="cbil" data-v="0" class="${bilanciaAttivo() ? '' : 'on'}">No</button></div></div>
      <div class="optrow"><span>Massimo al giorno</span><button class="btn inline" style="margin:0" data-act="ctetto">${D.impostazioni.carico_max >= 1 ? D.impostazioni.carico_max : 'Automatico (' + P.auto + ')'}</button></div>
      <p class="small muted" style="margin:6px 0 0">Se un giorno supera il massimo, i passaggi più consolidati passano ai giorni dopo con meno carico: mai prima della scadenza e al massimo di un quarto della pausa (${[...STATI].reverse().map(s => [s, Math.floor(pausaStato(s) * CARICO.tolleranza)]).filter(x => x[1]).map(([s, n]) => `${esc(s.breve || s.nome)} ${fmtGiorni(n)}`).join(', ')}; gli altri non si spostano). Quelli con ciclo intensivo o rinvio restano dove sono. Se resti indietro, gli arretrati oltre il massimo si distribuiscono sulle due settimane dopo. Una data spostata resta quella finché non dai un voto nuovo. ${bilanciaAttivo() ? (P.nSpostati ? `Ora ne sono spostati ${P.nSpostati}.` : 'Ora nessuno è spostato.') : 'Ora è spento.'}</p></section>
    <section class="card"><div class="label">Retention desiderata</div>
      <div class="optrow"><span>${Math.round(R * 100)}%${R === RET_RIF ? ' (di partenza)' : ''}</span><button class="btn inline" style="margin:0" data-act="cret">Cambia</button></div>
      <p class="small muted" style="margin:6px 0 0">Più bassa la retention, più lunghe le pause e meno passaggi al giorno. Stima a regime: ${fmtN(flussoStimato())} passaggi al giorno. Pause attuali: ${[...STATI].reverse().map(s => `${esc(s.breve || s.nome)} ${pausaStato(s)} g`).join(', ')}.${ritest.tot >= 10 ? ` Finora ${ritest.ok} ritest su ${ritest.tot} (${Math.round(ritest.ok / ritest.tot * 100)}%) non sono peggiorati rispetto al voto prima: è un dato indicativo, non la retention misurata.` : ''}</p></section>
    <section class="card"><div class="label">Retention per brano</div>
      <p class="small muted" style="margin:4px 0 6px">Un brano con la sua retention ignora quella globale: utile per tenere più corte le pause dei brani da suonare presto.</p>
      ${C.braniVis.filter(b => !b.solo_tempo && C.frammenti.some(f => f.brano === b.id)).map(b => { const rb = retBrano(b.id); return `<div class="optrow"><span>${esc(b.nome)}<br><span class="small muted">${rb ? Math.round(rb * 100) + '% (solo questo brano)' : Math.round(R * 100) + '% (globale)'}</span></span><button class="btn inline" style="margin:0" data-act="cretbrano" data-id="${esc(b.id)}">Cambia</button></div>`; }).join('')}</section>
  </main>` + tabs('history');
};
/* Ridimensiona un giorno: percentuale del carico previsto (0 = pausa non prevista). */
function capacitaSheet(d) {
  const cur = Math.round(capGiorno(d) * 100);
  openSheet(`<h2>Carico di ${esc(fmtGiornoCorto(d))}</h2>
    <p class="small muted" style="margin:-6px 0 4px">Quanta parte del carico previsto vuoi fare quel giorno. I passaggi in eccesso passano ai giorni dopo con più spazio (prima i più consolidati; i passaggi con ciclo intensivo restano). 0% = giorno di pausa non prevista. Vale solo per quel giorno e si cancella da sola.</p>
    <div class="seg small" style="margin-bottom:8px">${[0, 25, 50, 75, 100].map(v => `<button data-v="${v}" class="ccp${cur === v ? ' on' : ''}">${v}%</button>`).join('')}</div>
    <div class="field"><label for="ccn">Percentuale (0-100)</label><input type="number" id="ccn" inputmode="numeric" min="0" max="100" value="${cur}"></div>
    <button class="btn primary xl" id="ccok">Salva</button><button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    sh.querySelectorAll('.ccp').forEach(b => b.addEventListener('click', () => { $('#ccn', sh).value = b.dataset.v; }));
    $('#ccok', sh).addEventListener('click', () => {
      const raw = $('#ccn', sh).value.trim(), v = Math.round(Number(raw));
      if (raw === '' || !(v >= 0 && v <= 100)) { toast('Da 0 a 100'); return; }
      const m = D.impostazioni.capacita = D.impostazioni.capacita || {};
      Object.keys(m).forEach(k => { if (k < todayStr()) delete m[k]; });
      if (v >= 100) delete m[d]; else m[d] = v / 100;
      azzeraBilancio(); closeSheet(); toast(v >= 100 ? 'Giorno normale' : `Giorno al ${v}%`); render();
    });
  });
}
function tettoSheet() {
  const P = pianoCarico(), cur = D.impostazioni.carico_max >= 1 ? D.impostazioni.carico_max : '';
  openSheet(`<h2>Massimo al giorno</h2>
    <p class="small muted" style="margin:-6px 0 4px">Oltre questo numero i passaggi più consolidati si spostano. Lascia vuoto per il valore automatico (ora ${P.auto}, ricavato da quanti passaggi tornano al giorno a regime).</p>
    <div class="field"><label for="ctn">Passaggi al giorno</label><input type="number" id="ctn" inputmode="numeric" min="1" max="200" value="${cur}" placeholder="Automatico"></div>
    <button class="btn primary xl" id="ctok">Salva</button><button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    $('#ctok', sh).addEventListener('click', () => {
      const raw = $('#ctn', sh).value.trim(), v = Math.round(Number(raw));
      if (raw !== '' && !(v >= 1 && v <= 200)) { toast('Da 1 a 200, oppure vuoto'); return; }
      if (raw === '') delete D.impostazioni.carico_max; else D.impostazioni.carico_max = v;
      azzeraBilancio(); closeSheet(); toast(raw === '' ? 'Massimo automatico' : `Massimo ${v} al giorno`); render();
    });
  });
}
function retentionSheet(bid) {
  const b = bid && C.B.get(bid), R0 = Math.round((b ? retBrano(bid) || retDesiderata() : retDesiderata()) * 100);
  const tab = r => [...STATI].reverse().map(s => `<li><b>${esc(s.nome)}</b> ${s.pausa} → ${pausaStato(s, r)} ${pausaStato(s, r) === 1 ? 'giorno' : 'giorni'}</li>`).join('');
  openSheet(`<h2>${b ? 'Retention · ' + esc(b.nome) : 'Retention desiderata'}</h2>
    <p class="small muted" style="margin:-6px 0 4px">Probabilità di ricordare un passaggio quando torna. Le pause di partenza (Pronto 21 giorni, Quasi 14, Pulito lento 6, Sufficiente 2) valgono al 90%. Abbassandola le pause si allungano come nelle app di ripasso a intervalli (curva di oblio esponenziale), alzandola si accorciano. Non regge resta 1 giorno. La scelta vale anche per i voti già dati: cambiano le scadenze.</p>
    <div class="field"><label for="crn">Retention (70-97%)</label><input type="number" id="crn" inputmode="numeric" min="70" max="97" value="${R0}"></div>
    <ul class="news" id="crt">${tab(R0 / 100)}</ul><p class="small muted" id="crf" style="margin:4px 0 8px"></p>
    <button class="btn primary xl" id="crok">Salva</button><button class="btn" id="crrif">${b ? 'Usa quella globale' : 'Torna al 90%'}</button><button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    const aggiorna = () => { const v = Number($('#crn', sh).value); if (!(v >= 70 && v <= 97)) { $('#crf', sh).textContent = ''; return; } const r = v / 100; $('#crt', sh).innerHTML = tab(r); $('#crf', sh).textContent = `Passaggi al giorno a regime${b ? ' per questo brano' : ''}: ${fmtN(b ? flussoStimato(retBrano(bid) || retDesiderata(), bid) : flussoStimato())} ora, ${fmtN(flussoStimato(r, bid))} con il ${v}%.`; };
    $('#crn', sh).addEventListener('input', aggiorna); aggiorna();
    const salva = v => {
      if (b) { const m = D.impostazioni.retention_brani = D.impostazioni.retention_brani || {}; if (v == null) delete m[bid]; else m[bid] = v / 100; }
      else if (v === 90) delete D.impostazioni.retention; else D.impostazioni.retention = v / 100; azzeraBilancio(); closeSheet(); toast(v == null ? 'Retention globale' : `Retention ${v}%`); render(); };
    $('#crok', sh).addEventListener('click', () => { const v = Math.round(Number($('#crn', sh).value)); if (!(v >= 70 && v <= 97)) { toast('Da 70 a 97'); return; } salva(v); });
    $('#crrif', sh).addEventListener('click', () => salva(b ? null : 90));
  });
}
