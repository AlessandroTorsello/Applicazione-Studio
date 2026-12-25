/* Banco di prova del gira pagine su audio VERO di pianoforte (MAESTRO) con la partitura del catalogo (note.js dall'OMR).
   Esegue il motore dell'app (src/js/62-girapagine-motore.js, o una variante con --motore) senza toccarlo, e simula il ciclo
   del microfono e il giro delle pagine di 64-girapagine.js (lgStart/lgAuto: muti, fiducia > 0,3, mezza pagina, 2,5 s dopo un giro).
   Verità a terra: prepara.py (allineamento offline delle note del catalogo al MIDI dell'esecuzione, 10 fotogrammi al secondo).

   Uso: node banco.js --dati /tmp/gp --leggio /tmp/gp/leggio --casi op111_2014,mephisto_2009 [--rif app|vero|notevere|midi]
          [--audio pulito|<suffisso>] [--scenario intero|attacco|attacco_cieco] [--motore file.js] [--opz '{"lambda":0.97}']
          [--tempo 100] [--uscita file.json] [--discr]
   --rif app       note del catalogo al tempo dell'app (100, o --tempo)            (quello che fa l'app oggi)
         vero      note del catalogo al tempo medio vero dell'esecuzione
         notevere  note vere (MIDI dell'esecuzione) messe sulla griglia del catalogo, al tempo medio vero (niente errori OMR)
         midi      note e tempi veri dell'esecuzione (nessun errore di note né di tempo: tetto delle caratteristiche) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const QUI = __dirname, REPO = path.join(QUI, '../../..');

function argomenti() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); o[k] = (a[i + 1] && !a[i + 1].startsWith('--')) ? a[++i] : true; }
  return o;
}
function caricaMotore(file) {
  let src = fs.readFileSync(file, 'utf8');
  if (/\bGP_RETE\b/.test(src) && !/const GP_RETE/.test(src)) {   // prototipi con la rete: rete.js accanto al motore (o --rete)
    const r = process.env.GP_RETE_FILE || [path.join(path.dirname(file), 'rete.js'), path.join(path.dirname(file), '61-girapagine-rete.js')].find(f => fs.existsSync(f)) || '';
    src = (fs.existsSync(r) ? fs.readFileSync(r, 'utf8') : 'const GP_RETE = null;') + '\n' + src;
  }
  // solo per misurare: espone i costi accumulati D1 (non cambia il comportamento)
  src = src.replace('get pos() { return pos; }', 'get D() { return D1; }, get pos() { return pos; }');
  // non in un contesto vm: lì ogni accesso ai globali costa e i tempi per fotogramma risultano 3 volte più lunghi del vero
  return new Function(src + '\nreturn GPM;')();
}
function caricaNote(leggio, id) {
  const ctx = { window: {} }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(leggio, id, 'note.js'), 'utf8'), ctx);
  const P = JSON.parse(JSON.stringify(ctx.window.LEGGIO_NOTE[id]));
  const n = []; for (let i = 0; i + 2 < P.note.length; i += 3) n.push([P.note[i], P.note[i + 1], P.note[i + 2]]);
  P.note = n; return P;
}
function leggiWav(file) {
  const b = fs.readFileSync(file);
  let o = 12, sr = 0, data = null, bits = 16, ch = 1;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(o + 10); sr = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22); }
    if (id === 'data') { data = b.subarray(o + 8, o + 8 + n); }
    o += 8 + n + (n & 1);
  }
  if (bits !== 16 || ch !== 1) throw new Error('serve WAV mono 16 bit: ' + file);
  const x = new Float32Array(data.length / 2); for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(2 * i) / 32768;
  return { sr, x };
}
function scriviWav(file, { sr, x }) {
  const n = x.length, b = Buffer.alloc(44 + 2 * n); b.write('RIFF', 0); b.writeUInt32LE(36 + 2 * n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(2 * sr, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(2 * n, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(32767 * x[i]))), 44 + 2 * i); fs.writeFileSync(file, b);
}
function leggiMidiNote(file) {   // MIDI minimale (formato 0/1): note on/off con tempo; restituisce [[inizio s, fine s, midi]]
  const b = fs.readFileSync(file); let o = 0;
  const u32 = () => { const v = b.readUInt32BE(o); o += 4; return v; }, u16 = () => { const v = b.readUInt16BE(o); o += 2; return v; };
  if (b.toString('ascii', 0, 4) !== 'MThd') throw new Error('MIDI?'); o = 8; u16(); const ntr = u16(), div = u16(); o = 14;
  const ev = [];
  for (let t = 0; t < ntr; t++) {
    while (b.toString('ascii', o, o + 4) !== 'MTrk') o++;
    o += 4; const len = u32(), end = o + len; let tick = 0, run = 0;
    const vlq = () => { let v = 0, c; do { c = b[o++]; v = (v << 7) | (c & 127); } while (c & 128); return v; };
    while (o < end) {
      tick += vlq(); let st = b[o];
      if (st & 128) o++; else st = run;
      if (st === 0xff) { const ty = b[o++], l = vlq(); if (ty === 0x51) ev.push([tick, 'T', (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]]); o += l; continue; }
      if (st === 0xf0 || st === 0xf7) { o += vlq(); continue; }
      run = st; const hi = st & 0xf0;
      if (hi === 0x90 || hi === 0x80) { const p = b[o++], v = b[o++]; ev.push([tick, (hi === 0x90 && v > 0) ? 'on' : 'off', p]); }
      else if (hi === 0xc0 || hi === 0xd0) o += 1; else o += 2;
    }
    o = end;
  }
  ev.sort((a, c) => a[0] - c[0] || (a[1] === 'T' ? -1 : c[1] === 'T' ? 1 : 0));
  let us = 500000, lastT = 0, lastS = 0; const aperte = {}, note = [];
  for (const [tick, ty, v] of ev) {
    const s = lastS + (tick - lastT) * us / div / 1e6; lastT = tick; lastS = s;
    if (ty === 'T') us = v;
    else if (ty === 'on') { (aperte[v] = aperte[v] || []).push(s); }
    else if (aperte[v] && aperte[v].length) { const s0 = aperte[v].shift(); note.push([s0, s, v]); }
  }
  note.sort((a, c) => a[0] - c[0]);
  return note;
}

/* ---------- riferimenti ---------- */
function tempoVero(V) {   // semiminime al minuto suonate (avanzamenti positivi della posizione vera / durata del brano)
  let q = 0, prev = null;
  for (const x of V.pos_q) { if (x < 0) continue; if (prev != null && x > prev && x - prev < 4) q += x - prev; prev = x; }
  return 60 * q / (V.t_fine - V.t_inizio);
}
/* Note vere (MIDI di un'esecuzione) sulla posizione del catalogo in cui sono suonate: [semiminima, durata, midi]. Solo la prima volta: ripetizioni escluse. */
function noteSulCatalogo(P, V, midi) {
  const F = V.fps, pq = V.pos_q, note = []; let maxq = -1, lastK = -1;
  const qDi = t => { const x = t * F, k = Math.floor(x), a = pq[k], b = pq[k + 1]; if (a == null || a < 0) return b >= 0 ? b : -1; return b >= a && b - a < 2 ? a + (b - a) * (x - k) : a; };
  for (const [on, off, p] of midi) {
    if (on < V.t_inizio - 0.5 || on > V.t_fine + 0.5) continue;
    const q0 = qDi(on); if (q0 < 0) continue;
    const k = Math.round(on * F);
    for (let i = lastK + 1; i < k; i++) if (pq[i] >= 0) maxq = Math.max(maxq, pq[i]);
    lastK = Math.max(lastK, k - 1);
    if (q0 < maxq - 1) continue;
    let q1 = qDi(off); if (q1 < q0) q1 = q0 + 0.25;
    note.push([q0, Math.max(0.05, q1 - q0), p]);
  }
  return note;
}
function costruisciRif(GPM, tipo, P, V, fps, opz) {
  let Pr = P, qpm, mappaQ = null;
  if (tipo === 'app') qpm = opz.tempo ? Number(opz.tempo) : (P.tempo || 100);
  else qpm = tempoVero(V);
  const daAltro = tipo.startsWith('note_di:');   // note vere prese da UN'ALTRA esecuzione dello stesso brano (V e MIDI di quella), al tempo dell'app
  if (daAltro) { V = opz.altro.V; qpm = opz.tempo ? Number(opz.tempo) : (P.tempo || 100); }
  if (tipo === 'notevere' || tipo === 'midi' || daAltro) {
    const midi = leggiMidiNote(daAltro ? opz.altro.midi : opz.midiFile);
    const F = V.fps, pq = V.pos_q;
    const qDi = t => { const k = Math.round(t * F); return k >= 0 && k < pq.length ? pq[k] : -1; };
    if (tipo === 'notevere' || daAltro) {
      const note = noteSulCatalogo(P, V, midi);
      Pr = Object.assign({}, P, { note });
    } else {
      // tempi veri: 1 semiminima = 1 secondo (tempo 60), dall'inizio del brano
      const t0 = V.t_inizio - 0.3;
      const note = midi.filter(n => n[0] >= t0 && n[0] <= V.t_fine + 0.5).map(([on, off, p]) => [on - t0, off - on, p]);
      Pr = { note, misure: [0], numeri: ['1'], pagine: [0], tempo: 60, fine: V.t_fine - t0 + 1 };
      qpm = 60;
      mappaQ = s => qDi(s + t0);   // secondo del riferimento -> semiminima del catalogo
    }
  }
  const X = GPM.rifDaNote(Pr, fps, { tempo: qpm });
  // fotogramma del riferimento -> semiminima (del riferimento)
  const nR = X.frames.length, qOf = new Float64Array(nR).fill(-1), sq = 60 / qpm;
  const nF = Math.ceil((Pr.fine * sq + 1) * fps);
  for (let f = 0; f < nF; f++) { const j = X.fDi(f / fps / sq); if (j >= 0 && j < nR && qOf[j] < 0) qOf[j] = f / fps / sq; }
  for (let j = 1; j < nR; j++) if (qOf[j] < 0) qOf[j] = qOf[j - 1];
  const qCat = mappaQ ? j => mappaQ(qOf[j]) : j => qOf[j];
  // inizi di pagina in fotogrammi: dal catalogo (per «midi» dalla prima volta che la verità entra nella pagina)
  let giri = X.giri;
  if (tipo === 'midi') {
    giri = [];
    for (let k = 1; k < P.pagine.length; k++) {
      const i = V.pagina.findIndex(x => x === k); if (i < 0) continue;
      giri.push({ p: k, f: X.fDi(i / V.fps - (V.t_inizio - 0.3)) });
    }
  }
  return { frames: X.frames, giri, nRif: nR, qCat, qpm, fDi: X.fDi, P: Pr };
}

