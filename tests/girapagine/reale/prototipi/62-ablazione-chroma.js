/* ABLAZIONE (non per l'app): caratteristiche chroma della 5.2.3 con l'inseguitore del prototipo, per separare i due effetti. */
/* ================= GIRA PAGINE: MOTORE D'ASCOLTO (5.2) =================
   Nessuna dipendenza dal resto dell'app: tests/girapagine_motore.js lo carica da solo in Node.
   Metodo (SPEC § 28): allineamento audio-audio tra l'esecuzione dal vivo e una tua esecuzione di riferimento
   registrata una volta (la «prova»), durante la quale giri tu le pagine. Lo stesso metodo di Newzik
   (audiomatching) e CueFlip; serve perché da un PDF scansionato o da una foto non si possono leggere le note.
   - Caratteristiche per fotogramma (finestra 4096 campioni a 44,1-48 kHz, passo metà, circa 21-23 al secondo):
     chroma da spettro compresso in log (12 classi di altezza) e «chroma d'attacco» (aumento positivo del chroma
     rispetto al fotogramma prima, cioè dove cominciano le note). I silenzi si riconoscono dall'energia e si saltano,
     sia nel riferimento sia dal vivo: una pausa non sposta la posizione.
   - Inseguimento: DTW in linea con oblio (ogni passo pesa λ volte il precedente, memoria di circa 3 s) calcolata
     su TUTTO il riferimento a ogni fotogramma; passi ammessi: diagonale, due fotogrammi di riferimento per uno dal
     vivo (fino a 3× più veloce, con una piccola penalità oltre il doppio), uno per due (fino a 2× più lento), fermo con penalità (studio molto lento).
     La posizione è il minimo vicino alla posizione attuale; un minimo lontano e molto migliore per più di un secondo
     e mezzo fa saltare (ripetizioni, ripartenze da un altro punto). */
