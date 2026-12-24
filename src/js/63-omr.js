/* ================= NOTE DAI PDF DENTRO L'APP (5.2, SPEC § 28.4) =================
   Chiesto da Alessandro il 24/12/2026: carica il PDF e il gira pagine segue da solo, tutto nell'app.
   Versione ridotta di homr (OMR open source, AGPL-3.0): invece di tutta la sua catena (segmentazione, raddrizzamento
   dei righi, relazioni tra pentagrammi) qui si trovano i sistemi come nei ritagli (tools/partiture/detect.py, portato
   in JavaScript) e ogni sistema va al suo trasformatore TrOMR (encoder + decoder, onnxruntime-web). Sulle prove con le
   tue partiture le note sono le stesse di homr completo (Chopin op. 25 n. 7, pagina 1: 365 contro 368). Su foto storte
   o piegate rende meno: homr completo raddrizza i righi, questa versione solo la pagina intera.
   I file (modelli, wasm, vocabolario) stanno in omr/ accanto a index.html; nell'APK si leggono da un indirizzo https
   finto che l'involucro serve dai suoi file (fetch non legge file://). */
const OMR_C = (typeof OMR_DATI !== 'undefined' && OMR_DATI) || null;
const omrBase = () => (location.protocol === 'file:' ? 'https://appassets.androidplatform.net/assets/' : '') + 'omr/';
let omrP = null;
function omrCarica() {
  if (!omrP) omrP = (async () => {
    if (!window.ort) await lgCaricaScript(omrBase() + 'ort.wasm.min.js');
    if (!window.ort) throw new Error('motore OMR non disponibile');
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = omrBase();
    const V = await (await fetch(omrBase() + 'vocab.json')).json();
    const enc = await ort.InferenceSession.create(omrBase() + 'encoder.onnx');
    const dec = await ort.InferenceSession.create(omrBase() + 'decoder.onnx');
    return { V, enc, dec };
  })().catch(e => { omrP = null; throw e; });
  return omrP;
}