/* ---------- una esecuzione simulata come nell'app ---------- */
function battutaDi(mis, q) { let lo = 0, hi = mis.length - 1; if (q < mis[0]) return 0; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (mis[m] <= q) lo = m; else hi = m - 1; } return lo; }
function paginaDiBattuta(pag, b) { let k = 0; while (k + 1 < pag.length && pag[k + 1] <= b) k++; return k; }

function simula(GPM, R, P, V, audio, opz) {
  const { sr, x } = audio, E = opz.E || GPM.estrattore(sr), fps = E.fps;
  const nPag = P.pagine.length;
  const t0 = opz.t0, t1 = opz.t1;
  const p0 = opz.paginaAperta != null ? opz.paginaAperta : 0;
  const insOpz = Object.assign({ fps, da: GPM.inizioPagina(R.giri, p0, nPag, R.nRif), a: p0 + 1 < nPag ? GPM.inizioPagina(R.giri, p0 + 1, nPag, R.nRif) : R.nRif }, opz.motore || {});
  const ins = GPM.inseguitore(R.frames, insOpz);
  if (opz.passaggio) ins.passaggio(...opz.passaggio);   // 5.4.0: il frammento è noto
  let riprese = 0;
  const pr = Object.assign({ meta: true, anticipo: 1, sicura: 0.7, sicura1: 0.5, attesa: 1 }, opz.pref || {});
  const LG = { p: p0, sopra: false, ultimoGiro: null };
  const A = { muti: 0, muto: false };
  const inizio = p => GPM.inizioPagina(R.giri, p, nPag, R.nRif);
  const vai = (p, sopra) => { p = Math.max(0, Math.min(nPag - 1, p)); if (p === LG.p && !!sopra === !!LG.sopra) return; LG.p = p; LG.sopra = !!sopra; };
  let qPrec = p0, qDa = 0;
  function lgAutoNuovo(ora) {   // regola proposta (DIAGNOSI § B): la pagina segue la posizione, avanti e indietro, solo quando il motore è sicuro
    const pos = ins.pos, p = LG.p, f = ins.fiducia;
    const ini = inizio(p), next = p < nPag - 1 ? inizio(p + 1) : Infinity, marg = Math.round(0.5 * fps * Math.max(0.3, ins.tempo));
    const q = pos >= ini - marg && pos < next ? p : GPM.paginaDi(R.giri, pos, nPag, R.nRif, 0);
    if (q !== qPrec) { qPrec = q; qDa = ora; }
    if (q !== p) { if (f > (q === p + 1 ? pr.sicura1 : pr.sicura) && ora - qDa >= (ins.saltato || q !== p + 1 ? pr.attesa * 1000 : 0)) { vai(q, false); LG.ultimoGiro = ora; } return; }
    if (pr.meta && !LG.sopra && p < nPag - 1 && pos >= ini + 0.55 * (next - ini) && f > pr.sicura1) LG.sopra = true;
  }
  /* 5.3.1: agganciato, la pagina segue il cursore (solo avanti); appena si aggancia va alla pagina del punto trovato */
  function lgAderente() {
    if (ins.modo !== 'segue') return;
    if (ins.riprese > riprese) { riprese = ins.riprese; }
    const q = GPM.paginaDi(R.giri, ins.pos, nPag, R.nRif, 0);
    if (q !== LG.p) vai(q, false); else if (pr.meta && LG.p < nPag - 1) LG.sopra = ins.pos >= inizio(LG.p) + 0.3 * (inizio(LG.p + 1) - inizio(LG.p));
  }
  function lgAuto(ora) {
    if (ins.silenzio) return lgAderente();
    if (pr.nuovo) return lgAutoNuovo(ora);
    const pos = ins.pos;
    if (ins.saltato) { const q = GPM.paginaDi(R.giri, pos, nPag, R.nRif, 0); if (q !== LG.p) vai(q, false); return; }
    if (LG.ultimoGiro != null && ora - LG.ultimoGiro < 2500) return;
    const p = LG.p; if (p >= nPag - 1) return;
    const ini = inizio(p), next = inizio(p + 1), ant = Math.round(pr.anticipo * fps);
    if (pr.due) { if (pos >= next + Math.round(1.5 * fps) && ins.fiducia > 0.3) { vai(p + 1, false); LG.ultimoGiro = ora; } return; }
    if (pr.meta && !LG.sopra && pos >= ini + 0.55 * (next - ini) && pos < next && ins.fiducia > 0.3) { LG.sopra = true; return; }
    if (pos >= next - (pr.meta ? 0 : ant) && ins.fiducia > 0.3) { vai(p + 1, false); LG.ultimoGiro = ora; }
  }
  const i0 = Math.max(0, Math.round(t0 * sr)), i1 = Math.min(x.length, Math.round(t1 * sr));
  const blocco = Math.round(2048 * sr / 48000);   // ScriptProcessor 2048 a 48 kHz
  const traccia = [];   // [t, paginaApp, sopra, battutaMotore, fiducia, muto, saltato]
  let nf = 0, tPasso = 0, nPassi = 0;
  const discr = [];
  for (let i = i0; i < i1; i += blocco) {
    const fs_ = E.push(x.subarray(i, Math.min(i1, i + blocco)));
    for (const f of fs_) {
      const t = t0 + (nf * E.H + E.N) / sr; nf++;
      let salto = false;
      // pref.sempre = secondi (5.3.2, «Ascolta sempre»): chi suona non preme, gira solo se la pagina aperta non è quella; dopo una pausa così lunga l'app cerca da sola
      // tasto «Trova» con la pagina giusta aperta, a certi istanti (studio: a ogni attacco)
      if (opz.preme && opz.preme.length && t >= opz.preme[0].t) { const q = opz.preme.shift().p; if (!pr.sempre || LG.p !== q) { LG.p = q; LG.sopra = false; ins.cerca(inizio(q), q + 1 < nPag ? inizio(q + 1) : R.nRif); } }
      if (pr.sempre && !f.muto && A.muti >= pr.sempre * fps && ins.modo === 'segue') { const q = LG.p; ins.cerca(inizio(q), q + 1 < nPag ? inizio(q + 1) : R.nRif, ins.punto); }
      if (f.muto) { A.muti++; if (A.muti === 8) A.muto = true; if (ins.silenzio) ins.silenzio(); if (ins.riprese > riprese) lgAderente(); }
      else {
        A.muto = false; A.muti = 0;
        const h = process.hrtime.bigint(); ins.passo(f); tPasso += Number(process.hrtime.bigint() - h); nPassi++;
        salto = ins.saltato;
        lgAuto(t * 1000);
        if (opz.discr && nPassi % 4 === 0) {
          const k = Math.round(t * V.fps), tq = k < V.pos_q.length ? V.pos_q[k] : -1;
          if (tq >= 0 && R.qInv) {
            const jv = R.qInv(tq, t), D = ins.D, w = Math.round(0.5 * fps), w2 = Math.round(4 * fps);
            if (jv >= 0) {
              let dv = Infinity, de = Infinity, dmin = Infinity;
              for (let j = 0; j < R.nRif; j++) { const v = D[j]; if (v < dmin) dmin = v; if (Math.abs(j - jv) <= w) { if (v < dv) dv = v; } else if (Math.abs(j - jv) > w2 && v < de) de = v; }
              // costo puntuale (senza DTW)
              let pv = Infinity, pe = Infinity;
              for (let j = 0; j < R.nRif; j++) { const v = GPM.dist(f, R.frames[j]); if (Math.abs(j - jv) <= w) { if (v < pv) pv = v; } else if (Math.abs(j - jv) > w2 && v < pe) pe = v; }
              discr.push([t, dv, de, pv, pe, ins.fiducia]);
            }
          }
        }
      }
      const bm = battutaDi(P.misure, Math.max(0, R.qCat(ins.pos)));
      traccia.push([t, LG.p, LG.sopra ? 1 : 0, bm, ins.fiducia, A.muto ? 1 : 0, salto ? 1 : 0, ins.pos, ins.modo === 'cerca' ? 1 : 0, ins.punto, ins.riprese || 0]);
    }
  }
  return { traccia, msPasso: nPassi ? tPasso / nPassi / 1e6 : 0, nRif: R.nRif, discr, fps, tempoFinale: ins.tempo, nPassi: ins.n };
}

