/* ================= 5.3: GIRA PAGINE, MOTORE D'ASCOLTO =================
   Rifatto nella 5.3 dopo la prova su registrazioni vere (tests/girapagine/reale, DIAGNOSI.md; SPEC § 28.2). Dipende solo da
   GP_RETE (61-girapagine-rete.js), non dal resto dell'app.
   1. ESTRATTORE: campioni -> 24 kHz circa -> due FFT (4096 per i bassi, 2048 per il resto) ogni 1024 campioni (43 ms) ->
      192 bande a quarto di tono (La0-Fa8... mezzo semitono ciascuna), livello normalizzato sul picco recente.
   2. RILEVATORE D'ATTACCHI: piccola rete (GP_RETE, circa 14 mila pesi, addestrata su MAESTRO) che per ognuno degli 88 tasti
      guarda la fondamentale e gli armonici in 5 fotogrammi e dice quanto è probabile che la nota COMINCI adesso (y) e che stia
      suonando (a). Uguale per tutti i tasti, quindi leggera: meno di 1 milione di prodotti a fotogramma.
   3. INSEGUITORE: modello a stati nascosti su (posizione nella partitura × tempo). A ogni fotogramma tiene la probabilità di
      TUTTE le posizioni a 14 tempi (da 0,17 a 3,1 volte quello scritto), con una piccola probabilità di saltare (indietro di
      poche battute, all'inizio di una battuta qualsiasi). La fiducia è la probabilità vera intorno al punto mostrato. */