/* ---------- sistemi della pagina (port di tools/partiture/detect.py) ---------- */
function omrGrigio(img, w, h, ang) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  if (ang) { g.translate(w / 2, h / 2); g.rotate(-ang * Math.PI / 180); g.translate(-w / 2, -h / 2); }
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = (d[4 * i] * 299 + d[4 * i + 1] * 587 + d[4 * i + 2] * 114) / 1000;
  return out;
}
function omrOtsu(g) {
  const h = new Float64Array(256); for (let i = 0; i < g.length; i++) h[g[i]]++;
  let tot = g.length, sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i];
  let w = 0, m = 0, best = 0, bt = 0;
  for (let t = 0; t < 256; t++) { w += h[t] / tot; m += t * h[t] / tot; const mt = sum / tot, s = (mt * w - m) ** 2 / (w * (1 - w) + 1e-9); if (s > best) { best = s; bt = t; } }
  return bt;
}
/* Pagina → { a: Uint8Array 0/1 (nero), g: grigio, w, h, sistemi: [{ staves: [[alto, basso]], sp, x0, x1 }] } */
function omrPagina(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  let g = omrGrigio(img, w, h, 0);
  const thr = Math.min(200, omrOtsu(g) + 10);
  // inclinazione: l'angolo che rende più «piene» le righe orizzontali (pagina rimpicciolita a metà)
  const sw = w >> 1, sh = h >> 1; let best = [0, -1];
  for (let ang = -2.5; ang <= 2.51; ang += 0.1) {
    const s = omrGrigio(img, sw, sh, ang); let sc = 0;
    for (let y = 0; y < sh; y++) { let r = 0; for (let x = 0; x < sw; x++) r += s[y * sw + x] < thr ? 1 : 0; r /= sw; sc += r * r; }
    if (sc > best[1]) best = [ang, sc];
  }
  if (Math.abs(best[0]) > 0.05) g = omrGrigio(img, w, h, best[0]);
  const a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = g[i] < thr ? 1 : 0;
  const media = (x0, x1) => { const r = new Float32Array(h); for (let y = 0; y < h; y++) { let s = 0; for (let x = x0; x < x1; x++) s += a[y * w + x]; r[y] = s / (x1 - x0); } return r; };
  const picchi = r => { const pk = []; for (let y = 3; y < r.length - 3; y++) if (r[y] >= 0.3 && r[y] >= r[y - 1] && r[y] >= r[y + 1] && r[y] - Math.min(r[y - 3], r[y + 3]) > 0.12) { if (pk.length && y - pk[pk.length - 1] <= 2) { if (r[y] > r[pk[pk.length - 1]]) pk[pk.length - 1] = y; } else pk.push(y); } return pk; };
  const righi = ys => { const out = []; let i = 0; while (i + 4 < ys.length) { const gg = ys.slice(i, i + 5), d = gg.slice(1).map((v, k) => v - gg[k]); const mx = Math.max(...d), mn = Math.min(...d); if (mx < 1.3 * mn + 2 && mn > 5) { out.push([gg[0], gg[4], d.reduce((x, y) => x + y) / 4]); i += 5; } else i++; } return out; };
  let found = [];
  for (const [x0, x1] of [[0, w], [0, w / 3 | 0], [w / 3 | 0, 2 * w / 3 | 0], [2 * w / 3 | 0, w]])
    for (const st of righi(picchi(media(x0, x1)))) if (!found.some(f => st[0] < f[1] + st[2] && st[1] > f[0] - st[2])) found.push(st);
  found.sort((x, y) => x[0] - y[0]);
  if (found.length) { const sp = found.map(f => f[2]).sort((x, y) => x - y), med = sp[sp.length >> 1]; found = found.filter(f => Math.abs(f[2] - med) < med * 0.15); }
  const lineeX = st => { const rows = [0, 1, 2, 3, 4].map(k => Math.round(st[0] + (st[1] - st[0]) * k / 4)); const L = new Float32Array(w);
    rows.forEach(y => { for (let x = 0; x < w; x++) { let m = 0; for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy >= 0 && yy < h && a[yy * w + x]) m = 1; } L[x] += m / rows.length; } }); return L; };
  const x0di = st => { const L = lineeX(st); for (let x = 0; x < w; x++) if (L[x] > 0.8) return x; return 0; };
  const uniti = (s1, s2) => { const x = Math.min(x0di(s1), x0di(s2)), y0 = Math.round(s1[1]) + 2, y1 = Math.round(s2[0]) - 1; if (y1 <= y0) return false;
    let n = 0; for (let y = y0; y < y1; y++) { let any = 0; for (let xx = Math.max(0, x - 5); xx < Math.min(w, x + 4); xx++) if (a[y * w + xx]) { any = 1; break; } n += any; } return n / (y1 - y0) > 0.92; };
  const coppie = st => { const S = []; let i = 0; while (i < st.length) { if (i + 1 < st.length) { const gap = st[i + 1][0] - st[i][1], nxt = i + 2 < st.length ? st[i + 2][0] - st[i + 1][1] : 1e9; if (gap < nxt * 1.05 || i + 2 >= st.length) { S.push([st[i], st[i + 1]]); i += 2; continue; } } S.push([st[i]]); i++; } return S; };
  let G = [];
  if (found.length) { G = [[found[0]]]; for (const s of found.slice(1)) { if (uniti(G[G.length - 1][G[G.length - 1].length - 1], s)) G[G.length - 1].push(s); else G.push([s]); }
    if (G.every(x => x.length === 1) || G.filter(x => x.length === 1).length > G.length >> 1) G = coppie(found); }
  const due = G.filter(x => x.length === 2).map(x => x[1][0] - x[0][0]).sort((x, y) => x - y);
  if (due.length) { const dd = due[due.length >> 1];
    G.forEach((gg, i) => { if (gg.length !== 1) return; const [t, b, spc] = gg[0], nt = i + 1 < G.length ? G[i + 1][0][0] : h, pb = i > 0 ? G[i - 1][G[i - 1].length - 1][1] : 0;
      if (b + dd < nt - 2 * spc) gg.push([t + dd, b + dd, spc]); else if (t - dd > pb + 2 * spc) gg.unshift([t - dd, b - dd, spc]); }); }
  const sistemi = G.map(s => { const L = s.map(lineeX).reduce((x, y) => x.map((v, k) => v + y[k] / s.length)); let x0 = 0, x1 = w - 1;
    const xs = []; for (let x = 0; x < w; x++) if (L[x] > 0.8) xs.push(x); if (xs.length) { x0 = xs[0]; x1 = xs[xs.length - 1]; }
    return { staves: s.map(x => [x[0], x[1]]), sp: s.reduce((t, x) => t + x[2], 0) / s.length, x0, x1 }; });
  if (sistemi.length > 2) { const q = (arr, p) => { const v = arr.slice().sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))]; };
    const m0 = q(sistemi.map(o => o.x0), 0.25), m1 = q(sistemi.map(o => o.x1), 0.75); sistemi.forEach(o => { o.x0 = Math.min(o.x0, m0); o.x1 = Math.max(o.x1, m1); }); }
  // 5.2.3: stanghette di ogni sistema (come barlines() di detect.py), per mettere il cursore sulla battuta giusta
  sistemi.forEach(o => {
    const top = Math.round(o.staves[0][0]), bot = Math.round(o.staves[o.staves.length - 1][1]), hh = bot - top + 1, gr = [];
    if (o.staves.length < 2 || hh < 10) { o.bars = []; return; }
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let y = top; y <= bot; y++) { const i = y * w + x; if (a[i] || (x > 0 && a[i - 1]) || (x < w - 1 && a[i + 1])) n++; }
      if (n / hh > 0.93) { if (gr.length && x - gr[gr.length - 1][1] <= 2) gr[gr.length - 1][1] = x; else gr.push([x, x]); }
    }
    const m = [];
    gr.filter(g => g[1] - g[0] <= o.sp * 0.9).forEach(g => { if (m.length && g[0] - m[m.length - 1][1] < o.sp * 1.3) m[m.length - 1][1] = g[1]; else m.push(g.slice()); });
    o.bars = m.map(g => (g[0] + g[1]) / 2).filter(x => x >= o.x0 - o.sp && x <= o.x1 + o.sp);
  });
  return { g, w, h, sistemi };
}
/* Il sistema come lo vuole TrOMR: 256 × 1280, grigio normalizzato, a sinistra e centrato in altezza. Nei sistemi con più
   di due pentagrammi (canto e pianoforte) si leggono gli ultimi due: il pianoforte. */