/* ---------- metriche ---------- */
function metriche(S, P, V, opz) {
  const tr = S.traccia, F = V.fps;
  const vero = t => { const k = Math.round(t * F); return k >= 0 && k < V.pagina.length ? [V.pagina[k], V.battuta[k], V.pos_q[k]] : [-1, -1, -1]; };
  let n = 0, okP = 0, vis = 0, okPos = 0, b1 = 0, b2 = 0, fid = [], f03 = 0;
  for (const [t, p, so, bm, fi, mu] of tr) {
    const [tp, tb] = vero(t); if (tp < 0) continue;
    n++; if (p === tp) okP++; if (p === tp || (so && p + 1 === tp)) vis++;
    if (paginaDiBattuta(P.pagine, bm) === tp) okPos++;
    const db = Math.abs(bm - tb); if (db <= 1) b1++; if (db <= 2) b2++;
    if (!mu) { fid.push(fi); if (fi > 0.3) f03++; }
  }
  // giri veri (in avanti di una pagina) e giri del motore
  const giriVeri = []; let prev = -1;
  for (let k = 0; k < V.pagina.length; k++) { const p = V.pagina[k]; if (p < 0) continue; const t = k / F; if (t < opz.t0 || t > opz.t1) { prev = p; continue; } if (prev >= 0 && p !== prev) giriVeri.push({ t, da: prev, a: p }); prev = p; }
  const giriApp = []; for (let i = 1; i < tr.length; i++) if (tr[i][1] !== tr[i - 1][1]) giriApp.push({ t: tr[i][0], da: tr[i - 1][1], a: tr[i][1] });
  const err = [];
  let mancati = 0;
  for (const g of giriVeri) {
    if (g.a !== g.da + 1) continue;   // ripetizioni: misurate a parte
    const m = giriApp.find(x => x.a === g.a && !x.usato && x.t > g.t - 10 && x.t < g.t + 15);
    if (m) { m.usato = true; err.push(+(m.t - g.t).toFixed(2)); } else { err.push(null); mancati++; }
  }
  const sbagliati = giriApp.filter(g => { for (let u = g.t - 3; u <= g.t + 3; u += 0.1) if (vero(u)[0] === g.a) return false; return true; }).length;
  fid.sort((a, b) => a - b);
  const q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN;
  const buoni = err.filter(e => e != null && e >= -4 && e <= 1.5).length;
  const out = {
    n, pagina: okP / n, visibile: vis / n, pagPos: okPos / n, entro1: b1 / n, entro2: b2 / n,
    fidMed: q(fid, 0.5), fidOltre03: fid.length ? f03 / fid.length : 0,
    giri: err.length, giriBuoni: buoni, mancati, sbagliati, errGiri: err, msPasso: S.msPasso, nRif: S.nRif
  };
  if (S.discr && S.discr.length) {
    const d = S.discr; const r = d.map(x => x[1] / Math.max(1e-9, x[2])), rp = d.map(x => x[3] - x[4]);
    out.discr = { n: d.length, dtwVeroMeglio: d.filter(x => x[1] < x[2]).length / d.length, rappMed: q(r.slice().sort((a, b) => a - b), 0.5),
      puntVeroMeglio: d.filter(x => x[3] < x[4]).length / d.length, dPuntVero: q(d.map(x => x[3]).sort((a, b) => a - b), 0.5), dPuntAltrove: q(d.map(x => x[4]).sort((a, b) => a - b), 0.5),
      costoVivoVero: q(d.map(x => x[1] * 0.03).sort((a, b) => a - b), 0.5) };
  }
  return out;
}

