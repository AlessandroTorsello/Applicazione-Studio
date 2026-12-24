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
      return { c: norma(raw.slice()), o: norma(o), db, muto };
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

  /* Inseguitore. rif = fotogrammi del riferimento (solo non muti); opz.fps = fotogrammi al secondo */
  function inseguitore(rif, opz) {
    opz = opz || {};
    const N = rif.length, fps = opz.fps || FPS_RIF;
    const LAM = opz.lambda || 0.97, FERMO = opz.fermo != null ? opz.fermo : 0.3;
    const INDIETRO = Math.round(1.5 * fps), AVANTI = Math.round(6 * fps), CONFERMA = Math.round(1.5 * fps);
    let D1 = new Float32Array(N), D2 = new Float32Array(N), D3 = new Float32Array(N), D4 = new Float32Array(N), C = new Float32Array(N);
    let dPrev = new Float32Array(N), dPrev2 = new Float32Array(N), dPrev3 = new Float32Array(N);
    const d = new Float32Array(N);
    const KT = opz.kTempo != null ? opz.kTempo : 0.5, STORIA = Math.round(4 * fps);
    // 5.2.2: quanto conta all'inizio la pagina aperta: poco, così un attacco da un punto qualsiasi si trova in 2-3 secondi;
    // passi 3× e 4× più lenti per lo studio molto lento, a basso costo solo quando il tempo stimato è già lento (SPEC § 28.2)
    const PRIMA = opz.prima != null ? opz.prima : 0.3, LENTO = opz.lento != null ? opz.lento : 0.05,
      LENTO_VIA = opz.lentoVia != null ? opz.lentoVia : 0.3, SOGLIA_LENTO = opz.sogliaLento || 0.8;
    let pos = 0, n = 0, cand = -1, candN = 0, fiducia = 0, saltato = false, r = 1, storia = [];
    // 5.2.3: salto lontano. Di norma: costo sotto 0,85 di quello del punto seguito per 1,5 s. Se però il punto seguito combacia
    // ancora bene (fiducia > 0,6), passaggi simili o uguali altrove non bastano: serve sotto 0,75 per 2,5 s.
    const RAPP = opz.rapporto || 0.85, FG = opz.fiduciaSalto != null ? opz.fiduciaSalto : 0.6, RAPP2 = opz.rapportoBene || 0.75, CONF2 = Math.round((opz.confermaBene || 2.5) * fps);
    function riparti(da) {
      pos = Math.max(0, Math.min(N - 1, Math.round(da || 0)));
      // all'inizio la posizione indicata è favorita, le altre costano in proporzione alla distanza
      const base = 0.5 / (1 - LAM);
      for (let i = 0; i < N; i++) { const pen = base + Math.min(1, Math.abs(i - pos) / (10 * fps)) * PRIMA * base; D1[i] = D2[i] = D3[i] = D4[i] = pen; dPrev[i] = dPrev2[i] = dPrev3[i] = 0.5; }
      cand = -1; candN = 0; n = 0; storia = [];
    }
    riparti(opz.da || 0);
    function passo(f) {
      for (let i = 0; i < N; i++) d[i] = dist(f, rif[i]);
      const l2 = LAM * LAM, l3 = l2 * LAM, l4 = l3 * LAM;
      // i passi molto lenti costano poco solo quando stai già suonando lento (altrimenti farebbero restare indietro)
      const LE = r < SOGLIA_LENTO ? LENTO : LENTO_VIA;
      for (let i = 0; i < N; i++) {
        let m = LAM * D1[i] + FERMO;                                   // fermo: il riferimento non avanza
        if (i >= 1) {
          m = Math.min(m, LAM * D1[i - 1],                             // diagonale
            l2 * D2[i - 1] + LAM * dPrev[i],                           // dal vivo 2× più lento
            l3 * D3[i - 1] + l2 * dPrev2[i] + LAM * dPrev[i] + LE,  // 3× e 4× più lento (studio molto lento)
            l4 * D4[i - 1] + l3 * dPrev3[i] + l2 * dPrev2[i] + LAM * dPrev[i] + 2 * LE);
          if (i >= 2) m = Math.min(m, LAM * D1[i - 2] + 0.5 * d[i - 1] - 0.5 * d[i]);   // dal vivo 2× più veloce: media dei due
          if (i >= 3) m = Math.min(m, LAM * D1[i - 3] + 0.1 + (d[i - 2] + d[i - 1] - 2 * d[i]) / 3);   // 3× (tempo scritto molto più lento del tuo)
        }
        C[i] = d[i] + m;
      }
      const t = D4; D4 = D3; D3 = D2; D2 = D1; D1 = C; C = t;
      const u = dPrev3; dPrev3 = dPrev2; dPrev2 = dPrev; dPrev = u; dPrev.set(d);
      n++;
      // minimo vicino e minimo globale
      const a = Math.max(0, pos - INDIETRO), b = Math.min(N - 1, pos + AVANTI);
      // a parità di costo (passi ripetuti, note tenute) vince il punto più vicino a dove porterebbe il tempo attuale
      const att = pos + r;
      let loc = a, best = Infinity;
      for (let i = a; i <= b; i++) { const v = D1[i] + KT * Math.abs(i - att) / fps; if (v < best) { best = v; loc = i; } }
      let glo = 0; for (let i = 0; i < N; i++) if (D1[i] < D1[glo]) glo = i;
      saltato = false;
      const bene = FG > 0 && n > 3 * fps && fiducia > FG;
      if ((glo < a || glo > b) && D1[glo] < (bene ? RAPP2 : RAPP) * D1[loc]) {
        if (cand >= 0 && Math.abs(glo - cand) < 2 * fps) candN++; else candN = 1;
        cand = glo;
        if (candN >= (bene ? CONF2 : CONFERMA)) { pos = glo; candN = 0; cand = -1; saltato = true; }
        else pos = loc;
      } else { cand = -1; candN = 0; pos = loc; }
      // tempo: rapporto tra fotogrammi di riferimento e dal vivo negli ultimi 4 secondi
      if (saltato) storia = [];
      storia.push(pos); if (storia.length > STORIA) storia.shift();
      if (storia.length > fps) r = Math.max(0.2, Math.min(3, (storia[storia.length - 1] - storia[0]) / (storia.length - 1)));
      // fiducia: quanto il costo qui è più basso della mediana del riferimento (0-1)
      const vivo = D1[pos] * (1 - LAM);
      fiducia = Math.max(0, Math.min(1, (0.55 - vivo) / 0.35));
      return pos;
    }
    return {
      passo, riparti,
      get pos() { return pos; }, get tempo() { return r; }, get fiducia() { return fiducia; }, get saltato() { return saltato; }, get n() { return n; }
    };
  }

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

  return { unisciPagine, compatta, leggiMusicXML, rifDaNote, fft, estrattore, impacchetta, spacchetta, dist, inseguitore, prova, inizioPagina, paginaDi };
})();