function omrTensore(P, si, V) {
  const S = P.sistemi, s = S[si], st = s.staves.length > 2 ? s.staves.slice(-2) : s.staves, sp = s.sp, W = P.w, H = P.h;
  let y0 = Math.max(0, Math.round(st[0][0] - 4 * sp)), y1 = Math.min(H, Math.round(st[st.length - 1][1] + 4 * sp));
  if (si > 0) y0 = Math.max(y0, Math.round((S[si - 1].staves[S[si - 1].staves.length - 1][1] + s.staves[0][0]) / 2));
  if (si < S.length - 1) y1 = Math.min(y1, Math.round((s.staves[s.staves.length - 1][1] + S[si + 1].staves[0][0]) / 2));
  const x0 = Math.max(0, Math.round(s.x0 - 2 * sp)), x1 = Math.min(W, Math.round(s.x1 + 2 * sp)), cw = x1 - x0, ch = y1 - y0;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const id = c.getContext('2d').createImageData(cw, ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = P.g[(y0 + y) * W + x0 + x], k = 4 * (y * cw + x); id.data[k] = id.data[k + 1] = id.data[k + 2] = v; id.data[k + 3] = 255; }
  c.getContext('2d').putImageData(id, 0, 0);
  const TH = V.h, TW = V.w; let nw, nh;
  if (ch / cw > TH / TW) { nw = Math.floor(cw / ch * TH); nh = TH; } else { nw = TW; nh = Math.floor(ch / cw * TW); }
  const d = document.createElement('canvas'); d.width = TW; d.height = TH;
  const g = d.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, TW, TH); g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, Math.floor((TH - nh) / 2), nw, nh);
  const px = g.getImageData(0, 0, TW, TH).data, x = new Float32Array(TW * TH);
  for (let i = 0; i < x.length; i++) x[i] = (px[4 * i] / 255 - V.mean) / V.std;
  return { x, grand: st.length === 2 };
}
/* TrOMR: encoder una volta, poi il decoder un simbolo alla volta (greedy, con la cache delle attenzioni). */
async function omrSistema(M, x) {
  const { V, enc, dec } = M;
  const ctx = (await enc.run({ input: new ort.Tensor('float32', x, [1, 1, V.h, V.w]) })).output;
  const ctxR = new ort.Tensor('float32', ctx.data.slice(0, ctx.dims[2]), [1, 1, ctx.dims[2]]);
  const I = v => new ort.Tensor('int64', BigInt64Array.from([BigInt(v)]), [1, 1]);
  let cache = Array.from({ length: V.depth * 4 }, () => new ort.Tensor('float32', new Float32Array(0), [1, V.heads, 0, V.head_dim]));
  let tok = { rhythms: 1, pitchs: 0, lifts: 0, articulations: 0, slurs: 0 };
  const out = [], am = t => { const d = t.data, n = t.dims[t.dims.length - 1], o = d.length - n; let b = 0; for (let i = 1; i < n; i++) if (d[o + i] > d[o + b]) b = i; return b; };
  for (let s = 0; s < V.max_seq_len; s++) {
    const feeds = { rhythms: I(tok.rhythms), pitchs: I(tok.pitchs), lifts: I(tok.lifts), articulations: I(tok.articulations), slurs: I(tok.slurs), context: s ? ctxR : ctx, cache_len: new ort.Tensor('int64', BigInt64Array.from([BigInt(s)]), [1]) };
    cache.forEach((c, i) => { feeds['cache_in' + i] = c; });
    const o = await dec.run(feeds);
    cache = cache.map((_, i) => o['cache_out' + i]);
    const r = am(o.out_rhythms); if (r === V.eos) break;
    tok = { rhythms: r, pitchs: am(o.out_pitchs), lifts: am(o.out_lifts), articulations: am(o.out_articulations), slurs: am(o.out_slurs) };
    out.push({ rhythm: V.rhythm[r], pitch: V.pitch[tok.pitchs], lift: V.lift[tok.lifts], position: V.position[am(o.out_positions)] });
  }
  return out;
}
/* Simboli di un sistema → battute e note (semiminime). Ogni rigo/voce («upper», «lower», ...) ha il suo cursore;
   «chord» = stessa partenza del simbolo prima; una stanghetta chiude la battuta alla voce più lunga. */