const GPM = (function () {
  const FPS_RIF = 21.5;   // solo indicativo: i fotogrammi veri dipendono dalla frequenza del microfono

  /* FFT complessa radice 2 sul posto */
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < h; k++) {
          const a = i + k, b = a + h;
          const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }

  /* Estrattore: riceve campioni (Float32Array, qualsiasi lunghezza), restituisce i fotogrammi completi.
     Fotogramma = { c: Float32Array(12) chroma normalizzato, o: Float32Array(12) attacchi normalizzati, db, muto } */
  function estrattore(sr) {
    const N = sr > 32000 ? 4096 : 2048, H = N >> 1;
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const pc = new Int8Array(N >> 1).fill(-1);
    for (let k = 1; k < N >> 1; k++) {
      const f = k * sr / N; if (f < 50 || f > 4500) continue;
      pc[k] = ((Math.round(69 + 12 * Math.log2(f / 440)) % 12) + 12) % 12;
    }
    const buf = new Float32Array(N); let fill = 0;
    const re = new Float32Array(N), im = new Float32Array(N);
    let prev = null, pavimento = -70, nf = null, nfn = 0;
    const NB = N >> 1, mag = new Float32Array(NB);
    function fotogramma() {
      let e = 0;
      for (let i = 0; i < N; i++) { const x = buf[i]; e += x * x; re[i] = x * win[i]; im[i] = 0; }
      const db = 10 * Math.log10(e / N + 1e-12);
      fft(re, im);
      // rumore di fondo per frequenza (ventola, fruscio): minimo che sale piano, tolto prima della compressione
      for (let k = 1; k < NB; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]) / H;
      if (!nf) nf = mag.slice();
      for (let k = 1; k < NB; k++) nf[k] = Math.min(nf[k] * 1.003 + 1e-7, mag[k]);
      const raw = new Float32Array(12);
      for (let k = 1; k < NB; k++) {
        const p = pc[k]; if (p < 0) continue;
        raw[p] += Math.log1p(100 * Math.max(0, mag[k] - 2 * nf[k]));
      }
      // pavimento del rumore: segue subito i minimi, sale molto piano (circa 4 dB al minuto) e mai sopra -42 dB,
      // così un passaggio piano e lungo non diventa «silenzio»
      pavimento = Math.min(pavimento + 0.003, db, -42);
      const muto = db < Math.max(-75, pavimento + 6);
      const o = new Float32Array(12);
      if (prev) for (let i = 0; i < 12; i++) o[i] = Math.max(0, raw[i] - prev[i]);
      prev = raw;
      return { c: norma(raw.slice()), o: norma(o), db, muto, n: nfn++ };
    }
    return {
      N, H, fps: sr / H,
      push(x) {
        const out = [];
        for (let i = 0; i < x.length; i++) {
          buf[fill++] = x[i];
          if (fill === N) { out.push(fotogramma()); buf.copyWithin(0, H); fill = N - H; }
        }
        return out;
      }
    };
  }
  function norma(v) {
    let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i];
    s = Math.sqrt(s);
    if (s < 1e-6) { v.fill(0); return v; }
    for (let i = 0; i < v.length; i++) v[i] /= s;
    return v;
  }

  /* Riferimento compatto: 24 byte a fotogramma non muto (chroma e attacchi in 0-255) */
  function impacchetta(frames) {
    const out = new Uint8Array(frames.length * 24);
    frames.forEach((f, j) => { for (let i = 0; i < 12; i++) { out[j * 24 + i] = Math.round(f.c[i] * 255); out[j * 24 + 12 + i] = Math.round(f.o[i] * 255); } });
    return out;
  }
  function spacchetta(u8) {
    const n = Math.floor(u8.length / 24), out = new Array(n);
    for (let j = 0; j < n; j++) {
      const c = new Float32Array(12), o = new Float32Array(12);
      for (let i = 0; i < 12; i++) { c[i] = u8[j * 24 + i] / 255; o[i] = u8[j * 24 + 12 + i] / 255; }
      out[j] = { c: norma(c), o: norma(o) };
    }
    return out;
  }
  const W_C = 0.65;   // peso del chroma rispetto agli attacchi
  function dist(a, b) {
    let sc = 0, so = 0, na = 0, nb = 0;
    for (let i = 0; i < 12; i++) { sc += a.c[i] * b.c[i]; so += a.o[i] * b.o[i]; na += a.o[i]; nb += b.o[i]; }
    // senza attacchi in uno dei due (nota tenuta) conta solo il chroma
    if (na < 1e-3 || nb < 1e-3) return 1 - sc;
    return W_C * (1 - sc) + (1 - W_C) * (1 - so);
  }

  /* ---------- inseguitore ----------
     Stati: posizione j × tempo k. Ogni fotogramma: cambio di tempo, avanzamento (arrotondato a caso in media esatta), salti,
     poi verosimiglianza degli attacchi. Tutto in probabilità normalizzate (somma 1). */
  function inseguitore(rif, opz) {
    opz = opz || {};
    const N = rif.length, fps = opz.fps || FPS_RIF, o = Object.assign({}, INS, opz);
    const K = o.nTempi, vel = new Float32Array(K); for (let k = 0; k < K; k++) vel[k] = o.velMin * Math.pow(o.velPasso, k);
    let A = new Float32Array(N * K), B = new Float32Array(N * K);
    const marg = new Float32Array(N), LL = new Float32Array(N), cum = new Float64Array(N + 1), mk = new Float32Array(K), prT = new Float32Array(K);
    { let s = 0; for (let k = 0; k < K; k++) { prT[k] = Math.exp(-0.5 * Math.pow(Math.log(vel[k] / o.velMedia) / o.velSigma, 2)); s += prT[k]; } for (let k = 0; k < K; k++) prT[k] /= s; }
    // dove si può ricominciare: metà del peso su tutti i fotogrammi, metà sugli inizi di battuta
    const rho = new Float32Array(N).fill((rif.battute && rif.battute.length ? 1 - o.pesoBattute : 1) / N), bt = rif.battute || [];
    for (let i = 0; i < bt.length; i++) rho[Math.min(N - 1, bt[i])] += o.pesoBattute / bt.length;
    const gA = new Float32Array(LIV * NP), gT = new Float32Array(LIV * NP);
    const W = Math.round(o.finestra * fps), INDIETRO = Math.round(2 * fps), AVANTI = Math.round(4 * fps);
    let pos = 0, n = 0, fiducia = 0, saltato = false, r = 1, cand = 0, candP = 0, ultN = -1, posF = 0, nPausa = 0, inerzia = 0;
    function semina(da, quota) {   // probabilità di partenza: «quota» attorno a da (la pagina aperta), il resto ovunque
      for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) A[k * N + j] = prT[k] * (1 - quota) * rho[j];
      const L = Math.round(o.pagina * fps); let s = 0; const g = j => Math.exp(-Math.max(0, j - da) / L) * (j < da - fps ? 0 : 1);
      for (let j = Math.max(0, Math.round(da - fps)); j < N && j < da + 6 * L; j++) s += g(j) * rho[j];
      if (s > 0) for (let j = Math.max(0, Math.round(da - fps)); j < N && j < da + 6 * L; j++) { const v = quota * g(j) * rho[j] / s; for (let k = 0; k < K; k++) A[k * N + j] += prT[k] * v; }
    }
    function riparti(da) { pos = posF = Math.max(0, Math.min(N - 1, Math.round(da || 0))); semina(pos, o.quotaPagina); n = 0; fiducia = 0; cand = 0; saltato = false; ultN = -1; nPausa = 0; inerzia = 0; }
    riparti(opz.da || 0);
    function passo(f) {
      let mx = -1e9; for (let j = 0; j < N; j++) { const s = -o.kappa * dist(f, rif[j]); LL[j] = s; if (s > mx) mx = s; }
      for (let j = 0; j < N; j++) LL[j] = Math.exp(Math.max(-25, LL[j] - mx));   // -25: niente numeri denormali (lentissimi) e nessun punto escluso per sempre
      // 2. probabilità di salto: di norma piccola; dopo una pausa (silenzio di oltre 0,8 s) molto più alta
      const pausa = ultN >= 0 && f.n != null ? f.n - ultN - 1 : 0; ultN = f.n != null ? f.n : ultN + 1; if (pausa > 0.8 * fps) nPausa = n;
      const JG = pausa > 0.8 * fps ? o.saltoPausa : o.salto, JL = pausa > 0.8 * fps ? o.saltoPausa : o.saltoVicino;
      // salti vicini: inizi di battuta da 24 battute prima a 8 dopo
      let b1 = 0; while (b1 + 1 < bt.length && bt[b1 + 1] <= pos) b1++; const v0 = Math.max(0, b1 - 24), v1 = Math.min(bt.length - 1, b1 + 8), nv = bt.length ? v1 - v0 + 1 : 0;
      for (let k = 0; k < K; k++) { let s = 0; for (let j = k * N, e = j + N; j < e; j++) s += A[j]; mk[k] = s; }
      let tot = 0; const c = o.cambioTempo, h = o.fermo; marg.fill(0);
      for (let k = 0; k < K; k++) {
        const v = vel[k], f0 = Math.floor(v), w1 = (v - f0) * (1 - h), w0 = (1 - v + f0) * (1 - h), o0 = k * N, su = k + 1 < K ? N : 0, giu = k > 0 ? -N : 0, cc = 1 - 2 * c, vivo = 1 - JG - (nv ? JL : 0);
        const jk = JG * (0.5 * mk[k] + 0.5 * prT[k]);
        // B = tempo mescolato
        for (let j = 0, i = o0; j < N; j++, i++) B[i] = vivo * (cc * A[i] + c * (A[i + su] + A[i + giu]));
        const jl = nv ? JL * (0.5 * mk[k] + 0.5 * prT[k]) / nv : 0;
        for (let i = v0; nv && i <= v1; i++) B[o0 + bt[i]] += jl;
        if (f0 === 0) { let prec = 0; for (let j = 0, i = o0; j < N; j++, i++) { const x = ((w0 + h) * B[i] + w1 * prec + jk * rho[j]) * LL[j]; prec = B[i]; A[i] = x; tot += x; marg[j] += x; } }
        else for (let j = 0, i = o0; j < N; j++, i++) { let x = h * B[i] + jk * rho[j]; if (j >= f0) x += w0 * B[i - f0]; if (j > f0) x += w1 * B[i - f0 - 1]; x *= LL[j]; A[i] = x; tot += x; marg[j] += x; }
      }
      const g = 1 / tot; for (let i = 0; i < A.length; i++) A[i] *= g;
      let s = 0; for (let j = 0; j < N; j++) { marg[j] *= g; s += marg[j]; cum[j + 1] = s; }
      n++;
      // 3. posizione mostrata: il gruppo di probabilità vicino, finché uno lontano non è nettamente più probabile
      const massa = j => cum[Math.min(N, j + W + 1)] - cum[Math.max(0, j - W)];
      const a = Math.max(0, pos - INDIETRO), b = Math.min(N - 1, pos + AVANTI); let loc = pos, ml = -1, glo = 0, mg = -1;
      for (let j = 0; j < N; j++) { const v = massa(j); if (v > mg) { mg = v; glo = j; } if (j >= a && j <= b && v > ml) { ml = v; loc = j; } }
      saltato = false; let centro = loc;
      // un punto lontano deve restare il più probabile per un po': poco dopo una pausa o un attacco, di più se stavi suonando di fila
      const fresco = n - nPausa < o.fresco * fps, vicinoG = nv && glo >= bt[v0] - W && glo <= bt[v1] + W;
      const conf = Math.round((fresco ? o.confFresco : vicinoG ? o.confVicino : o.confLontano) * fps);
      if ((glo < a || glo > b) && mg > o.sogliaSalto && mg > 3 * ml) {
        if (cand > 0 && glo >= candP - 1.5 * fps && glo <= candP + 1.5 * fps + 3 * r) cand++; else cand = 1;
        candP = glo; if (cand >= conf) { centro = glo; saltato = true; cand = 0; ml = mg; }
      } else cand = 0;
      if (ml > 0.02) { let sp = 0, sm = 0; for (let j = Math.max(0, centro - W), e = Math.min(N - 1, centro + W); j <= e; j++) { sp += j * marg[j]; sm += marg[j]; } posF = sp / sm; inerzia = 0; }
      else if (inerzia++ < o.inerzia * fps) posF = Math.min(N - 1, posF + r);   // perso il filo: per qualche secondo va avanti al tuo tempo
      pos = Math.round(posF); fiducia = ml;
      if (ml > 0.1) { let sv = 0, st = 0; for (let k = 0; k < K; k++) { let q = 0; for (let j = k * N + Math.max(0, pos - W), e = k * N + Math.min(N - 1, pos + W); j <= e; j++) q += A[j]; sv += q * Math.log(vel[k]); st += q; } if (st > 1e-9) r = Math.exp(sv / st); }
      return pos;
    }
    return {
      passo, riparti, get marg() { return marg; },
      get pos() { return pos; }, get tempo() { return r; }, get fiducia() { return fiducia; }, get saltato() { return saltato; }, get n() { return n; }
    };
  }
  const LIV = 1, NP = 1, INS = { kappa: 8, nTempi: 14, velMin: 0.17, velPasso: 1.25, velMedia: 0.8, velSigma: 0.7, pesoBattute: 0.5, finestra: 1.0, pagina: 20, quotaPagina: 0.5,
    tetto: 60, fondo: 0.02, eMax: 0.55, prior: -5, priorA: -2.5, beta: 0.5, betaT: 0.15, salto: 1e-7, saltoVicino: 1e-6, saltoPausa: 0.1, cambioTempo: 0.03, fermo: 0.03, sogliaSalto: 0.7, fresco: 8, confFresco: 0.2, confVicino: 0.5, confLontano: 2, inerzia: 6 };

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

  /* Fotogrammi attesi dalle note: per ogni nota che suona, ampiezza che decade (più lenta nei bassi) e cinque armonici;
     poi la stessa compressione e gli stessi attacchi del microfono. opz.tempo = semiminime al minuto. */
  const ARM = [[0, 1], [12, 0.5], [19, 0.33], [24, 0.25], [28, 0.2]];
  function rifDaNote(P, fps, opz) {
    opz = opz || {};
    const qpm = opz.tempo || P.tempo || 100, sq = 60 / qpm;            // secondi per semiminima
    const nF = Math.ceil((P.fine * sq + 1) * fps), lin = new Float32Array(nF * 12);
    P.note.forEach(([on, du, p]) => {
      const t0 = on * sq, t1 = Math.max(t0 + 0.08, (on + du) * sq), tau = 0.35 + 1.8 * Math.max(0, Math.min(1, (96 - p) / 60));
      const f0 = Math.floor(t0 * fps), f1 = Math.min(nF - 1, Math.ceil((t1 + 0.25) * fps));
      for (let f = f0; f <= f1; f++) {
        const t = f / fps; if (t < t0) continue;
        let a = Math.exp(-(t - t0) / tau); if (t > t1) a *= Math.exp(-(t - t1) / 0.08);
        for (const [st, w] of ARM) lin[f * 12 + (p + st) % 12] += a * w;
      }
    });
    const frames = []; let prev = null; const map = new Int32Array(nF).fill(-1);
    for (let f = 0; f < nF; f++) {
      const raw = new Float32Array(12); let s = 0;
      for (let i = 0; i < 12; i++) { raw[i] = 8 * Math.log1p(4 * lin[f * 12 + i]); s += lin[f * 12 + i]; }
      const o = new Float32Array(12);
      if (prev) for (let i = 0; i < 12; i++) o[i] = Math.max(0, raw[i] - prev[i]);
      prev = raw;
      if (s < 0.02) continue;                                            // silenzio: saltato come dal vivo
      map[f] = frames.length;
      frames.push({ c: norma(raw.slice()), o: norma(o) });
    }
    // fotogramma (tra quelli non muti) di un istante in semiminime
    const fDi = q => { let f = Math.max(0, Math.min(nF - 1, Math.round(q * sq * fps))); while (f < nF - 1 && map[f] < 0) f++; return Math.max(0, map[f]); };
    frames.battute = P.misure.map(fDi);
    const giri = P.pagine.slice(1).map((m, k) => ({ p: k + 1, f: fDi(P.misure[m]) }));
    return { frames, giri, fDi, nPagine: P.pagine.length };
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
  /* Forma compatta per note.js e IndexedDB: vettore piatto di note, tre decimali. */
  function compatta(P) {
    const r = x => Math.round(x * 1000) / 1000;
    const C = { tempo: P.tempo, fine: r(P.fine), misure: P.misure.map(r), numeri: P.numeri, pagine: P.pagine, note: [].concat(...P.note.map(n => [r(n[0]), r(n[1]), n[2]])) };
    if (P.geo) C.geo = P.geo.map(g => g && [g[0], r(g[1]), r(g[2]), r(g[3]), r(g[4])]);
    return C;
  }

  return { INS, unisciPagine, compatta, leggiMusicXML, rifDaNote, fft, estrattore, impacchetta, spacchetta, dist, inseguitore, prova, inizioPagina, paginaDi };
})();
