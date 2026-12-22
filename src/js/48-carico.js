/* ================= CARICO (app 4.8.0) =================
   1) Bilanciamento: se un giorno ha troppi passaggi in scadenza, quelli con la pausa più lunga si spostano ai giorni dopo con
      meno carico. Mai prima della scadenza; al massimo di un quarto della loro pausa (sotto i 4 giorni niente), arretrati a
      parte (4.9.4). I passaggi con ciclo intensivo o rinvio non si toccano.
   2) Previsione: quanti passaggi tornano nei prossimi giorni; a 30 e 60 giorni anche i ritest futuri (5.0; dalla 5.1 li prevede il
      modello della memoria, con le pause che cambiano dopo ogni ritest).
   3) Retention desiderata: scala le pause (Non regge resta 1 giorno); retention più bassa = pause più lunghe.
   5.0: la pausa è quella del singolo passaggio (46-memoria.js) e il carico si conta sui giorni in cui studi davvero. */
const CARICO = { tolleranza: 0.25, tetto_min: 6, margine: 1.25, arretrati: 14 };
const RET_RIF = 0.90, RET_MIN = 0.70, RET_MAX = 0.97;
const retDesiderata = () => { const r = Number(D.impostazioni.retention); return r >= RET_MIN - 1e-9 && r <= RET_MAX + 1e-9 ? r : RET_RIF; };
const validaRet = r => { r = Number(r); return r >= RET_MIN - 1e-9 && r <= RET_MAX + 1e-9 ? r : null; };
/* 4.9: retention per brano (D.impostazioni.retention_brani { brano: 0,85 }); se manca vale quella globale. */
const retBrano = bid => validaRet((D.impostazioni.retention_brani || {})[bid]);
const retDi = fid => { const f = fid && fr(fid); return (f && retBrano(f.brano)) || null; };   // null = quella globale
const bilanciaAttivo = () => D.impostazioni.bilancia !== false;
/* 4.10: capacità del giorno (D.impostazioni.capacita { 'AAAA-MM-GG': 0-1 }): 0,5 = solo metà del carico previsto, 0 = giorno di pausa.
   I passaggi in eccesso passano ai giorni dopo con più spazio, anche oltre la tolleranza del bilanciamento e anche con il bilanciamento spento. */
const capGiorno = d => { const c = (D.impostazioni.capacita || {})[d]; return c != null && c >= 0 && c < 1 ? Number(c) : 1; };
const haCap = () => Object.keys(D.impostazioni.capacita || {}).some(d => d >= todayStr() && capGiorno(d) < 1);
/* Il piano serve anche dopo l'ultimo giorno ridotto, finché restano date promesse (con il bilanciamento spento). */
const pianoAttivo = () => bilanciaAttivo() || haCap() || Object.keys((D.bilancio && D.bilancio.voci) || {}).length > 0;

/* 5.0: giorni in cui hai fatto circuiti nelle ultime quattro settimane. Il massimo automatico divide il carico su quei giorni
   (non su sette a settimana) e i passaggi spostati vanno solo nei giorni della settimana in cui di solito studi.
   Una pausa di almeno STUDIO.pausa giorni di fila senza circuiti (vacanze) non conta: altrimenti dopo una settimana ferma il
   massimo salirebbe proprio quando gli arretrati sono di più. Con meno di due settimane di storia, o meno di tre giorni della
   settimana diversi, valgono tutti i giorni.
   5.1: media = passaggi diversi che voti in un giorno di circuiti (senza le sessioni a memoria). Il massimo automatico non va oltre
   quello che fai davvero più CARICO.margine: se le pause si accorciano, gli arretrati si smaltiscono un po' al giorno. */
const STUDIO = { finestra: 28, minimo: 14, quota_min: 3 / 7, pausa: 4 };
function giorniCircuito(t) {
  const voti = new Map(); D.sessioni.forEach(s => { if (!(s.data < t) || !(s.log || []).some(l => l.frammento)) return; const x = voti.get(s.data) || new Set(); voti.set(s.data, x); if (!aMemoria(s)) s.log.forEach(l => { if (l.frammento && l.test && typeof l.voto === 'number') x.add(l.frammento); }); });
  const tutti = [...voti.keys()].sort().reverse(), rec = [];
  let su = 0, dopo = t;
  for (const d of tutti) {
    const vuoti = giorniTra(d, dopo) - 1; dopo = d;
    if (vuoti < STUDIO.pausa) su += vuoti;
    if (su >= STUDIO.finestra) { su = STUDIO.finestra; break; }
    su++; rec.push(d);
  }
  const nv = rec.map(d => voti.get(d).size).filter(k => k), media = nv.length >= 5 ? nv.reduce((a, b) => a + b, 0) / nv.length : null;
  if (su < STUDIO.minimo) return { quota: 1, sett: null, n: rec.length, su, media: null };
  const sett = new Set(rec.map(d => dparse(d).getDay()));
  return { quota: Math.max(STUDIO.quota_min, Math.min(1, rec.length / su)), sett: sett.size >= 3 ? sett : null, n: rec.length, su, media };
}