const OMR_STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, OMR_ALT = { '#': 1, '##': 2, b: -1, bb: -2 };
function omrNote(simboli, grand, acc) {
  acc = acc || { note: [], misure: [], fine: 0 };
  let ini = acc.fine, cur = {}, prev = null, unisci = false;
  const chiudi = () => { const L = Math.max(0, ...Object.values(cur)); if (L > 0) { acc.misure.push(ini); ini += L; acc.fine = ini; } cur = {}; prev = null; };
  simboli.forEach(s => {
    const r = s.rhythm || '';
    if (r === 'chord') { unisci = true; return; }
    if (/barline|repeat/i.test(r)) { chiudi(); unisci = false; return; }
    const m = r.match(/^(note|rest)_(\d+)(\.*)(G?)/);
    if (!m) { unisci = false; return; }
    if (!grand && /^lower/.test(s.position)) { unisci = false; return; }
    const v = s.position && s.position !== '.' ? s.position : 'upper';
    const dur = m[4] ? 0 : 4 / Number(m[2]) * (m[3].length === 2 ? 1.75 : m[3].length === 1 ? 1.5 : 1);
    const at = unisci && prev ? prev.at : (cur[v] || 0);
    if (m[1] === 'note' && /^[A-G]\d$/.test(s.pitch)) {
      const midi = 12 * (Number(s.pitch[1]) + 1) + OMR_STEP[s.pitch[0]] + (OMR_ALT[s.lift] || 0);
      if (dur > 0) acc.note.push([ini + at, dur, midi]);
    }
    if (!(unisci && prev)) cur[v] = at + dur; else cur[v] = Math.max(cur[v] || 0, at + dur);
    prev = { at }; unisci = false;
  });
  chiudi();
  return acc;
}
/* Una pagina intera → partitura della pagina (o null se non ci sono sistemi). fermati() = true per sospendere. */
async function omrLeggiPagina(img, fermati) {
  const M = await omrCarica(), P = omrPagina(img);
  if (!P.sistemi.length) return null;
  const acc = { note: [], misure: [], fine: 0 }, geo = [];
  for (let i = 0; i < P.sistemi.length; i++) {
    while (fermati && fermati()) await new Promise(r => setTimeout(r, 1000));
    const t = omrTensore(P, i, M.V), prima = acc.misure.length;
    omrNote(await omrSistema(M, t.x), t.grand, acc);
    // le battute di questo sistema sulla pagina: dalle stanghette se sono quante servono, se no in parti uguali
    const o = P.sistemi[i], k = acc.misure.length - prima, r3 = x => Math.round(x * 1e4) / 1e4;
    const xs = o.bars.length === k + 1 ? o.bars : Array.from({ length: k + 1 }, (_, j) => o.x0 + (o.x1 - o.x0) * j / Math.max(1, k));
    const y0 = (o.staves[0][0] - 2 * o.sp) / P.h, y1 = (o.staves[o.staves.length - 1][1] + 2 * o.sp) / P.h;
    for (let j = 0; j < k; j++) geo.push([0, r3(y0), r3(y1), r3(xs[j] / P.w), r3(xs[j + 1] / P.w)]);
    await new Promise(r => setTimeout(r, 0));
  }
  if (!acc.misure.length) return null;
  return { note: acc.note, misure: acc.misure, numeri: acc.misure.map((_, k) => String(k + 1)), pagine: [0], tempo: 100, fine: acc.fine, geo };
}