/* ---------- scenari ---------- */
function attacchi(V, P, n, seme) {   // istanti di inizio battuta scelti a caso ma riproducibili, lontani dai bordi
  let s = seme || 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cand = [];
  for (let k = 1; k < V.battuta.length; k++) if (V.battuta[k] >= 0 && V.battuta[k] !== V.battuta[k - 1] && V.battuta[k - 1] >= 0 && V.battuta[k] === V.battuta[k - 1] + 1) cand.push(k / V.fps);
  const ok = cand.filter(t => t > V.t_inizio + 10 && t < V.t_fine - 70);
  const out = []; for (let i = 0; i < n && ok.length; i++) out.push(ok[Math.floor(rnd() * ok.length)]);
  return out.sort((a, b) => a - b);
}
function ritrovo(S, P, V, ta) {   // secondi dall'attacco al primo istante da cui la battuta resta entro ±2 per 3 s (e pagina dell'app giusta)
  const tr = S.traccia, F = V.fps;
  const vero = t => { const k = Math.round(t * F); return k >= 0 && k < V.battuta.length ? [V.pagina[k], V.battuta[k]] : [-1, -1]; };
  let inizio = null;
  for (const [t, p, so, bm, fi, mu] of tr) {
    if (mu) continue;
    const [tp, tb] = vero(t); if (tb < 0) continue;
    const ok = Math.abs(bm - tb) <= 2 && (p === tp || (so && p + 1 === tp));
    if (ok) { if (inizio == null) inizio = t; if (t - inizio >= 3) return +(inizio - ta).toFixed(1); } else inizio = null;
  }
  return null;
}