/* 4.9.4: gli spostamenti durano. D.bilancio = { giorno, voci, limiti }: «voci» tiene la data promessa di ogni passaggio
   spostato { fid: { d: data dell'ultimo voto, dn: scadenza naturale, fino } } finché non arriva un voto, un rinvio o la data
   stessa; «limiti» tiene quanti passaggi restano in un giorno ridotto { 'AAAA-MM-GG': n }, deciso quando lo riduci (così la
   percentuale non si riapplica ogni mattina a quel che è rimasto). Se oggi tocca a troppi passaggi, quelli meno in ritardo
   rispetto alla loro pausa passano ai giorni dopo: chi scade oggi entro un quarto della pausa, chi è già in ritardo fino a
   CARICO.arretrati giorni (5.0; prima si rimandavano sempre i più consolidati, cioè gli stessi). */
function calcolaPiano(t, B, apertura) {
  const frozen = B.voci || {}, limiti = {};
  const M = mappaVoti(), G = giorniStudio(), W = giorniCircuito(t), voci = [], idx = d => Math.max(0, giorniTra(t, d));
  C.frammenti.forEach(f => {
    if (C.hidden.has(f.brano) || eNuovo(f.id)) return;
    const x = scadenzaGrezza(f.id, M, G); if (!x) return;
    const pa = x.i ? pausaDi(x.i.u, f.id) : 0, dn = dayAdd(t, -x.rit), ud = x.i ? x.i.u.d : null;
    const v = { fid: f.id, brano: f.brano, dn, ud, liv: x.i ? x.i.liv : -1, pausa: pa, fisso: !!x.z || !!x.rinvio, spostato: false, data: dn };
    v.ciclo = !!x.z; v.primo = !!x.primo; v.anti = v.fisso ? 0 : Math.floor(pa * CARICO.tolleranza);   // giorni di anticipo ammessi (un quarto della pausa, come la tolleranza)
    v.tol = bilanciaAttivo() && !v.fisso ? Math.floor(pa * CARICO.tolleranza) : 0;
    const z = frozen[f.id];
    if (z && !v.ciclo && z.d === ud && (z.dn == null || z.dn === dn) && z.fino >= t) { v.fisso = true; v.data = z.fino; v.spostato = z.fino !== dn; v.prom = !x.rinvio; }   // data già promessa
    v.lim = idx(dayAdd(dn, v.tol)); v.a = idx(v.data);
    v.rel = pa && dn < t ? giorniTra(dn, t) / pa : 0;   // ritardo rispetto alla propria pausa
    v.troppo = giorniTra(dn, t) >= CARICO.arretrati;   // 5.1: indietro di due settimane: si rimanda ancora solo se non c'è nessun altro da rimandare
    v.tardi = !v.fisso && dn < t && v.tol > 0;   // arretrato (con una pausa sotto i 4 giorni resta a oggi)
    voci.push(v);
  });
  const capD = Object.keys(D.impostazioni.capacita || {}).filter(d => d >= t && capGiorno(d) < 1).map(d => idx(d)), extra = capD.length ? 14 : 0;
  const N = Math.max(CARICO.arretrati + 1, ...voci.map(v => Math.max(v.a, v.lim) + 1), ...capD.map(k => k + 1)) + extra, giorni = Array.from({ length: N }, () => []);
  voci.forEach(v => giorni[v.a].push(v));
  const flusso = flussoStimato(null, null, M, W), auto = Math.max(CARICO.tetto_min, Math.ceil(Math.min(flusso / W.quota, W.media || Infinity) * CARICO.margine)), manuale = Number(D.impostazioni.carico_max);
  const tetto = manuale >= 1 ? Math.round(manuale) : auto;
  const lavora = giorni.map((_, j) => !W.sett || W.sett.has(dparse(dayAdd(t, j)).getDay()));
  const fc = k => capGiorno(dayAdd(t, k)), prev = giorni.map((_, i) => voci.filter(v => idx(v.dn) === i).length), tk = k => { const f = fc(k); return f >= 1 ? tetto : limiti[dayAdd(t, k)]; };
  capD.forEach(k => { const d = dayAdd(t, k), n = (B.limiti || {})[d]; limiti[d] = n >= 0 ? n : Math.floor((bilanciaAttivo() ? Math.min(prev[k], tetto) : prev[k]) * fc(k) + 1e-9); });   // giorno ridotto: percentuale di quanto è previsto quel giorno
  const primo = apertura ? 0 : 1;   // a giornata aperta l'elenco di oggi non riceve altri passaggi
  const perPausa = (a, b) => b.pausa - a.pausa || b.liv - a.liv;   // un giorno in più pesa meno su una pausa lunga
  const metti = (v, j) => { giorni[j].push(v); v.a = j; v.spostato = true; v.data = dayAdd(t, j); }, leva = v => giorni[v.a].splice(giorni[v.a].indexOf(v), 1);
  const sposta = (v, j) => { leva(v); metti(v, j); };
  if (capD.length) {   // giorni ridotti: l'eccesso passa ai giorni dopo con più spazio (prima le pause più lunghe)
    for (let k = 0; k < N; k++) {
      while (fc(k) < 1 && giorni[k].length > tk(k)) {
        const cand = giorni[k].filter(x => !x.ciclo).sort((a, b) => perPausa(a, b) || (a.fid < b.fid ? -1 : 1)); if (!cand.length) break;
        const libero = j => lavora[j] && (fc(j) >= 1 || giorni[j].length < tk(j));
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
    /* oltre il massimo di oggi: chi scade oggi si sposta entro la sua tolleranza, chi è in ritardo al giorno meno carico della
       settimana o, se è piena, della seconda. All'apertura del giorno, se non basta, anche quelli promessi per oggi. */
    if (fc(0) >= 1 && giorni[0].length > tetto) {
      const cerca = (da, a) => { let best = -1; for (let j = da; j <= a && j < N; j++) if (lavora[j] && giorni[j].length < tk(j) && (best < 0 || giorni[j].length < giorni[best].length)) best = j; return best; };
      const cand = giorni[0].filter(x => x.tardi || (!x.fisso && x.dn === t && x.lim > 0) || (apertura && x.prom && x.pausa * CARICO.tolleranza >= 1))
        .sort((a, b) => a.troppo - b.troppo || !!a.prom - !!b.prom || a.rel - b.rel || perPausa(a, b) || (a.fid < b.fid ? -1 : 1)), larghi = [];
      for (const v of cand) {
        if (giorni[0].length <= tetto) break;
        const largo = v.tardi || v.prom; let j = cerca(1, largo ? 7 : v.lim); if (j < 0 && largo) j = cerca(8, CARICO.arretrati);
        if (j < 0) continue;
        sposta(v, j); if (largo) larghi.push(v);
      }
      const jj = larghi.map(v => v.a).sort((a, b) => a - b);   // tra i rimandati, chi è più in ritardo prende il giorno più vicino
      larghi.forEach(leva); larghi.sort((a, b) => b.rel - a.rel || a.pausa - b.pausa || (a.fid < b.fid ? -1 : 1)).forEach((v, i) => { metti(v, jj[i]); v.lim = jj[i]; });
    }
    for (let k = 0; k < N; k++) {
      while (giorni[k].length > tk(k) && fc(k) >= 1) {
        const cand = giorni[k].filter(v => !v.fisso && v.lim > k).sort((a, b) => perPausa(a, b) || b.lim - a.lim || (a.fid < b.fid ? -1 : 1));
        let mossa = null;
        for (const v of cand) {
          let best = -1; for (let j = k + 1; j <= v.lim && j < N; j++) if (lavora[j] && (fc(j) >= 1 || giorni[j].length < tk(j)) && (best < 0 || giorni[j].length < giorni[best].length)) best = j;
          if (best >= 0 && giorni[best].length + 1 < giorni[k].length) { mossa = [v, best]; break; }
        }
        if (!mossa) break;
        sposta(mossa[0], mossa[1]);
      }
    }
  }
  const mappa = new Map(voci.map(v => [v.fid, v])), fin = voci.filter(v => !v.ciclo && v.dn <= t);
  return { t, voci: mappa, giorni, tetto, auto, nSpostati: voci.filter(v => v.spostato).length, flusso, limiti, studio: W,
    finite: { n: fin.length, altri: fin.filter(v => v.a > 0).length, max: Math.max(0, ...fin.map(v => giorniTra(v.dn, t))) } };
}
/* Il piano di oggi. A ogni ricalcolo si salvano le date promesse: quello che vedi la sera vale anche la mattina dopo. */
function pianoCarico() {
  const t = todayStr();
  if (PIANO && PIANO.t === t) return PIANO;
  if (!D.bilancio || D.bilancio.giorno !== t) taraMemoria();   // un giorno nuovo con l'app rimasta aperta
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
/* ---- oltre la prossima scadenza ----
   5.1: come il simulatore di FSRS. Per ogni passaggio PREV.prove storie possibili, sempre le stesse (generatore con seme fisso, così i
   numeri non ballano da un'apertura all'altra): da Quasi in su tiene con la probabilità che dà la sua memoria, sotto Quasi sale con la
   frequenza vista finora. Dopo ogni ritest cambiano memoria e pausa. Un passaggio scaduto aspetta il primo giorno di circuiti (W). */
const PREV = { giorni: 60, prove: 6, sale: 0.6, peso: 10 };
function quotaSale(M) {
  let n = PREV.peso, k = PREV.sale * PREV.peso;
  M.forEach(x => x.storia.forEach(b => { if (b.esito === 'sale' || b.esito === 'fermo') { n++; if (almenoQuasi(statoVoto(b))) k++; } }));
  return k / n;
}
/* visita(k, liv): ritest tra k giorni (0 = oggi) di un passaggio che in quel momento ha lo stato liv. k0 = giorni alla prossima scadenza;
   X = { n: giorni da prevedere, r: retention, sale, W: giorniCircuito, fisso: il primo ritest è proprio il giorno k0 }. */
function ritestPrevisti(u, fid, k0, X, visita) {
  const p = memPar(memBrano(fid)), Q = STATO.get(MEM.stato), giu = STATI[Math.max(0, Q.liv - 1)], W = X.W, d0 = dparse(todayStr()).getDay(), studia = W.sett ? Math.min(1, W.quota * 7 / W.sett.size) : W.quota;
  let seme = 7; for (const c of fid) seme = (seme * 31 + c.charCodeAt(0)) % 2147483647;
  const caso = () => (seme = (seme * 48271 + 11) % 2147483647) / 2147483647;
  const utile = k => { while (k < X.n && ((W.sett && !W.sett.has((d0 + k) % 7)) || caso() >= studia)) k++; return k; };
  for (let j = 0; j < PREV.prove; j++) {
    let s = statoVoto(u), m = u.m, prov = u.prov, da = -giorniDa(u), k = X.fisso ? k0 : utile(k0);
    while (k < X.n) {
      visita(k, s.liv);
      const t = Math.max(1, k - da), era = almenoQuasi(s), x = era ? (caso() < memR(m, tempoMem(s, t, p)) ? s : giu) : caso() < X.sale ? Q : s;
      m = memPasso(m, s, x, t, p); if (era && almenoQuasi(x) && t >= MEM.conferma) prov = true;
      s = x; da = k; k = utile(k + pausaMem(s, X.r, m, prov));
    }
  }
}
/* Passaggi al giorno, in media, nei prossimi PREV.giorni (rinvii e cicli compresi). r prende il posto della retention globale (quelle dei
   brani restano); con bid: solo quel brano, con r. */
function flussoStimato(r, bid, M = mappaVoti(), W = giorniCircuito(todayStr())) {
  const sale = quotaSale(M), t = todayStr(); let s = 0, cicli = 0;
  C.frammenti.forEach(f => {
    if (C.hidden.has(f.brano) || eNuovo(f.id) || (bid && f.brano !== bid)) return;
    const c = D.cicli[f.id]; if (c) { cicli += c.n / (c.n + c.m); return; }
    const i = infoVoto(f.id, M); if (!i) return;
    const q = bid ? r : (retDi(f.id) || r), k0 = Math.max(0, i.rinvio ? giorniTra(t, i.rinvio.fino) : 0, pausaMem(i.s, q, i.u.m, i.u.prov) - i.g);
    ritestPrevisti(i.u, f.id, k0, { n: PREV.giorni, r: q, sale, W }, () => s++);
  });
  return s / (PREV.prove * PREV.giorni) + cicli;
}
/* I ritest dopo quello in programma, giorno per giorno e stato per stato (numeri medi, anche con la virgola). Un ciclo intensivo ripete
   giorni di studio e pausa. */
function ritestFuturi(P, n) {
  const out = Array.from({ length: n }, () => new Map()), add = (k, liv, q) => out[k].set(liv, (out[k].get(liv) || 0) + q), G = giorniStudio(), M = mappaVoti(), sale = quotaSale(M);
  P.voci.forEach(v => {
    if (v.ciclo) {
      const z = statoCiclo(v.fid, G), c = z.c; let r = (z.fase === 'studio' ? c.n - z.k : c.n) - 1, k = v.a;
      for (;;) { if (r > 0) { k++; r--; } else { k += c.m + 1; r = c.n - 1; } if (k >= n) break; add(k, v.liv, 1); }
    } else if (v.pausa) ritestPrevisti(M.get(v.fid).ultimo, v.fid, v.a, { n, r: retDi(v.fid), sale, W: P.studio, fisso: true }, (k, liv) => { if (k > v.a) add(k, liv, 1 / PREV.prove); });
  });
  return out;
}

/* ---------------- schermata Carico ---------------- */
let caricoN = 14, caricoSel = null, retBraniAperto = false;
const fmtGiornoCorto = d => dparse(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
function righeCarico(P, n) {
  return Array.from({ length: n }, (_, k) => ({ k, d: dayAdd(P.t, k), voci: P.giorni[k] || [] }));
}
SCREENS.carico = () => {
  const P = pianoCarico(), n = caricoN, righe = righeCarico(P, n), lungo = n > 14, fut = lungo ? ritestFuturi(P, n) : [];
  const nFut = r => lungo ? [...fut[r.k].values()].reduce((a, b) => a + b, 0) : 0, tot = righe.map(r => Math.round(r.voci.length + nFut(r)));
  const max = Math.max(1, P.tetto, ...tot), somma = tot.reduce((a, b) => a + b, 0), kp = tot.indexOf(Math.max(...tot));
  const col = r => {
    const per = new Map(); r.voci.forEach(v => per.set(v.liv, (per.get(v.liv) || 0) + 1));
    const seg = (m, cl) => [...m.entries()].sort((a, b) => a[0] - b[0]).map(([liv, c]) => `<i${cl} style="height:${(c / max * 100).toFixed(1)}%;background:${liv < 0 ? 'var(--muted)' : `hsl(${tintaLiv(liv)} 62% 48%)`}"></i>`).join('');
    const segs = seg(per, '') + (lungo ? seg(fut[r.k], ' class="fut"') : '');
    const lab = n <= 14 ? dparse(r.d).toLocaleDateString('it-IT', { weekday: 'short' }).slice(0, 2) + '<br>' + dparse(r.d).getDate() : (r.k % 5 === 0 ? dparse(r.d).getDate() : '');
    return `<button class="ccol${r.k === 0 ? ' today' : ''}${caricoSel === r.d ? ' sel' : ''}" data-act="cgiorno" data-d="${r.d}" aria-label="${esc(fmtGiornoCorto(r.d))}: ${r.voci.length} passaggi${Math.round(nFut(r)) ? ` e circa ${Math.round(nFut(r))} ritest previsti` : ''}"><span class="cn">${n <= 14 && r.voci.length ? r.voci.length : ''}${n <= 14 && capGiorno(r.d) < 1 ? '<sup>' + Math.round(capGiorno(r.d) * 100) + '%</sup>' : ''}</span><span class="cbar">${segs}</span><span class="cd">${lab}</span></button>`;
  };
  const sel = caricoSel && righe.find(r => r.d === caricoSel);
  const dettaglio = sel ? `<section class="card"><div class="cardh"><span class="label">${esc(fmtGiornoCorto(sel.d))}${sel.k === 0 ? ' · oggi' : ''} · ${sel.voci.length}</span><button class="link" data-act="cgiorno" data-d="${sel.d}">Chiudi</button></div>
    <div class="optrow"><span>Carico del giorno<br><span class="small muted">${capGiorno(sel.d) < 1 ? Math.round(capGiorno(sel.d) * 100) + '% del previsto' + (capGiorno(sel.d) === 0 ? ' (giorno di pausa)' : '') : '100% (normale)'}</span></span><button class="btn inline" style="margin:0" data-act="ccap" data-d="${sel.d}">Ridimensiona</button></div>
    ${sel.voci.length ? [...sel.voci].sort((a, b) => a.brano.localeCompare(b.brano) || primaBattuta(fr(a.fid)) - primaBattuta(fr(b.fid))).map(v => { const f = fr(v.fid); if (!f) return ''; const s = v.liv >= 0 ? STATI[v.liv] : null;
      return `<div class="frow"${v.liv >= 0 ? ` data-vc style="${vcVars(tintaLiv(v.liv))}"` : ''}><button class="fbody" data-act="go" data-h="#frag/${esc(encodeURIComponent(f.id))}"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo || '')}<span class="fmeta">${[esc(branoBreve(f.brano)), s ? esc(s.nome) : v.primo ? 'primo circuito' : 'ciclo intensivo', v.pausa && !v.ciclo ? `pausa ${v.pausa} g` : '', v.spostato && v.dn !== v.data ? 'spostato da ' + esc(fmtDayMonth(v.dn)) : v.fisso && !v.spostato ? (D.cicli[f.id] ? 'intensivo' : 'rinviato') : ''].filter(Boolean).join(' · ')}</span></button></div>`; }).join('')
      : '<p class="muted small" style="margin:0">Nessun passaggio in scadenza.</p>'}</section>` : '';
  const R = retDesiderata(), F = P.finite, W = P.studio;
  app.innerHTML = topbar('Analisi', 'Quanti passaggi tornano, e quando') + `<main class="wrap tabbed">${analisiSeg('carico')}
    <section class="card"><div class="cardh"><span class="label">Previsione</span>
      <div class="seg small">${[7, 14, 30, 60].map(v => `<button data-act="cgiorni" data-v="${v}" class="${n === v ? 'on' : ''}" aria-pressed="${n === v}">${v} g</button>`).join('')}</div></div>
      <div class="cchart" style="--capf:${(P.tetto / max).toFixed(3)}">${bilanciaAttivo() ? '<span class="ccap" aria-hidden="true"></span>' : ''}${righe.map(col).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">Oggi ${righe[0].voci.length} · domani ${tot[1] || 0} · prossimi ${n} giorni: ${somma}, in media ${fmtV(somma / n)} al giorno · picco ${tot[kp]} il ${esc(fmtDayMonth(righe[kp].d))}.</p>
      ${F.n ? `<p class="small muted" style="margin:6px 0 0">${F.n === 1 ? 'Un passaggio ha' : F.n + ' passaggi hanno'} finito la pausa${F.altri ? `: ${F.altri} ${F.altri === 1 ? 'spostato' : 'spostati'} ai prossimi giorni` : ''}${F.max ? `, il più indietro da ${fmtGiorni(F.max)}` : ''}.</p>` : ''}
      <p class="small muted" style="margin:6px 0 0">${lungo ? 'Chiaro: i ritest dopo, in media, se ogni passaggio tiene quanto prevede la sua memoria.' : 'Conta solo la prossima scadenza di ciascun passaggio.'} Tocca una barra per vedere i passaggi.</p></section>
    ${dettaglio}
    <section class="card"><div class="label">Bilanciamento</div>
      <div class="optrow"><span>Distribuisci il carico</span><div class="seg small"><button data-act="cbil" data-v="1" class="${bilanciaAttivo() ? 'on' : ''}">Sì</button><button data-act="cbil" data-v="0" class="${bilanciaAttivo() ? '' : 'on'}">No</button></div></div>
      <div class="optrow"><span>Massimo al giorno<br><span class="small muted">${W.su >= STUDIO.minimo ? `circuiti in ${W.n} giorni su ${W.su}${W.media ? `, ${Math.round(W.media)} passaggi votati per volta` : ''}` : 'sette giorni su sette'}</span></span><button class="btn inline" style="margin:0" data-act="ctetto">${D.impostazioni.carico_max >= 1 ? D.impostazioni.carico_max : 'Automatico (' + P.auto + ')'}</button></div>
      <p class="small muted" style="margin:6px 0 0">Oltre il massimo i passaggi meno in ritardo passano ai giorni in cui di solito studi, con la nuova data fissa fino al voto. ${bilanciaAttivo() ? (P.nSpostati ? `Ora ne sono spostati ${P.nSpostati}.` : 'Ora nessuno è spostato.') : 'Ora è spento.'}</p>
      <details class="sub2" style="margin:8px 0 0"><summary>Come funziona</summary><div class="small">Chi scade quel giorno si sposta al massimo di un quarto della sua pausa, mai prima. Chi è già in ritardo può slittare fino a due settimane: chi è più indietro ha i giorni più vicini. Con una pausa sotto i 4 giorni, un ciclo intensivo o un rinvio il passaggio resta dov'è. Il massimo automatico è un quarto sopra i passaggi che servono nei prossimi 60 giorni, divisi per i giorni in cui fai circuiti (ultime quattro settimane, senza le pause di 4 giorni o più), e non più di un quarto sopra quelli che voti di solito.</div></details></section>
    <section class="card"><div class="label">Pause</div>
      <div class="optrow"><span>Retention desiderata<br><span class="small muted">${Math.round(R * 100)}%: ${serveTesto(P.flusso, W)}</span></span><button class="btn inline" style="margin:0" data-act="cret">Cambia</button></div>
      <div class="optrow"><span>Pausa massima<br><span class="small muted">${fmtGiorni(pausaMax())}</span></span><button class="btn inline" style="margin:0" data-act="cpausa">Cambia</button></div>
      ${taraRiga()}
      <p class="small muted" style="margin:6px 0 0">Ogni passaggio ha la sua, calcolata da tutti i suoi voti. ${pauseOggi() ? `Oggi: ${pauseOggi()}.` : `Dopo un primo voto: ${pausePartenza()}.`}</p></section>
    <section class="card"><div class="label">Retention misurata</div>${misurataHtml()}</section>
    <details class="acc" id="cretb" ${retBraniAperto ? 'open' : ''}><summary><span class="grow">Retention per brano</span>${(k => k ? `<span class="pill">${k}</span>` : '')(C.braniVis.filter(b => retBrano(b.id)).length)}</summary><div class="accbody">
      <p class="small muted" style="margin:0 0 6px">Un brano con la sua retention ignora quella globale: utile per tenere più corte le pause dei brani da suonare presto.</p>
      ${C.braniVis.filter(b => !b.solo_tempo && C.frammenti.some(f => f.brano === b.id)).map(b => { const rb = retBrano(b.id); return `<div class="optrow"><span>${esc(b.nome)}<br><span class="small muted">${rb ? Math.round(rb * 100) + '% (solo questo brano)' : Math.round(R * 100) + '% (globale)'}</span></span><button class="btn inline" style="margin:0" data-act="cretbrano" data-id="${esc(b.id)}">Cambia</button></div>`; }).join('')}</div></details>
  </main>` + tabs('analisi');
  $('#cretb').addEventListener('toggle', e => { retBraniAperto = e.target.open; });
};
/* «Quasi 13-28 g»: la pausa più corta e la più lunga dei passaggi votati, stato per stato. */
function pauseOggi() {
  const m = new Map(), M = mappaVoti();
  C.frammenti.forEach(f => { if (C.hidden.has(f.brano) || eNuovo(f.id) || D.cicli[f.id]) return; const x = M.get(f.id); if (!x) return; const l = statoVoto(x.ultimo).liv, p = pausaDi(x.ultimo, f.id), y = m.get(l); m.set(l, y ? [Math.min(y[0], p), Math.max(y[1], p)] : [p, p]); });
  return [...STATI].reverse().filter(s => m.has(s.liv)).map(s => { const [a, b] = m.get(s.liv); return `${esc(s.breve || s.nome)} ${a === b ? a : a + '-' + b} g`; }).join(', ');
}
/* 5.1: taratura delle pause sui ritest (taraMemoria, 46-memoria.js). Si rifà da sola; il tasto serve se non vuoi aspettare. */
function taraRiga() {
  const T = D.memoria, n = T ? T.n : ritestPerBrano().n;
  return `<div class="optrow"><span>Taratura sui tuoi ritest<br><span class="small muted">${T ? `${esc(fmtDayMonth(T.d))}, su ${T.n} ritest` : `parte con ${MEM.taratura.minimo} ritest, ora ${n}`}</span></span>${T ? '<button class="btn inline" style="margin:0" data-act="ctara">Ricalibra</button>' : ''}</div>`;
}
/* Quanti passaggi servono nei prossimi PREV.giorni e quanti ne voti: se il primo numero resta più alto, la retention è troppo ambiziosa. */
const serveTesto = (flusso, W) => `servono circa ${Math.round(flusso / W.quota)} passaggi per ${W.quota < 1 ? 'giorno di circuiti' : 'giorno'}${W.media ? `, di solito ne voti ${Math.round(W.media)}` : ''}`;
/* 5.0: quanti ritest sono ancora (o di nuovo) almeno Quasi, accanto a quanti ne prevede il modello (tenutaMisurata, 46-memoria.js). */
function misurataHtml() {
  const righe = tenutaMisurata().filter(x => x.n), br = tenutaBrani(), pc = x => Math.round(x * 100);
  if (!righe.length) return '<p class="small muted" style="margin:6px 0 0">Compare dopo i primi ritest.</p>';
  return `<div class="lnlist"><div class="lnrow lnh"><span class="grow">Stato di prima</span><span>Almeno Quasi dopo</span><span class="lna">Attesi</span></div>
    ${righe.map(x => { const [a, b] = wilson(x.ok, x.n); return `<div class="lnrow"><span class="vchip" style="${vcVars(tintaLiv(x.s.liv))}">${esc(x.s.breve || x.s.nome)}</span><span class="grow"></span><span><b>${x.ok} su ${x.n}</b> <span class="muted">· ${pc(a)}-${pc(b)}%</span></span><span class="lna">${x.attesi == null ? '' : fmtV(Math.round(x.attesi * 2) / 2)}</span></div>`; }).join('')}</div>
    <p class="small muted" style="margin:6px 0 0">Voti dal 2 dicembre. La forbice è l'intervallo al 95%: con pochi ritest è larga e dice poco. «Attesi» è quanti ne prevede il modello.</p>
    ${br.length > 1 ? `<details class="sub2" style="margin:8px 0 0"><summary>Brano per brano</summary><div><div class="lnlist"><div class="lnrow lnh"><span class="grow">Da Quasi in su</span><span>Tengono</span><span class="lna">Pause</span></div>
      ${br.map(x => `<div class="lnrow"><span class="grow">${esc(branoBreve(x.bid))}</span><span><b>${x.ok} su ${x.n}</b></span><span class="lna">${(d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + '%')(Math.round((x.f - 1) * 100))}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:6px 0 0">Dove i passaggi cadono più spesso le pause sono più corte. Con pochi ritest il brano resta vicino alla media.</p></div></details>` : ''}`;
}
/* Ridimensiona un giorno: percentuale del carico previsto (0 = pausa non prevista). */
function capacitaSheet(d) {
  const cur = Math.round(capGiorno(d) * 100);
  openSheet(`<h2>Carico di ${esc(fmtGiornoCorto(d))}</h2>
    <p class="small muted" style="margin:-6px 0 4px">Quanta parte del carico previsto vuoi fare quel giorno. I passaggi in eccesso passano ai giorni dopo con più spazio (prima quelli con la pausa più lunga; i cicli intensivi restano). 0% = giorno di pausa non prevista. Vale solo per quel giorno e si cancella da sola.</p>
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
      azzeraBilancio(); closeSheet(); toast(v >= 100 ? 'Giorno normale' : `Giorno ${percArt('al', v)}`); render();
    });
  });
}
function tettoSheet() {
  const P = pianoCarico(), cur = D.impostazioni.carico_max >= 1 ? D.impostazioni.carico_max : '';
  openSheet(`<h2>Massimo al giorno</h2>
    <p class="small muted" style="margin:-6px 0 4px">Oltre questo numero i passaggi meno in ritardo si spostano. Lascia vuoto per il valore automatico (ora ${P.auto}).</p>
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
/* 5.0: nessun passaggio aspetta più di così, per quanto stabile sia. */
function pausaMaxSheet() {
  openSheet(`<h2>Pausa massima</h2>
    <p class="small muted" style="margin:-6px 0 4px">Per quanto un passaggio sia stabile, torna entro questi giorni. Di partenza ${MEM.pausa_max}.</p>
    <div class="field"><label for="cpn">Giorni (${LIM_PAUSA[0]}-${LIM_PAUSA[1]})</label><input type="number" id="cpn" inputmode="numeric" min="${LIM_PAUSA[0]}" max="${LIM_PAUSA[1]}" value="${pausaMax()}"></div>
    <button class="btn primary xl" id="cpok">Salva</button><button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    $('#cpok', sh).addEventListener('click', () => {
      const v = Math.round(Number($('#cpn', sh).value));
      if (!(v >= LIM_PAUSA[0] && v <= LIM_PAUSA[1])) { toast(`Da ${LIM_PAUSA[0]} a ${LIM_PAUSA[1]}`); return; }
      if (v === MEM.pausa_max) delete D.impostazioni.pausa_max; else D.impostazioni.pausa_max = v;
      azzeraBilancio(); closeSheet(); toast(`Pausa massima ${fmtGiorni(v)}`); render();
    });
  });
}
function retentionSheet(bid) {
  const b = bid && C.B.get(bid), R0 = Math.round((b ? retBrano(bid) || retDesiderata() : retDesiderata()) * 100);
  const tab = r => [...STATI].reverse().map(s => `<li><b>${esc(s.nome)}</b> ${fmtGiorni(pausaPartenza(s, r, bid))}</li>`).join(''), W = giorniCircuito(todayStr()), M = mappaVoti(), quanti = r => Math.round(flussoStimato(r, bid, M, W) / W.quota);
  openSheet(`<h2>${b ? 'Retention · ' + esc(b.nome) : 'Retention desiderata'}</h2>
    <p class="small muted" style="margin:-6px 0 4px">Probabilità che un passaggio tenga quando torna. Più è bassa, più le pause si allungano. Qui sotto le pause dopo un primo voto; poi ogni passaggio segue la sua. Vale anche per i voti già dati.</p>
    <div class="field"><label for="crn">Retention (70-97%)</label><input type="number" id="crn" inputmode="numeric" min="70" max="97" value="${R0}"></div>
    <ul class="news" id="crt">${tab(R0 / 100)}</ul><p class="small muted" id="crf" style="margin:4px 0 8px"></p>
    <button class="btn primary xl" id="crok">Salva</button><button class="btn" id="crrif">${b ? 'Usa quella globale' : 'Torna al 90%'}</button><button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    const aggiorna = () => { const v = Number($('#crn', sh).value); if (!(v >= 70 && v <= 97)) { $('#crf', sh).textContent = ''; return; } const r = v / 100; $('#crt', sh).innerHTML = tab(r); $('#crf', sh).textContent = `Passaggi ${W.quota < 1 ? 'per ogni giorno di circuiti' : 'al giorno'}${b ? ' di questo brano' : ''}, nei prossimi ${PREV.giorni} giorni: circa ${quanti(b ? retBrano(bid) || retDesiderata() : retDesiderata())} ora, ${quanti(r)} con ${percArt('il', v)}.${!b && W.media ? ` Di solito ne voti ${Math.round(W.media)}.` : ''}`; };
    $('#crn', sh).addEventListener('input', aggiorna); aggiorna();
    const salva = v => {
      if (b) { const m = D.impostazioni.retention_brani = D.impostazioni.retention_brani || {}; if (v == null) delete m[bid]; else m[bid] = v / 100; }
      else if (v === 90) delete D.impostazioni.retention; else D.impostazioni.retention = v / 100; azzeraBilancio(); closeSheet(); toast(v == null ? 'Retention globale' : `Retention ${v}%`); render(); };
    $('#crok', sh).addEventListener('click', () => { const v = Math.round(Number($('#crn', sh).value)); if (!(v >= 70 && v <= 97)) { toast('Da 70 a 97'); return; } salva(v); });
    $('#crrif', sh).addEventListener('click', () => salva(b ? null : 90));
  });
}