/* ---------- conversione in sottofondo degli spartiti caricati ---------- */
let omrCoda = [], omrVa = false;
function lgConvertiPoi(id) { if (!OMR_C) return; if (!omrCoda.includes(id)) omrCoda.push(id); omrGira(); }
async function omrGira() {
  if (omrVa) return; omrVa = true;
  try {
    while (omrCoda.length) {
      const id = omrCoda[0], m = await lgGet('spartiti', id);
      if (!m || (m.conv && m.conv.fatte >= m.n)) { omrCoda.shift(); continue; }
      const x = (await lgGet('note', id)) || {};
      if (x.tipo === 'prova') { omrCoda.shift(); continue; }   // c'è già la tua prova: la tengo
      const pag = x.tipo === 'note' && Array.isArray(x.pagine) ? x.pagine : [];
      m.conv = m.conv || { fatte: 0 };
      for (let p = m.conv.fatte; p < m.n; p++) {
        const bl = await lgGet('pagine', id + '/' + p); let Pp = null;
        if (bl) {
          const url = URL.createObjectURL(bl);
          try { const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
            Pp = await omrLeggiPagina(img, () => !!(LG && LG.ascolto)); }
          catch (e) { m.conv.errore = String(e && e.message || e); }
          finally { URL.revokeObjectURL(url); }
        }
        if (m.conv.errore) break;
        pag[p] = Pp ? GPM.compatta(Pp) : null;
        const tutte = pag.slice(0, p + 1).map(q => q ? lgEspandi(q) : null);
        const U = GPM.unisciPagine(tutte.concat(Array(m.n - p - 1).fill(null)));
        await lgPut('note', id, { tipo: 'note', pagine: pag, P: GPM.compatta(U), tempo: x.tempo || null });
        m.conv.fatte = p + 1; m.note = 'note';
        if (await lgGet('spartiti', id)) await lgPut('spartiti', id, m); else break;
        omrAvvisa(id, m);
      }
      if (m.conv.errore && await lgGet('spartiti', id)) await lgPut('spartiti', id, m);
      omrCoda.shift();
    }
  } finally { omrVa = false; }
}
/* aggiorna la schermata aperta: elenco o leggio dello stesso spartito */
function omrAvvisa(id, m) {
  if (location.hash === '#leggio') { const el = document.querySelector(`[data-lg="${CSS.escape(id)}"] .fmeta`); if (el) el.textContent = `${m.n} ${m.n === 1 ? 'pagina' : 'pagine'} · ${lgStatoNote(m)}`; }
  if (LG && LG.id === id && !LG.ascolto) lgNote(LG.sp).then(r => { if (LG && LG.id === id) { LG.rif = r; LG.conv = m.conv; lgStato(); if (!lgConv()) lgSempre(); } });
}
/* all'apertura della sezione: riprende le conversioni lasciate a metà (app chiusa) */
async function omrRiprendi() {
  if (!OMR_C) return;
  (await lgAll('spartiti')).forEach(m => { if (m.note !== 'prova' && (!m.conv || (m.conv.fatte < m.n && !m.conv.errore))) lgConvertiPoi(m.id); });
}