/* ---------- principale ---------- */
function main() {
  const o = argomenti();
  const DATI = o.dati || '/tmp/gp', LEGGIO = o.leggio || path.join(DATI, 'leggio');
  const corpus = JSON.parse(fs.readFileSync(path.join(QUI, 'corpus.json'), 'utf8'));
  const GPM = caricaMotore(o.motore || path.join(REPO, 'src/js/62-girapagine-motore.js'));
  const casi = (o.casi || corpus.esecuzioni.map(e => e.nome).join(',')).split(',');
  const tipoRif = o.rif || 'app', scen = o.scenario || 'intero';
  const motoreOpz = o.opz ? JSON.parse(o.opz) : {};
  const pref = o.pref ? JSON.parse(o.pref) : {};
  const ris = [];
  for (const nome of casi) {
    const e = corpus.esecuzioni.find(x => x.nome === nome); if (!e) { console.error('caso?', nome); continue; }
    const V = JSON.parse(fs.readFileSync(path.join(DATI, 'verita', nome + '.json'), 'utf8'));
    const P = caricaNote(LEGGIO, e.brano);
    const base = path.basename(e.audio).replace('.wav', '');
    const suf = o.audio && o.audio !== 'pulito' ? '_' + o.audio : '';
    const audio = leggiWav(path.join(DATI, 'audio' + (suf ? '_degradato' : ''), base + '_24k' + suf + '.wav'));
    const fps = GPM.estrattore(audio.sr).fps;
    const R = costruisciRif(GPM, tipoRif, P, V, fps, { tempo: o.tempo, midiFile: path.join(DATI, 'midi', base + '.midi') });
    if (o.discr) {
      // semiminima del catalogo -> fotogramma del riferimento (per «midi»: dal tempo)
      if (tipoRif === 'midi') R.qInv = (q, t) => R.fDi(t - (V.t_inizio - 0.3));
      else R.qInv = q => R.fDi(q);
    }
    const t0 = Math.max(0, V.t_inizio - 2), t1 = V.t_fine + 2;
    const t_ = Date.now();
    if (scen === 'intero') {
      const S = simula(GPM, R, P, V, audio, { t0, t1, motore: motoreOpz, pref, discr: o.discr });
      const M = metriche(S, P, V, { t0, t1 });
      M.caso = nome; M.rif = tipoRif; M.qpmRif = Math.round(R.qpm); M.qpmVero = Math.round(tempoVero(V)); M.audio = o.audio || 'pulito';
      M.sec = (Date.now() - t_) / 1000;
      // tempo che l'app salverebbe in lgStop
      M.tempoSalvato = S.nPassi > 200 ? Math.round(R.qpm * Math.max(0.5, Math.min(2, S.tempoFinale || 1))) : null;
      ris.push(M);
      console.log(`${nome.padEnd(18)} rif ${tipoRif.padEnd(8)} ${String(M.qpmRif).padStart(3)}/${String(M.qpmVero).padStart(3)} qpm  pagina ${(100 * M.pagina).toFixed(0).padStart(3)}%  visibile ${(100 * M.visibile).toFixed(0).padStart(3)}%  pag.pos ${(100 * M.pagPos).toFixed(0).padStart(3)}%  ±1b ${(100 * M.entro1).toFixed(0).padStart(3)}%  ±2b ${(100 * M.entro2).toFixed(0).padStart(3)}%  giri ${M.giriBuoni}/${M.giri} (mancati ${M.mancati}, sbagliati ${M.sbagliati})  fid med ${M.fidMed.toFixed(2)} >0,3 ${(100 * M.fidOltre03).toFixed(0)}%  ${M.msPasso.toFixed(2)} ms/fot (${M.nRif} fot. rif)` + (M.discr ? `  | DTW vero<altrove ${(100 * M.discr.dtwVeroMeglio).toFixed(0)}% rapp ${M.discr.rappMed.toFixed(2)} punt ${(100 * M.discr.puntVeroMeglio).toFixed(0)}% (${M.discr.dPuntVero.toFixed(2)} vs ${M.discr.dPuntAltrove.toFixed(2)}) costo vivo ${M.discr.costoVivoVero.toFixed(2)}` : ''));
    } else {
      const cieco = scen === 'attacco_cieco';
      const T = attacchi(V, P, Number(o.n || 6), Number(o.seme || 1));
      const rit = [];
      for (const ta of T) {
        const k = Math.round(ta * V.fps), pv = V.pagina[k];
        const S = simula(GPM, R, P, V, audio, { t0: ta, t1: Math.min(V.t_fine, ta + Number(o.durata || 60)), motore: motoreOpz, pref, paginaAperta: cieco ? 0 : pv });
        const M = metriche(S, P, V, { t0: ta, t1: ta + 60 });
        rit.push({ ta, battuta: V.battuta[k], pagina: pv, ritrovo: ritrovo(S, P, V, ta), entro2: M.entro2, pagina_ok: M.pagina });
      }
      const r = { caso: nome, rif: tipoRif, scenario: scen, audio: o.audio || 'pulito', attacchi: rit };
      ris.push(r);
      console.log(`${nome.padEnd(18)} ${scen} rif ${tipoRif}: ritrovato in ${rit.map(x => x.ritrovo == null ? 'mai' : x.ritrovo + 's').join(', ')}  | ±2b ${rit.map(x => (100 * x.entro2).toFixed(0)).join(',')}%`);
    }
  }
  if (o.uscita) fs.writeFileSync(o.uscita, JSON.stringify(ris, null, 1));
}
if (require.main === module) main();
module.exports = { caricaMotore, caricaNote, leggiWav, scriviWav, leggiMidiNote, noteSulCatalogo, costruisciRif, simula, metriche, tempoVero, attacchi, ritrovo };