const GPM = (function () {
  const FPS_RIF = 23.4, NB = 192, MIDI0 = 21, NP = 88;

  /* ---------- FFT reale (tabelle precalcolate) ---------- */
  function creaFFT(n) {
    const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint16Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    const lg = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < lg; b++) if (i & (1 << b)) r |= 1 << (lg - 1 - b); rev[i] = r; }
    return function (re, im) {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let len = 2; len <= n; len <<= 1) {
        const h = len >> 1, st = n / len;
        for (let i = 0; i < n; i += len) for (let k = 0, t = 0; k < h; k++, t += st) {
          const a = i + k, b = a + h, xr = re[b] * cos[t] - im[b] * sin[t], xi = re[b] * sin[t] + im[b] * cos[t];
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    };
  }

  /* ---------- estrattore ---------- */
  const NL = 4096, NS = 2048, HOP = 1024, TAGLIO = 100;   // banda TAGLIO (midi 71) e oltre: finestra corta
  function banchi(sr) {   // per ogni banda: indici e pesi sui bin della FFT (triangoli larghi 1 semitono, almeno 1 bin)
    const out = [];
    for (let b = 0; b < NB; b++) {
      const m = MIDI0 + b / 2, f = 440 * Math.pow(2, (m - 69) / 12), N = b < TAGLIO ? NL : NS, df = sr / N;
      const w = Math.max(f * (Math.pow(2, 0.6 / 12) - 1), 0.9 * df), k0 = Math.max(1, Math.ceil((f - w) / df)), k1 = Math.min(N / 2 - 1, Math.floor((f + w) / df));
      const p = []; let s = 0; for (let k = k0; k <= k1; k++) { const v = 1 - Math.abs(k * df - f) / w; if (v > 0) { p.push([k, v]); s += v; } }
      if (!p.length && f < sr / 2) { p.push([Math.round(f / df), 1]); s = 1; }
      out.push({ k: Uint16Array.from(p.map(x => x[0])), w: Float32Array.from(p.map(x => x[1] / s * (N === NL ? 1 : 2))) });
    }
    return out;
  }
  function spettrografo(srIn) {
    const dec = srIn > 32000 ? 2 : 1, sr = srIn / dec, fl = creaFFT(NL), fs = creaFFT(NS), banda = banchi(sr);
    const wl = new Float32Array(NL), ws = new Float32Array(NS);
    for (let i = 0; i < NL; i++) wl[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NL);
    for (let i = 0; i < NS; i++) ws[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NS);
    // decimazione 2:1 con FIR a 31 coefficienti (Hann-sinc, taglio 0,45 della nuova frequenza)
    const L = 31, h = new Float32Array(L); { let s = 0; for (let i = 0; i < L; i++) { const x = i - 15, c = 0.45; h[i] = (x === 0 ? c : Math.sin(Math.PI * c * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos(Math.PI * x / 16)); s += h[i]; } for (let i = 0; i < L; i++) h[i] /= s; }
    const coda = new Float32Array(L); let ci = 0, fase = 0;
    const buf = new Float32Array(NL); let fill = NL - HOP;   // il primo fotogramma esce dopo un solo passo (zeri davanti)
    const rl = new Float32Array(NL), il = new Float32Array(NL), rs = new Float32Array(NS), is = new Float32Array(NS), ml = new Float32Array(NL / 2), ms = new Float32Array(NS / 2);
    let picco = 1e-4;
    function fot() {
      let e = 0;
      for (let i = 0; i < NL; i++) { rl[i] = buf[i] * wl[i]; il[i] = 0; }
      for (let i = 0; i < NS; i++) { const x = buf[i + NL / 2 - NS / 2]; e += x * x; rs[i] = x * ws[i]; is[i] = 0; }
      fl(rl, il); fs(rs, is);
      for (let k = 1; k < NL / 2; k++) ml[k] = Math.sqrt(rl[k] * rl[k] + il[k] * il[k]) / (NL / 2);
      for (let k = 1; k < NS / 2; k++) ms[k] = Math.sqrt(rs[k] * rs[k] + is[k] * is[k]) / (NL / 2);
      const x = new Float32Array(NB); let mx = 0;
      for (let b = 0; b < NB; b++) { const B = banda[b], M = b < TAGLIO ? ml : ms; let s = 0; for (let i = 0; i < B.k.length; i++) s += B.w[i] * M[B.k[i]]; x[b] = s; if (s > mx) mx = s; }
      picco = Math.max(1e-4, picco * 0.997, mx);
      for (let b = 0; b < NB; b++) x[b] = Math.log1p(1000 * x[b] / picco) / 6.9;   // 0..1, dinamica 60 dB sotto il picco recente
      return { x, db: 10 * Math.log10(e / NS + 1e-12) };
    }
    return {
      N: HOP * dec, H: HOP * dec, fps: sr / HOP,
      push(y) {
        const out = [];
        for (let i = 0; i < y.length; i++) {
          let v = y[i];
          if (dec === 2) {
            coda[ci] = v; ci = (ci + 1) % L; fase ^= 1; if (fase) continue;
            v = 0; for (let j = 0, q = ci; j < L; j++) { v += h[j] * coda[q]; if (++q === L) q = 0; }
          }
          buf[fill++] = v;
          if (fill === NL) { out.push(fot()); buf.copyWithin(0, HOP); fill = NL - HOP; }
        }
        return out;
      }
    };
  }
  /* ---------- rilevatore d'attacchi ---------- */
  function decodifica(s) {   // base64 -> int16 (senza atob: gira anche in Node)
    const T = new Uint8Array(128); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { T[c.charCodeAt(0)] = i; });
    const n = s.length / 4 * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0), u = new Uint8Array(n + 3);
    for (let i = 0, o = 0; i < s.length; i += 4) { const v = T[s.charCodeAt(i)] << 18 | T[s.charCodeAt(i + 1)] << 12 | T[s.charCodeAt(i + 2)] << 6 | T[s.charCodeAt(i + 3)]; u[o++] = v >> 16; u[o++] = v >> 8 & 255; u[o++] = v & 255; }
    return new Int16Array(u.buffer, 0, n >> 1);
  }
  let reteP = null;
  function rete() {
    if (reteP) return reteP;
    const J = GP_RETE, D = decodifica(J.dati), W = {};
    for (const k in J.pesi) { const [o, forma, s] = J.pesi[k], n = forma.reduce((a, b) => a * b, 1), v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = D[o + i] * s; W[k] = v; }
    const trasp = (v, r, c) => { const t = new Float32Array(v.length); for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) t[j * r + i] = v[i * c + j]; return t; };
    const H1 = J.pesi['l1.weight'][1][0], I1 = J.pesi['l1.weight'][1][1], C2 = J.pesi['p1.weight'][1][0], H2 = J.pesi['l2.weight'][1][0], I2 = J.pesi['l2.weight'][1][1];
    const w1 = trasp(W['l1.weight'], H1, I1), w2 = trasp(W['l2.weight'], H2, I2), b1 = W.b1, l1b = W['l1.bias'], p1 = W['p1.weight'], p1b = W['p1.bias'], l2b = W['l2.bias'], l3 = W['l3.weight'], l3b = W['l3.bias'], b3 = W.b3;
    const nO = J.off1.length, nT = J.tau.length, O1 = J.off1, O2 = J.off2, h1 = new Float32Array(H1), h2 = new Float32Array(H2), C = new Float32Array(NP * C2);
    // X = 5 spettri (dal più vecchio); restituisce logit di attacco e di nota tenuta per 88 tasti, riferiti allo spettro di mezzo
    function calcola(X) {
      for (let p = 0; p < NP; p++) {
        for (let h = 0; h < H1; h++) h1[h] = l1b[h] + b1[p * H1 + h];
        for (let t = 0; t < nT; t++) { const x = X[t]; for (let o = 0; o < nO; o++) { const b = 2 * p + O1[o]; if (b < 0 || b >= NB) continue; const v = x[b]; if (v < 0.01) continue; const q = (t * nO + o) * H1; for (let h = 0; h < H1; h++) h1[h] += v * w1[q + h]; } }
        for (let c = 0; c < C2; c++) { let s = p1b[c]; for (let h = 0; h < H1; h++) if (h1[h] > 0) s += h1[h] * p1[c * H1 + h]; C[p * C2 + c] = s > 0 ? s : 0; }
      }
      const y = new Float32Array(NP), a = new Float32Array(NP);
      for (let p = 0; p < NP; p++) {
        for (let h = 0; h < H2; h++) h2[h] = l2b[h];
        for (let o = 0; o < O2.length; o++) { const r = p + O2[o]; if (r < 0 || r >= NP) continue; for (let c = 0; c < C2; c++) { const v = C[r * C2 + c]; if (v === 0) continue; const q = (o * C2 + c) * H2; for (let h = 0; h < H2; h++) h2[h] += v * w2[q + h]; } }
        let s0 = l3b[0] + b3[2 * p], s1 = l3b[1] + b3[2 * p + 1]; for (let h = 0; h < H2; h++) if (h2[h] > 0) { s0 += h2[h] * l3[h]; s1 += h2[h] * l3[H2 + h]; }
        y[p] = s0; a[p] = s1;
      }
      return { y, a };
    }
    return (reteP = { calcola });
  }

  /* Estrattore: campioni (Float32Array di qualsiasi lunghezza) -> fotogrammi { y, a, db, muto, n }.
     y[88] = logit «la nota comincia», a[88] = logit «la nota suona», n = numero progressivo (anche i muti contano). */
  function estrattore(sr) {
    const S = spettrografo(sr), R = rete(), coda = []; let pavimento = -42, n = 0;
    return {
      N: S.N, H: S.H, fps: S.fps,
      push(x) {
        const out = [];
        for (const s of S.push(x)) {
          coda.push(s); if (coda.length > 5) coda.shift(); if (coda.length < 5) continue;
          const db = coda[2].db;
          if (db > -85) pavimento = Math.min(pavimento + 0.003, db, -42);   // rumore della stanza: il minimo visto finora, che risale piano (4 dB al minuto). Fino alla 5.2.5 partiva da -70 dB: con un fruscio più forte
          // per minuti nessuna pausa era una pausa. Gli zeri digitali con cui può partire il microfono non contano
          const muto = db < Math.max(-75, pavimento + 6), f = muto ? { y: null, a: null } : R.calcola(coda.map(c => c.x));
          f.db = db; f.muto = muto; f.n = n++; out.push(f);
        }
        return out;
      }
    };
  }

  /* ---------- riferimento ----------
     Riferimento = elenco sparso: per ogni fotogramma j le note che ci si aspetta che comincino (con probabilità e, quantizzata
     in LIV livelli) e quelle che suonano. .length = numero di fotogrammi (come l'array di 5.2). */
  const LIV = 16;
  function sparso(N, att, ten) {   // att, ten: Map j*88+p -> valore 0..1
    const fa = m => { const c = new Int32Array(N + 1); for (const k of m.keys()) c[Math.floor(k / NP) + 1]++; for (let j = 0; j < N; j++) c[j + 1] += c[j]; const v = new Uint16Array(m.size), q = c.slice(); for (const [k, e] of m) { const j = Math.floor(k / NP); v[q[j]++] = Math.max(1, Math.min(LIV - 1, Math.round(e * (LIV - 1)))) * NP + k % NP; } return { i: c, v }; };
    return { length: N, att: fa(att), ten: fa(ten) };
  }
  function rifDaNote(P, fps, opz) {
    opz = opz || {};
    const qpm = opz.tempo || P.tempo || 100, sq = 60 / qpm, SIG = opz.sigma || 1.0;
    const nF = Math.ceil((P.fine * sq + 1) * fps), suona = new Uint8Array(nF);
    P.note.forEach(([on, du]) => { const f0 = Math.max(0, Math.floor(on * sq * fps) - 1), f1 = Math.min(nF - 1, Math.ceil(Math.max((on + du) * sq, on * sq + 0.2) * fps) + 3); for (let f = f0; f <= f1; f++) suona[f] = 1; });
    const map = new Int32Array(nF).fill(-1); let N = 0;
    for (let f = 0; f < nF; f++) if (suona[f]) map[f] = N++;      // pause scritte oltre 3 fotogrammi: tolte (dal vivo il silenzio non arriva)
    const att = new Map(), ten = new Map();
    P.note.forEach(([on, du, p]) => {
      p -= 21; if (p < 0 || p >= NP) return;
      const c = on * sq * fps, r = Math.ceil(2.2 * SIG);
      for (let f = Math.max(0, Math.floor(c) - r); f <= Math.min(nF - 1, Math.floor(c) + r); f++) { const j = map[f]; if (j < 0) continue; const e = Math.exp(-0.5 * ((f + 0.5 - c) / SIG) ** 2); if (e < 0.08) continue; const k = j * NP + p; if (e > (att.get(k) || 0)) att.set(k, e); }
      const f1 = Math.min(nF - 1, Math.max(c + 1, (on + du) * sq * fps));
      for (let f = Math.floor(c) + 1; f <= f1; f++) { const j = map[f]; if (j < 0) continue; const e = Math.exp(-(f - c) / fps / 1.5), k = j * NP + p; if (e < 0.1) break; if (e > (ten.get(k) || 0)) ten.set(k, e); }
    });
    const fDi = q => { let f = Math.max(0, Math.min(nF - 1, Math.round(q * sq * fps))); while (f < nF - 1 && map[f] < 0) f++; return Math.max(0, map[f]); };
    const frames = sparso(N, att, ten);
    frames.battute = Int32Array.from(P.misure.map(fDi));          // punti di ripartenza privilegiati
    const giri = P.pagine.slice(1).map((m, k) => ({ p: k + 1, f: fDi(P.misure[m]) }));
    return { frames, giri, fDi, nPagine: P.pagine.length };
  }
  /* Riferimento da una prova registrata: fino a 10 attacchi per fotogramma. 20 byte a fotogramma: tasto+1 (0 = niente), probabilità. */
  function impacchetta(fr) {
    const out = new Uint8Array(fr.length * 20);
    fr.forEach((f, j) => { const L = []; for (let p = 0; p < NP; p++) { const e = 1 / (1 + Math.exp(-f.y[p] - 1)); if (e > 0.15) L.push([e, p]); } L.sort((a, b) => b[0] - a[0]); L.slice(0, 10).forEach(([e, p], i) => { out[j * 20 + 2 * i] = p + 1; out[j * 20 + 2 * i + 1] = Math.round(255 * e); }); });
    return out;
  }
  function spacchetta(u8) {
    const N = Math.floor(u8.length / 20), att = new Map();
    for (let j = 0; j < N; j++) for (let i = 0; i < 10; i++) { const p = u8[j * 20 + 2 * i]; if (!p) break; for (let d = -1; d <= 1; d++) { const q = j + d; if (q < 0 || q >= N) continue; const e = u8[j * 20 + 2 * i + 1] / 255 * (d ? 0.6 : 1), k = q * NP + p - 1; if (e > (att.get(k) || 0)) att.set(k, e); } }
    return sparso(N, att, new Map());
  }

  /* ---------- inseguitore ----------
     Stati: posizione j × tempo k. Ogni fotogramma: cambio di tempo, avanzamento (arrotondato a caso in media esatta), salti,
     poi verosimiglianza degli attacchi. Tutto in probabilità normalizzate (somma 1).
     Due modi (5.3.1, «aderenza»):
     - cerca: può essere ovunque, più probabile nella pagina aperta. Solo su richiesta (tasto in basso). Appena un punto è
       nettamente il più probabile si aggancia e passa a «segue»;
     - segue: nessun salto. Le probabilità restano in una finestra attorno al punto e il cursore va solo avanti: ha una sua velocità,
       quella con cui stai suonando, e rallenta o accelera per riallinearsi a quello che sente. Se non riconosce le note
       prosegue al tuo tempo.
     Passaggio (5.4.0, dai circuiti): se si sa quale frammento stai studiando, passaggio(da, a) cerca solo lì e intorno (due battute), con
     più peso all'inizio. Mentre segue tiene accanto una seconda ipotesi, «hai ricominciato»: un modello uguale, limitato al
     frammento, il cui peso Q è relativo a quello di «vai avanti». Quando pesa nettamente di più, e solo allora, il punto torna indietro. */
  function filo(rif, opz) {
    opz = opz || {};
    const N = rif.length, fps = opz.fps || FPS_RIF, o = Object.assign({}, INS, opz), oF = Object.assign({}, o, INS.nelFrammento, opz.nelFrammento), oo = () => zona ? oF : o;
    const K = o.nTempi, vel = new Float32Array(K); for (let k = 0; k < K; k++) vel[k] = o.velMin * Math.pow(o.velPasso, k);
    let A = new Float32Array(N * K), B = new Float32Array(N * K);
    const marg = new Float32Array(N), LL = new Float32Array(N), cum = new Float64Array(N + 1), mk = new Float32Array(K), prT = new Float32Array(K), pf = new Float32Array(K), vic = new Float32Array(N), mix = new Float32Array(N);
    { let s = 0; for (let k = 0; k < K; k++) { prT[k] = Math.exp(-0.5 * Math.pow(Math.log(vel[k] / o.velMedia) / o.velSigma, 2)); s += prT[k]; } for (let k = 0; k < K; k++) prT[k] /= s; }
    // dove si può cominciare: metà del peso su tutti i fotogrammi, metà sugli inizi di battuta
    const rho = new Float32Array(N).fill((rif.battute && rif.battute.length ? 1 - o.pesoBattute : 1) / N), bt = rif.battute || [];
    for (let i = 0; i < bt.length; i++) rho[Math.min(N - 1, bt[i])] += o.pesoBattute / bt.length;
    const gA = new Float32Array(LIV * NP), gT = new Float32Array(LIV * NP), W = Math.round(o.finestra * fps);
    let evid = 0, modo = 'cerca', pos = 0, n = 0, fiducia = 0, r = 1, lo = 0, hi = N, agg = 0, stima = 0, pa = 0, pz = N;
    let zona = null, riprese = 0, c = 0, v = 0, lr = 0, insiste = 0, cred = 0, qPrec = 0, nMuti = 0, stallo = 0, ultAtt = 0, attivo = true; const storia = new Float32Array(Math.round(2 * fps));   // cursore: punto, velocità (fotogrammi del riferimento per fotogramma suonato), logaritmo del tempo di fondo
    /* cerca da capo: «da»-«a» è la pagina aperta (quotaPagina del peso, uniforme), il resto ovunque. «qui»: il punto più probabile
       (se manca, l'inizio della pagina) */
    function cerca(da, a, qui) {
      zona = null;
      da = Math.max(0, Math.min(N - 1, Math.round(da || 0))); a = Math.max(da + 1, Math.min(N, Math.round(a != null ? a : da + o.pagina * fps)));
      const q = qui != null && qui >= da && qui < a ? Math.round(qui) : da;
      let s = 0; for (let j = da; j < a; j++) s += rho[j];
      for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) A[k * N + j] = prT[k] * rho[j] * (1 - o.quotaPagina + (j >= da && j < a ? (o.quotaPagina - o.quotaInizio) / s : 0) + (j === q ? o.quotaInizio / rho[j] : 0));
      pa = da; pz = a; modo = 'cerca'; pos = q; n = 0; fiducia = 0; agg = 0; lo = 0; hi = N; r = 1;
    }
    /* frammento noto, in fotogrammi del riferimento (a = fine esclusa): cerca lì, e poi si accorge da solo delle ripartenze. Senza argomenti: non c'è più */
    function passaggio(da, a) {
      zona = null; if (da == null || !isFinite(da)) return;
      da = Math.max(0, Math.min(N - 2, Math.round(da))); a = a != null && isFinite(a) ? Math.max(da + 1, Math.min(N, Math.round(a))) : Math.min(N, Math.round(da + o.pagina * fps));
      let i0 = 0, i1; while (i0 + 1 < bt.length && bt[i0 + 1] <= da) i0++; for (i1 = i0; i1 < bt.length && bt[i1] < a;) i1++;
      const p0 = bt.length ? Math.min(da, bt[Math.max(0, i0 - 2)]) : Math.max(0, Math.round(da - 4 * fps)), p1 = bt.length ? (i1 + 2 < bt.length ? Math.max(a, bt[i1 + 2]) : N) : Math.min(N, Math.round(a + 4 * fps));
      // da dove si ricomincia: di solito dall'inizio, a volte una o due battute prima, o da una battuta in mezzo, o da un punto qualsiasi
      const R = new Float32Array(N), L = [], m = p1 - p0; for (let j = p0; j < p1; j++) R[j] = o.pOvunque / m; R[da] += o.pInizio;
      for (let i = 0; i < bt.length; i++) if (bt[i] >= p0 && bt[i] < a && bt[i] !== da) L.push(bt[i]);
      const prima = L.filter(j => j < da).length; for (const j of L) R[j] += j < da ? o.pPrima / prima : o.pDentro / (L.length - prima);
      let s = 0; for (let j = p0; j < p1; j++) s += R[j]; for (let j = p0; j < p1; j++) R[j] /= s;
      zona = { da, a, p0, p1, m, R, Q: new Float32Array(m * K), S: new Float32Array(m * K), g: new Float32Array(m), conta: 0, ult: 0, muti: 0, ultV: -1e9, vivo: false, dopo: -1, ca: -1e9, fermo: false };
      A.fill(0); for (let k = 0; k < K; k++) for (let j = p0; j < p1; j++) A[k * N + j] = prT[k] * R[j];
      pa = p0; pz = p1; modo = 'cerca'; pos = da; n = 0; fiducia = 0; agg = 0; lo = p0; hi = p1; r = 1; nMuti = 0;
    }
    /* «hai ricominciato»: evA = logaritmo della probabilità di quello che ha appena sentito se vai avanti */
    function riparte(f, evA) {
      const z = zona, { p0, p1, m, R, Q, S, g } = z, { i: ia, v: va } = rif.att, { i: it, v: vt } = rif.ten; let mx = -1e9, att = false;
      for (let p = 0; p < NP; p++) if (f.y[p] > 0) { att = true; break; }
      for (let j = p0; j < p1; j++) { let s = 0; for (let i = ia[j], e = ia[j + 1]; i < e; i++) s += gA[va[i]]; for (let i = it[j], e = it[j + 1]; i < e; i++) s += gT[vt[i]]; g[j - p0] = s; if (s > mx) mx = s; }
      for (let j = 0; j < m; j++) g[j] = Math.exp(Math.max(-25, g[j] - mx));
      // quanto è probabile a priori: pochissimo mentre suoni di fila, di più alla fine del frammento, dopo un vuoto (niente attacchi) e soprattutto
      // dopo un silenzio. Oltre la fine del frammento stai proseguendo: solo dopo un silenzio. In avanti (da una battuta in mezzo) solo dopo un vuoto
      z.ult++; const oltre = c >= z.p1; let h = oltre ? 0 : c >= z.a - o.pFine * fps ? o.rFine : o.rSuona, vuoto = false;
      if (att) { if (z.muti > o.rMuto * fps) { h += o.rPausa * Math.min(1, z.muti / (o.rPieno * fps)) * (oltre ? o.rFuori : 1); vuoto = true; } else if (z.ult > o.rVuoto * fps && !oltre) { h += o.rAttacchi; vuoto = true; } else if (z.ult > o.rQuiete * fps) { h += o.rPausa * o.rFuori; vuoto = true; } z.ult = 0; z.muti = 0; z.ca = c; }
      // oltre la fine e il cursore non cammina più (o è in fondo al brano): le note non sono quelle di dopo, quindi può darsi che tu stia ripetendo
      if (oltre && (stallo > o.rBloccato * fps || c >= N - 2)) { h += o.rFine; z.ultV = n; }
      if (oltre && !vuoto && n - z.ultV > 6 * fps) { if (z.vivo) { Q.fill(0); z.vivo = false; z.conta = 0; } return false; }
      if (vuoto) z.ultV = n; z.vivo = true;
      let q0 = 0; for (let k = 0; k < K; k++) q0 += pf[k] = Math.exp(-0.5 * Math.pow((Math.log(vel[k]) - lr) / o.rTempo, 2)); for (let k = 0; k < K; k++) pf[k] = o.rNoto * pf[k] / q0 + (1 - o.rNoto) * prT[k];
      let tot = 0; const ct = o.cambioTempo, fe = o.fermo, sc = Math.exp(Math.max(-60, Math.min(60, mx - evA))), v0 = Math.max(0, Math.round(c - o.rVicino * fps) - p0), v1 = Math.min(m, Math.round(c + o.rVicino * fps) - p0);
      const dp = z.dopo >= p0 && z.dopo < p1 && vuoto ? z.dopo - p0 : -1;   // dopo il ritorno all'inizio può anche darsi che tu prosegua da dov'eri
      for (let k = 0; k < K; k++) {
        const o0 = k * m, su = k + 1 < K ? m : 0, giu = k > 0 ? -m : 0, hk = h * pf[k];
        for (let j = 0, i = o0; j < m; j++, i++) S[i] = (1 - 2 * ct) * Q[i] + ct * (Q[i + su] + Q[i + giu]) + (j < v0 || vuoto ? hk * R[p0 + j] : 0); if (dp >= 0) S[o0 + dp] += 0.3 * hk;
      }
      const M = z.M || (z.M = new Float32Array(m)); M.fill(0);
      for (let k = 0; k < K; k++) {
        const o0 = k * m, vk = vel[k], f0 = Math.floor(vk), w1 = (vk - f0) * (1 - fe), w0 = (1 - vk + f0) * (1 - fe);
        for (let j = 0; j < m; j++) { const i = o0 + j; if (j >= v0 && j < v1) { Q[i] = 0; continue; } let x = fe * S[i]; if (j >= f0) x += w0 * S[i - f0]; if (j > f0) x += w1 * S[i - f0 - 1]; x *= g[j] * sc; Q[i] = x < 1e-20 ? 0 : x; tot += Q[i]; M[j] += Q[i]; }
      }
      if (!(tot < 1e6)) { const q = tot === Infinity || tot !== tot ? 0 : 1e6 / tot; for (let i = 0; i < Q.length; i++) Q[i] *= q; for (let j = 0; j < m; j++) M[j] *= q; tot = q ? 1e6 : 0; }
      if (!(tot > 1)) { z.conta = 0; return false; }
      let s = 0, mg = -1, gl = 0; const w = 2 * W + 1; for (let j = 0; j < m; j++) { s += M[j]; if (j >= w) s -= M[j - w]; if (s > mg) { mg = s; gl = j; } }
      const via = c >= z.a + o.rVia * fps * Math.max(1, Math.exp(lr));   // sei oltre la fine da un po': quasi certo che stai proseguendo, ci vogliono prove più forti
      z.conta = mg / (1 + tot) > (via ? o.rSogliaVia : o.rSoglia) ? z.conta + 1 : 0; if (z.conta < (via ? o.rConfVia : o.rConf) * fps) return false;
      const a0 = Math.max(0, gl - w + 1); let sp = 0, sv = 0, sm = 0; for (let k = 0; k < K; k++) for (let j = a0; j <= gl; j++) { const q = Q[k * m + j]; sm += q; sp += q * j; sv += q * Math.log(vel[k]); }
      // si riparte da lì: la seconda ipotesi diventa quella che si segue, e quella di prima passa in seconda (se era uno sbaglio, si torna indietro)
      for (let k = 0; k < K; k++) { const x = k * N + p0, y = k * m; for (let j = 0; j < m; j++) { const u = p0 + j, q = u >= lo && u < hi ? A[x + j] : 0; S[y + j] = Q[y + j] + q; } for (let u = lo; u < hi; u++) A[k * N + u] = 0; for (let j = 0; j < m; j++) A[x + j] = S[y + j] / (1 + tot); }
      r = Math.exp(sv / sm); stima = p0 + sp / sm; fiducia = mg / (1 + tot); lo = p0; hi = p1; riprese++; tieni(Math.round(stima)); return true;
    }
    /* si aggancia in j; quello che resta altrove nel frammento diventa la seconda ipotesi */
    function tieni(j) {
      const { p0, p1, m, Q } = zona, w = Math.round(o.rVicino * fps), a = Math.max(p0, j - w), b = Math.min(p1, j + w + 1); let s = 0;
      for (let k = 0; k < K; k++) for (let i = k * N + a, e = k * N + b; i < e; i++) s += A[i]; if (!(s > 0)) s = 1;
      for (let k = 0; k < K; k++) { const x = k * N + p0, y = k * m; for (let u = 0; u < m; u++) { const f = u + p0 < a || u + p0 >= b; Q[y + u] = f ? A[x + u] / s : 0; if (f) A[x + u] = 0; else A[x + u] /= s; } }
      zona.conta = 0; zona.dopo = -1; zona.vivo = true; zona.ultV = n; cred = 0; insiste = 0; aggancia(j, p0, p1);
    }
    /* fermo alla fine del frammento: il cursore torna all'inizio, pronto per la ripetizione */
    function pronto() {
      const z = zona, d = pos; for (let k = 0; k < K; k++) for (let j = lo; j < hi; j++) A[k * N + j] = 0;
      let s = 0; for (let j = z.p0; j < z.p1; j++) { const x = (j - z.da) / (0.3 * fps); s += marg[j] = Math.exp(-0.5 * x * x); }
      for (let k = 0; k < K; k++) for (let j = z.p0; j < z.p1; j++) A[k * N + j] = prT[k] * marg[j] / s;
      r = Math.exp(lr); lo = z.p0; hi = z.p1; riprese++; tieni(z.da); v = 0; stima = z.da; z.dopo = d; z.fermo = true; z.n0 = n; z.muti = Math.round(o.rPieno * fps);
    }
    /* segue da un punto noto, senza cercare */
    function segui(da, r0) { cerca(da); if (r0) { r = r0; let q = 0; for (let k = 0; k < K; k++) q += pf[k] = Math.exp(-0.5 * Math.pow((Math.log(vel[k]) - Math.log(r0)) / o.tempoSigma, 2)); for (let k = 0; k < K; k++) pf[k] /= q; } else pf.set(prT); let s = 0; for (let j = 0; j < N; j++) { const d = (j - da) / (0.3 * fps); marg[j] = Math.abs(d) < 5 ? Math.exp(-0.5 * d * d) : 0; s += marg[j]; } for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) A[k * N + j] = pf[k] * marg[j] / s; aggancia(pos); if (r0) n = 1; }
    function aggancia(j, a, b) { modo = 'segue'; pos = j; c = j; lr = Math.log(r); v = r; stallo = 0; for (let i = 0; i < storia.length; i++) storia[i] = j - (storia.length - i) * r; lo = a || 0; hi = b || N; banda(j); }
    /* la stima è giusta e il cursore è lontano: ci va subito, al tempo con cui stai suonando */
    function vai(r0) { c = stima; pos = Math.round(c); lr = Math.log(r0); r = v = r0; stallo = insiste = 0; for (let i = 0; i < storia.length; i++) storia[(n + 1 + i) % storia.length] = c - (storia.length - i) * r0; qPrec = stima; }
    /* la finestra in cui può essere mentre segue: si sposta solo in avanti */
    function banda(q) {
      const a = Math.max(lo, Math.min(N - 1, Math.floor((stallo > 2 * o.stallo * fps ? c : Math.min(c, q)) - (zona ? o.pIndietro : o.indietro) * fps))), b = Math.min(N, Math.max(hi < N ? hi : 0, a + 1, Math.ceil(Math.max(c, q) + oo().avanti * fps)));
      let s = 0;
      for (let k = 0; k < K; k++) { const i = k * N; for (let j = lo; j < a; j++) A[i + j] = 0; for (let j = b; j < hi; j++) A[i + j] = 0; for (let j = a; j < b; j++) s += A[i + j]; }
      lo = a; hi = b;
      if (!(s > 0)) for (let k = 0; k < K; k++) A[k * N + Math.max(lo, Math.min(hi - 1, Math.round(c)))] = prT[k];
    }
    cerca(opz.da || 0, opz.a);
    /* il cursore verso il punto stimato (o avanti da solo se la stima è debole). dt in fotogrammi */
    function muovi(q, peso) {
      const base = Math.exp(lr), err = q - c, lont = Math.abs(err) / fps;
      // la stima è ferma mentre continui a suonare: non sta riconoscendo le note. Per un attimo rallenta, poi va avanti al tuo tempo
      const M = storia.length, prima = storia[n % M]; storia[n % M] = q;
      const ferma = q - prima < o.stalloMin * base * M; stallo = ferma && attivo ? stallo + 1 : ferma ? stallo : 0;
      if (stallo > o.stallo * fps && err < 0) peso = 0;
      // una stima lontana conta solo se da un po' avanza con regolarità: un salto di un attimo verso un passaggio simile non muove niente
      cred = Math.abs(q - qPrec - base) < o.regolare * fps ? cred + 1 : 0; qPrec = q;
      if (lont > o.vicino && cred < (oo().credMin + oo().credSec * lont) * fps) peso = 0;
      let u = base + peso * err / (o.riallinea * fps);
      // resta indietro da più di 1 s con una stima sicura: può correre di più, sempre accelerando
      insiste = peso > 0.5 && err > fps ? insiste + 1 : 0;
      u = Math.max(o.uMin * base, Math.min(insiste > fps ? Math.max(o.uMax * base, err / (oo().recupera * fps)) : o.uMax * base, u));
      v += (u - v) / (o.dolce * fps);
      c = Math.min(N - 1, c + Math.max(0, v)); pos = Math.round(c);
    }
    /* silenzio: va avanti ancora un momento (può essere una pausa scritta), poi si ferma con dolcezza e aspetta */
    function silenzio() { if (modo === 'segue' && n) {
      if (zona) { zona.ult++; zona.muti++; if (zona.dopo >= 0) return; if (!nMuti) zona.c0 = c; if (nMuti > o.pAttesa * fps && Math.abs(zona.c0 - zona.a) < o.pFine * fps * Math.max(1, Math.exp(lr))) { nMuti++; return pronto(); } }
       if (++nMuti > o.attesa * fps) v *= Math.exp(-1 / (o.frena * fps)); c = Math.min(N - 1, c + v); pos = Math.round(c); } }
    function passo(f) {
      if (n === 0 && !f.y.some(x => x > 0)) return pos;   // prima del primo attacco non succede niente
      const cercando = modo === 'cerca';
      // registrazioni con fruscio: la pausa non è mai «muta». Alla fine del frammento vale come silenzio anche non sentire più attacchi
      if (zona && !cercando) { const z = zona; if (f.y.some(x => x > 0)) z.fermo = false; else if (z.fermo) { z.ult++; return pos; } else if (z.ult > o.pQuiete * fps && Math.abs(z.ca - z.a) < o.pFine * fps * Math.max(1, Math.exp(lr))) { pronto(); return pos; } }
      // 1. guadagni per tasto e livello
      const T = o.tetto, b0 = o.fondo, bA = 0.05, be = cercando ? oo().beta : o.betaSegue, bt_ = cercando ? o.betaT : o.betaTSegue, pri = zona ? o.pPrior : o.prior;
      for (let p = 0; p < NP; p++) {
        const R = Math.max(1 / T, Math.min(T, Math.exp(f.y[p] - pri))), q = Math.log(1 + b0 * (R - 1));
        const Ra = Math.max(0.1, Math.min(8, Math.exp(f.a[p] - o.priorA))), qa = Math.log(1 + bA * (Ra - 1));
        for (let l = 1; l < LIV; l++) { const e = l / (LIV - 1); gA[l * NP + p] = be * (Math.log(1 + o.eMax * e * (R - 1)) - q); gT[l * NP + p] = bt_ * (Math.log(1 + 0.7 * e * (Ra - 1)) - qa); }
      }
      let mx = -1e9; const { i: ia, v: va } = rif.att, { i: it, v: vt } = rif.ten, conT = o.betaT > 0;
      for (let j = lo; j < hi; j++) { let s = 0; for (let i = ia[j], e = ia[j + 1]; i < e; i++) s += gA[va[i]]; if (conT) for (let i = it[j], e = it[j + 1]; i < e; i++) s += gT[vt[i]]; LL[j] = s; if (s > mx) mx = s; }
      for (let j = lo; j < hi; j++) LL[j] = Math.exp(Math.max(-25, LL[j] - mx));   // -25: niente numeri denormali (lentissimi) e nessun punto escluso per sempre
      // 2. avanzamento. Mentre cerca c'è un filo di probabilità di essere altrove; mentre segue solo di essersi spostato di poco, dentro la finestra
      const JG = cercando ? o.salto : 0, JL = cercando ? 0 : stallo > o.stallo * fps ? o.saltoStallo : o.saltoLocale, TB = cercando ? 0 : o.tempoFondo;
      if (JL) { let q = 0; for (let j = lo; j < hi; j++) q += vic[j] = Math.exp(-Math.abs(j - c) / (o.raggio * fps)); for (let j = lo; j < hi; j++) vic[j] /= q; }
      // mentre segue, il tempo tende a quello con cui stai suonando da un po'
      if (TB) { let q = 0; for (let k = 0; k < K; k++) q += pf[k] = Math.exp(-0.5 * Math.pow((Math.log(vel[k]) - lr) / o.tempoSigma, 2)); for (let k = 0; k < K; k++) { pf[k] /= q; } mix.fill(0, lo, hi); for (let k = 0; k < K; k++) for (let j = lo, i = k * N + lo; j < hi; j++, i++) mix[j] += A[i]; }
      for (let k = 0; k < K; k++) { let s = 0; for (let j = k * N + lo, e = k * N + hi; j < e; j++) s += A[j]; mk[k] = s; }
      let tot = 0; const rr = zona ? zona.R : rho, ct = cercando ? o.cambioTempo : o.cambioTempoSegue, h = o.fermo; marg.fill(0, lo, hi);
      for (let k = 0; k < K; k++) {
        const vk = vel[k], f0 = Math.floor(vk), w1 = (vk - f0) * (1 - h), w0 = (1 - vk + f0) * (1 - h), o0 = k * N, su = k + 1 < K ? N : 0, giu = k > 0 ? -N : 0, cc = 1 - 2 * ct, vivo = 1 - JG - JL;
        const jk = JG * (0.5 * mk[k] + 0.5 * prT[k]), jl = JL * mk[k];
        for (let i = o0 + lo, e = o0 + hi; i < e; i++) B[i] = vivo * (cc * A[i] + ct * (A[i + su] + A[i + giu]));
        if (!cercando) { const tb = TB * pf[k]; for (let j = lo, i = o0 + lo; j < hi; j++, i++) B[i] = (1 - TB) * B[i] + tb * mix[j] + jl * vic[j]; }
        for (let j = lo; j < hi; j++) { const i = o0 + j; let x = h * B[i] + jk * rr[j]; if (j >= lo + f0) x += w0 * B[i - f0]; if (j > lo + f0) x += w1 * B[i - f0 - 1]; x *= LL[j]; A[i] = x; tot += x; marg[j] += x; }
      }
      if (!(tot > 0)) { for (let k = 0; k < K; k++) A[k * N + Math.max(lo, Math.min(hi - 1, pos))] = prT[k]; return pos; }   // non deve succedere
      evid = Math.log(tot) + mx;
      const g = 1 / tot; for (let k = 0; k < K; k++) for (let i = k * N + lo, e = k * N + hi; i < e; i++) A[i] *= g;
      let s = 0; for (let j = lo; j < hi; j++) { marg[j] *= g; cum[j] = s; s += marg[j]; } cum[hi] = s;
      n++; nMuti = 0; for (let p = 0; p < NP; p++) if (f.y[p] > 0) { ultAtt = n; break; }
      attivo = n - ultAtt < o.attivo * fps;
      // 3. il gruppo di probabilità più pesante (largo due finestre), il suo centro e il suo tempo
      if (zona && !cercando && riparte(f, Math.log(tot) + mx)) return pos;
      let glo = lo, mg = -1; for (let j = lo; j < hi; j++) { const m = cum[Math.min(hi, j + W + 1)] - cum[Math.max(lo, j - W)]; if (m > mg) { mg = m; glo = j; } }
      const g0 = Math.max(lo, glo - W), g1 = Math.min(hi - 1, glo + W);
      let sp = 0, sm = 0; for (let j = g0; j <= g1; j++) { sp += j * marg[j]; sm += marg[j]; }
      stima = sp / sm; fiducia = mg;
      let sv = 0, st = 0; for (let k = 0; k < K; k++) { let q = 0; for (let j = k * N + g0, e = k * N + g1; j <= e; j++) q += A[j]; sv += q * Math.log(vel[k]); st += q; }
      const lv = st > 0 ? sv / st : Math.log(r);
      if (cercando) {
        r = Math.exp(lv); pos = Math.round(stima);
        // si aggancia quando il punto è nettamente il più probabile; dopo un po' (passaggi uguali nella stessa pagina) basta che lo sia
        const fuori = stima < pa || stima >= pz, sg = fuori ? o.sogliaFuori : o.sogliaAggancio;
        if (zona) {   // il frammento è noto: c'è molto meno da escludere, basta sentire poche note
          const M = storia.length, d = Math.round(o.pStoria * fps), x = n > d ? storia[(n - d) % M] : Infinity; storia[n % M] = stima;
          agg = mg > (n > o.pPazienza * fps ? o.pSoglia - oF.stanca : o.pSoglia) && (stima - x > o.avanzaMin * d || n > 20 * fps) ? agg + 1 : 0;
          if (n > o.pMinimo * fps && agg >= o.pConf * fps) tieni(pos);
          return pos;
        }
        // un punto fermo mentre suoni è una nota tenuta che assomiglia, non il tuo posto: deve avanzare
        const M = storia.length, da2 = n > M ? storia[n % M] : -1; storia[n % M] = stima;
        const avanza = da2 >= 0 && stima - da2 > o.avanzaMin * M;
        agg = (avanza || n > 20 * fps) && mg > (n > o.pazienza * fps ? sg - (fuori ? o.stancaFuori : o.stanca) : sg) ? agg + 1 : 0;
        if (n > o.minimo * fps && agg >= (fuori ? o.confFuori : o.confAggancio) * fps) aggancia(pos);
      } else {
        if (!(stallo > 0 && attivo)) lr += Math.max(-o.maxTempo, Math.min(o.maxTempo, mg * (lv - lr) / o.memoriaTempo)) / fps; r = Math.exp(lr);
        muovi(stima, Math.max(0, (mg - o.pesoDa) / (1 - o.pesoDa))); banda(stima);
      }
      return pos;
    }
    return {
      passo, silenzio, cerca, segui, vai, passaggio, get riprese() { return riprese; }, get zona() { return zona && [zona.da, zona.a]; }, get modo() { return modo; }, get v() { return v; }, get punto() { return modo === 'segue' ? c : pos; },
      get pos() { return pos; }, get tempo() { return r; }, get fiducia() { return fiducia; }, get stima() { return stima; }, get n() { return n; }, get evid() { return evid; }, gA, gT
    };
  }

  /* Quello che usa l'app: il filo e, sul brano intero, due guardie: una ricerca su tutto il brano (G) e una solo attorno al cursore (V, da
     gInd s prima a gAv s dopo). Si confrontano le prove degli ultimi gM s: sI del filo, sV dei dintorni, sG di tutto il brano (logaritmi
     rispetto a «note qualsiasi»: vicino a zero = lì non si riconosce niente).
     - intesa: il filo e V sono d'accordo su un punto e il cursore è rimasto altrove: ci va subito (indietro solo oltre gDi s: per meno rallenta), se da quando si sono separati quel
       punto spiega meglio le note (gEa);
     - vicina: V è sicura di un altro punto vicino, che spiega le note nettamente meglio (gEv, gQv);
     - sicura: G è sicura di un punto lontano. Un passaggio gemello letto meglio dall'OMR ha sempre qualche prova in più: ci si va solo se
       il cursore e i dintorni spiegano meno di 1 - gQuota di quello che spiega quel punto. Conta come una ripresa.
     Con un frammento noto, e mentre cerca, le guardie sono spente */
  function inseguitore(rif, opz) {
    const o = Object.assign({}, INS, opz), I = filo(rif, opz); if (!o.ritorna) return I;
    const fps = o.fps || FPS_RIF, X = Object.create(null, Object.getOwnPropertyDescriptors(I)); let G = null, V = null, sicura = 0, vicina = 0, intesa = 0, div = 0, sI = 0, sG = 0, sV = 0, ritorni = 0;
    const att = rif.att, ten = rif.ten, spiega = q => { let m = -1e9; const w = Math.round(0.5 * fps); for (let j = Math.max(0, Math.round(q) - w), e = Math.min(rif.length, Math.round(q) + w + 1); j < e; j++) { let s = 0; for (let i = att.i[j], z = att.i[j + 1]; i < z; i++) s += I.gA[att.v[i]]; for (let i = ten.i[j], z = ten.i[j + 1]; i < z; i++) s += I.gT[ten.v[i]]; if (s > m) m = s; } return m; };
    const azzera = () => { sicura = vicina = intesa = div = sI = sG = sV = 0; };
    X.passo = f => {
      const segue = I.modo === 'segue', n = I.n; I.passo(f); if (I.zona || !segue) { if (G) { G.vuota(); V.vuota(); } azzera(); return I.pos; }
      if (I.n === n) return I.pos;
      if (!G) { G = guardia(rif, o, I.gA, I.gT); V = guardia(rif, o, I.gA, I.gT, true); } const dove = I.punto; G.passo(dove); V.passo(dove);
      const q = 1 - 1 / (o.gM * fps); sI = sI * q + I.evid; sG = sG * q + G.evid; sV = sV * q + V.evid;
      const d = (G.stima - dove) / fps, dv = (V.stima - dove) / fps, qui = d > -o.gInd && d < o.gAv, m = Math.max(sI, sV);
      vicina = V.fiducia > o.gSv && Math.abs(dv) > o.gDv && sV - sI > o.gEv && sI < (1 - o.gQv) * sV ? vicina + 1 : 0;
      sicura = G.fiducia > o.gS && !qui && sG - m > o.gE && m < (1 - o.gQuota) * sG ? sicura + 1 : 0;
      intesa = V.fiducia > o.gSv && I.fiducia > o.gSv && Math.abs(V.stima - I.stima) < 0.7 * fps && (I.stima - dove > o.gDa * fps || dove - I.stima > o.gDi * fps) ? intesa + 1 : 0;
      // la stima e il cursore non coincidono: quale dei due punti spiega meglio quello che si sente da quando si sono separati?
      div = Math.abs(I.stima - dove) > o.gDa * fps ? Math.max(0, div * (1 - 1 / (5 * fps)) + spiega(I.stima) - spiega(I.punto)) : 0;
      const lento = Math.min(1, Math.max(0.2, I.tempo / 0.6));   // a un tempo molto lento la stessa nota dura di più e le prove si ripetono: ne servono in proporzione
      if (intesa * lento >= o.gTa * fps && div * lento > o.gEa) { I.vai(V.tempo); intesa = vicina = div = 0; }
      else if (vicina >= o.gTv * fps) { I.segui(Math.round(V.stima), V.tempo); azzera(); }
      else if (sicura >= o.gT * fps) { I.segui(Math.round(G.stima), G.tempo); V.vuota(); ritorni++; azzera(); }
      return I.pos;
    };
    Object.defineProperty(X, 'riprese', { get: () => I.riprese + ritorni }); Object.defineProperty(X, 'ritorni', { get: () => ritorni });
    return X;
  }
  /* La ricerca di fondo: lo stesso modello di «cerca», ma leggera. Il brano è diviso in blocchi di 64 fotogrammi e si calcolano solo quelli
     che hanno ancora qualche probabilità; gli altri si riprovano a turno, uno ogni gGiro fotogrammi. gA e gT sono i guadagni del filo */
  function guardia(rif, o, gA, gT, solo) {
    const fp = o.fps || FPS_RIF, N = rif.length, K = o.nTempi, L = 64, nb = Math.ceil(N / L), vel = [], prT = []; { let s = 0; for (let k = 0; k < K; k++) { vel[k] = o.velMin * Math.pow(o.velPasso, k); s += prT[k] = Math.exp(-0.5 * Math.pow(Math.log(vel[k] / o.velMedia) / o.velSigma, 2)); } for (let k = 0; k < K; k++) prT[k] /= s; }
    const rho = new Float32Array(N).fill((rif.battute && rif.battute.length ? 1 - o.pesoBattute : 1) / N), bt = rif.battute || []; for (let i = 0; i < bt.length; i++) rho[Math.min(N - 1, bt[i])] += o.pesoBattute / bt.length;
    let A = new Float32Array(N * K), B = new Float32Array(N * K), n = 0, calcolati = 0, sA = new Uint8Array(nb), sB = new Uint8Array(nb); const M = new Float32Array(N), LL = new Float32Array(N), massa = new Float64Array(nb), vivo = new Uint8Array(nb + 1), W = Math.round(o.finestra * (o.fps || FPS_RIF)), g = { evid: 0, stima: 0, fiducia: 0, vuota, passo, get calcolati() { return calcolati; } };
    const { i: ia, v: va } = rif.att, { i: it, v: vt } = rif.ten;
    function vuota() { n = 0; g.fiducia = 0; }
    function passo(cur) {
      const c0 = Math.max(0, Math.floor(cur - o.gInd * fp)), c1 = Math.min(N, Math.ceil(cur + o.gAv * fp)), jv = solo ? o.gVic / (c1 - c0) : 0, jg = solo ? 0 : o.salto;
      if (!n) { for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) A[k * N + j] = prT[k] * (solo ? (j >= c0 && j < c1 ? 1 / (c1 - c0) : 0) : rho[j]); massa.fill(1); sA.fill(1); sB.fill(1); }
      n++; const R = o.gGiro, ct = o.cambioTempo, h = o.fermo, cc = 1 - 2 * ct; let mx = -1e9, tot = 0; calcolati = 0;
      for (let b = 0; b < nb; b++) { vivo[b] = (solo ? b * L < c1 && (b + 1) * L > c0 : massa[b] > o.gMin || (b && massa[b - 1] > o.gMin) || b % R === n % R) ? 1 : 0; if (!vivo[b]) continue; calcolati++;
        for (let j = b * L, e = Math.min(N, j + L); j < e; j++) { let s = 0; for (let i = ia[j], z = ia[j + 1]; i < z; i++) s += gA[va[i]]; for (let i = it[j], z = it[j + 1]; i < z; i++) s += gT[vt[i]]; LL[j] = s; if (s > mx) mx = s; } }
      for (let b = 0; b < nb; b++) if (vivo[b]) for (let j = b * L, e = Math.min(N, j + L); j < e; j++) { LL[j] = Math.exp(Math.max(-25, LL[j] - mx)); M[j] = 0; }
      for (let k = 0; k < K; k++) {
        const o0 = k * N, su = k + 1 < K ? N : 0, giu = k > 0 ? -N : 0, vk = vel[k], f0 = Math.floor(vk), w1 = (vk - f0) * (1 - h), w0 = (1 - vk + f0) * (1 - h), jk = jg * R * prT[k];
        for (let b = 0; b < nb; b++) { if (!vivo[b]) continue; const j0 = b * L, j1 = Math.min(N, j0 + L), jr = b % R === n % R ? jk : 0;
          for (let j = j0; j < j1; j++) {
            const i = o0 + j, a = i - f0, c = a - 1; let x = h * (cc * A[i] + ct * (A[i + su] + A[i + giu])) + jr * rho[j] + (jv && j >= c0 && j < c1 ? jv * prT[k] : 0);
            if (j >= f0) x += w0 * (cc * A[a] + ct * (A[a + su] + A[a + giu])); if (j > f0) x += w1 * (cc * A[c] + ct * (A[c + su] + A[c + giu]));
            x *= LL[j]; B[i] = x; M[j] += x; tot += x;
          } }
      }
      if (!(tot > 0)) { vuota(); return; }
      const q = 1 / tot; let mg = -1, gl = 0, s = 0;
      for (let b = 0; b < nb; b++) { const j0 = b * L, j1 = Math.min(N, j0 + L); let m = 0;
        if (vivo[b]) { for (let j = j0; j < j1; j++) { M[j] *= q; m += M[j]; } const via = m <= o.gMin; for (let k = 0; k < K; k++) for (let i = k * N + j0, e = k * N + j1; i < e; i++) B[i] = via ? 0 : B[i] * q; if (via) for (let j = j0; j < j1; j++) M[j] = 0; }
        else { for (let j = j0; j < j1; j++) M[j] = 0; if (sB[b]) for (let k = 0; k < K; k++) B.fill(0, k * N + j0, k * N + j1); }
        massa[b] = m > o.gMin ? m : 0; sB[b] = massa[b] > 0 ? 1 : 0; }
      const w = 2 * W + 1; for (let j = 0; j < N; j++) { s += M[j]; if (j >= w) s -= M[j - w]; if (s > mg) { mg = s; gl = j; } }
      let sp = 0, sm = 0; for (let j = Math.max(0, gl - w + 1); j <= gl; j++) { sp += j * M[j]; sm += M[j]; }
      let sv = 0, st = 0; for (let k = 0; k < K; k++) { let x = 0; for (let j = Math.max(0, gl - w + 1); j <= gl; j++) x += B[k * N + j]; st += x; sv += x * Math.log(vel[k]); } g.tempo = Math.exp(sv / st);
      const t = A; A = B; B = t; const u = sA; sA = sB; sB = u; g.evid = Math.log(tot) + mx; g.stima = sp / sm; g.fiducia = mg;
    }
    return g;
  }
  const INS = { nTempi: 13, velMin: 0.24, velPasso: 1.25, velMedia: 0.8, velSigma: 0.7, pesoBattute: 0.5, finestra: 1.0, pagina: 20,
    tetto: 60, fondo: 0.02, eMax: 0.55, prior: -5, priorA: -2.5, beta: 0.3, betaT: 0.15, cambioTempo: 0.03, fermo: 0.03,
    // cerca
    quotaPagina: 0.99, quotaInizio: 0.1, salto: 1e-7, sogliaAggancio: 0.95, confAggancio: 0.5, sogliaFuori: 0.99, confFuori: 7, minimo: 1.5, avanzaMin: 0.1, pazienza: 6, stanca: 0.2, stancaFuori: 0,
    // segue: finestra (s), spostamenti piccoli, tempo di fondo, e quanto è dolce il cursore
    indietro: 4, avanti: 10, saltoLocale: 1e-6, cambioTempoSegue: 0.01, betaSegue: 0.3, betaTSegue: 0.15, maxTempo: 0.15, memoriaTempo: 2.5, riallinea: 1.2, dolce: 0.3, uMin: 0.15, uMax: 2.5, regolare: 0.5, vicino: 2, credMin: 0.5, credSec: 0.2, recupera: 0.5, raggio: 3, tempoFondo: 0.05, tempoSigma: 0.2, pesoDa: 0.2, stallo: 0.7, stalloMin: 0.3, saltoStallo: 1e-3, attivo: 1, attesa: 1, frena: 0.5,
    // guardie: gT, gS, gE, gQuota = lontano; gInd-gQv = vicino; gDa, gTa, gEa = cursore rimasto indietro; gM memoria (s)
    ritorna: 1, gT: 4, gS: 0.99, gE: 30, gQuota: 0.55, gM: 10, gGiro: 24, gMin: 1e-9, gInd: 12, gAv: 25, gVic: 1e-4, gSv: 0.95, gDv: 1.5, gTv: 1.5, gEv: 15, gQv: 0.25, gDa: 1.5, gDi: 3, gTa: 0.3, gEa: 15,
    // con un frammento noto restano i valori della 5.4.0, regolati e verificati a parte
    nelFrammento: { beta: 0.5, stanca: 0.35, avanti: 15, credMin: 1, credSec: 0.3, recupera: 1.5 },
    // passaggio: da dove si comincia, aggancio (s), finestra indietro, e ritorno all'inizio dopo tanto silenzio alla fine
    pInizio: 0.8, pPrima: 0.1, pDentro: 0.1, pOvunque: 0.02, pMinimo: 0.6, pConf: 0.25, pSoglia: 0.9, pStoria: 0.6, pPazienza: 5, pIndietro: 1.5, pFine: 1.5, pAttesa: 3, pQuiete: 3, pPrior: -4,
    // ripartenza: probabilità a fotogramma mentre suoni, alla fine del frammento, dopo un vuoto; soglia e conferma
    rSuona: 1e-9, rFine: 1e-4, rAttacchi: 1e-5, rPausa: 0.5, rMuto: 0.15, rVuoto: 0.5, rPieno: 1.2, rFuori: 0.1, rTempo: 0.3, rNoto: 0.8, rVicino: 1.2, rQuiete: 1.5, rBloccato: 1.5, rSoglia: 0.95, rConf: 0.25, rVia: 3, rSogliaVia: 0.999, rConfVia: 0.8 };

  /* Durante la prova: raccoglie i fotogrammi non muti e il fotogramma di ogni cambio pagina. */
  function prova() {
    const frames = []; const giri = [];
    return {
      aggiungi(fs) { fs.forEach(f => { if (!f.muto) frames.push(f); }); },
      gira(pagina) { giri.push({ p: pagina, f: frames.length }); },
      get n() { return frames.length; },
      fine() { return { dati: impacchetta(frames), giri: giri.slice() }; }
    };
  }

  /* Da pagina a fotogramma del riferimento: l'ultimo giro verso quella pagina; senza giri, interpolando sulle pagine. */
  function inizioPagina(giri, p, nPag, nRif) {
    if (p <= 0) return 0;
    const g = giri.filter(x => x.p === p);
    if (g.length) return g[g.length - 1].f;
    const pts = [{ p: 0, f: 0 }].concat(giri.filter(x => x.p > 0)).concat([{ p: nPag, f: nRif }]).sort((x, y) => x.p - y.p);
    for (let i = 1; i < pts.length; i++) if (pts[i].p >= p) { const a = pts[i - 1], b = pts[i]; return Math.round(a.f + (b.f - a.f) * (p - a.p) / Math.max(1, b.p - a.p)); }
    return nRif;
  }
  /* Pagina in cui si trova il fotogramma f del riferimento, con le soglie spostate di «anticipo» fotogrammi */
  function paginaDi(giri, f, nPag, nRif, anticipo) {
    let p = 0;
    for (let k = 1; k < nPag; k++) if (f >= inizioPagina(giri, k, nPag, nRif) - (anticipo || 0)) p = k;
    return p;
  }


  /* ---------- riferimento dalle note (MusicXML) ----------
     Partitura = { note: [[inizio, durata, midi]] in semiminime, misure: [inizio di ogni battuta], numeri: [etichetta],
                   pagine: [indice della battuta che apre ogni pagina], tempo: semiminime al minuto }.
     Lettura con espressioni regolari (niente DOM: funziona anche in Node). Ripetizioni non espanse: se le suoni,
     il salto dell'inseguitore riporta indietro la pagina. Abbellimenti e note «cue» ignorati. */
  const PASSI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function leggiMusicXML(txt) {
    const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '\\b[^>]*>([\\s\\S]*?)</' + t + '>')); return m ? m[1] : null; };
    const parti = [...txt.matchAll(/<part\b[^>]*>([\s\S]*?)<\/part>/g)].map(m => m[1]);
    if (!parti.length) throw new Error('Nessuna parte nel MusicXML');
    const note = [], misure = [], numeri = [], pagine = [0];
    let tempo = null;
    parti.forEach((P, pi) => {
      let div = 1, inizio = 0, num = 0, battute = 4, unita = 4;
      [...P.matchAll(/<measure\b([^>]*)>([\s\S]*?)<\/measure>/g)].forEach(mm => {
        const M = mm[2]; let pos = 0, max = 0, ultimo = null;
        const etichetta = (mm[1].match(/number="([^"]*)"/) || [])[1] || String(num + 1);
        if (pi === 0) {
          misure.push(inizio); numeri.push(etichetta);
          if (num > 0 && /<print\b[^>]*new-page="yes"/.test(M)) pagine.push(num);
        }
        const re = /<(note|backup|forward|attributes|sound)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g; let t;
        while ((t = re.exec(M))) {
          const [, nome, attr, corpo = ''] = t;
          if (nome === 'attributes') {
            const d = tag(corpo, 'divisions'); if (d) div = Number(d) || 1;
            const b = tag(corpo, 'beats'), u = tag(corpo, 'beat-type'); if (b && u) { battute = Number(b) || 4; unita = Number(u) || 4; }
          } else if (nome === 'sound') {
            const m = attr.match(/tempo="([\d.]+)"/); if (m && tempo == null) tempo = Number(m[1]);
          } else if (nome === 'backup') pos -= Number(tag(corpo, 'duration') || 0);
          else if (nome === 'forward') { pos += Number(tag(corpo, 'duration') || 0); max = Math.max(max, pos); }
          else {
            if (/<grace\b/.test(corpo) || /<cue\b/.test(corpo)) continue;
            const dur = Number(tag(corpo, 'duration') || 0), accordo = /<chord\s*\/>/.test(corpo);
            const at = accordo && ultimo ? ultimo.pos : pos;
            if (!accordo) pos += dur;
            max = Math.max(max, at + dur);
            const pitch = tag(corpo, 'pitch'); if (!pitch || /<rest\b/.test(corpo)) { if (!accordo) ultimo = { pos: at }; continue; }
            const midi = 12 * (Number(tag(pitch, 'octave')) + 1) + (PASSI[tag(pitch, 'step')] || 0) + Math.round(Number(tag(pitch, 'alter') || 0));
            const on = inizio + at / div, du = dur / div;
            // legatura di valore: allunga la nota uguale che finisce qui
            if (/<tie\b[^>]*type="stop"/.test(corpo)) {
              const prev = note.find(n => n[2] === midi && Math.abs(n[0] + n[1] - on) < 1e-3);
              if (prev) { prev[1] += du; ultimo = { pos: at }; continue; }
            }
            note.push([on, du, midi]); ultimo = { pos: at };
          }
        }
        const lung = Math.max(max / div, 0) || battute * 4 / unita;
        inizio += lung; num++;
      });
    });
    note.sort((a, b) => a[0] - b[0]);
    return { note, misure, numeri, pagine, tempo: tempo || 100, fine: Math.max(...note.map(n => n[0] + n[1]), misure[misure.length - 1] || 0) };
  }

  /* Una partitura da più pagine lette una per una (OMR pagina per pagina): battute in fila, una pagina nuova per pezzo. */
  function unisciPagine(lista) {
    const out = { note: [], misure: [], numeri: [], pagine: [], tempo: null, fine: 0, geo: [] };
    let off = 0;
    lista.forEach((P, k) => {
      if (!P || !P.misure.length) { out.pagine.push(out.misure.length); return; }   // pagina senza musica: resta, senza battute
      out.pagine.push(out.misure.length);
      P.misure.forEach((q, i) => {
        out.misure.push(off + q);
        // 5.2.3: dove sta la battuta sulla pagina (per il cursore): [pagina, alto, basso, x inizio, x fine], in frazioni della pagina
        const g = P.geo && P.geo.length === P.misure.length ? P.geo[i] : null;
        out.geo.push(g ? [k, g[1], g[2], g[3], g[4]] : null);
      });
      P.note.forEach(n => out.note.push([off + n[0], n[1], n[2]]));
      if (out.tempo == null && P.tempo && P.tempo !== 100) out.tempo = P.tempo;
      off += P.fine;
    });
    out.numeri = out.misure.map((_, i) => String(i + 1));
    out.fine = off; out.tempo = out.tempo || 100;
    if (!out.geo.some(Boolean)) delete out.geo;
    return out;
  }
  /* Battute impossibili dell'OMR (es. op. 9 n. 2 b. 24: 136,5 semiminime, il lettore ha ripetuto la stessa nota 270 volte):
     una battuta lunga più di 4 volte la mediana (e di 24 semiminime) si accorcia a 2 mediane, tenendo solo le note che ci stanno. */
  function risana(P) { return conTempo(battuteSane(P)); }
  /* 5.5.0: l'OMR non legge il tempo e mette 100. Dove ci sono pochi attacchi per semiminima (scherzi, valzer) la semiminima è quasi sempre molto
     più veloce: si parte da un tempo più vicino al vero. Sopra 1,8 attacchi per semiminima resta 100 */
  function conTempo(P) {
    if (P.tempo && P.tempo !== 100 || !(P.fine > 0) || P.note.length < 100) return P;
    const d = new Set(P.note.map(x => Math.round(x[0] * 24))).size / P.fine;
    return d >= 1.8 ? P : Object.assign({}, P, { tempo: Math.round(100 * Math.min(2.4, Math.pow(1.8 / d, 1.6))) });
  }
  function battuteSane(P) {
    const n = P.misure.length; if (n < 8) return P;
    const L = P.misure.map((m, i) => (i + 1 < n ? P.misure[i + 1] : P.fine) - m), med = L.slice().sort((a, b) => a - b)[n >> 1], tetto = Math.max(24, 4 * med);
    if (!L.some(l => l > tetto)) return P;
    const misure = [], note = []; let off = 0, i = 0; const N = P.note.slice().sort((a, b) => a[0] - b[0]);
    P.misure.forEach((m, k) => { const l = L[k] > tetto ? 2 * med : L[k]; misure.push(off); while (i < N.length && (N[i][0] < m + L[k] - 1e-6 || k === n - 1)) { const d = N[i][0] - m; if (L[k] <= tetto || d < l) note.push([off + d, N[i][1], N[i][2]]); i++; } off += l; });
    return Object.assign({}, P, { misure, note, fine: off });
  }
  /* Forma compatta per note.js e IndexedDB: vettore piatto di note, tre decimali. */
  function compatta(P) {
    const r = x => Math.round(x * 1000) / 1000;
    const C = { tempo: P.tempo, fine: r(P.fine), misure: P.misure.map(r), numeri: P.numeri, pagine: P.pagine, note: [].concat(...P.note.map(n => [r(n[0]), r(n[1]), n[2]])) };
    if (P.geo) C.geo = P.geo.map(g => g && [g[0], r(g[1]), r(g[2]), r(g[3]), r(g[4])]);
    return C;
  }

  return { unisciPagine, compatta, risana, leggiMusicXML, rifDaNote, spettrografo, estrattore, impacchetta, spacchetta, inseguitore, prova, inizioPagina, paginaDi, INS };
})();
