/* Banco di prova completo: esecuzione intera, attacchi alla cieca, studio (spezzoni ripetuti). Per qualsiasi motore con la
   stessa API (5.2.3 o prototipi). Uso:
   node prova.js --motore <file.js> --casi a,b|tutti|taratura|verifica --scenari intero,cieco,giusta,pratica [--audio pulito|stanza|...]
        [--opz '{"beta":0.6}'] [--pref '{"nuovo":true}'] [--tempo 100] [--rif app|vero|notevere] [--n 8] [--cache] [--uscita f.json]
   cieco = attacco da una battuta a caso con aperta la PRIMA pagina; giusta = idem con aperta la pagina giusta.
   pratica = 5 episodi: 4-14 s di musica ripetuti 2-4 volte (a volte interrotti a metà) con pause
   (4 volte su 10 brevissime, 0,3-1,2 s; se no 1,5-5 s), poi si passa altrove.
   frammento (5.4.0) = studio dentro un circuito: un frammento di 4-16 battute a caso, 5 ripetizioni (intere, interrotte, da due battute
   prima, da metà) con pause come sopra, e l'ultima prosegue per 6 battute oltre la fine. --modo passaggio (il motore sa il frammento) |
   sempre (non lo sa, cerca dopo 1,2 s di pausa, chi suona gira se serve) | tasto (preme a ogni ripresa). --seme, --np.
   dritto = passaggio impostato ma si suona di fila dall'inizio del frammento, per 120 s o fino al primo ritornello: ogni ripartenza è un errore. */
const fs = require('fs'), path = require('path'), B = require('./banco.js');
const a = process.argv.slice(2), o = {}; for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
const DATI = o.dati || '/tmp/gp', corpus = JSON.parse(fs.readFileSync(o.corpus || path.join(__dirname, 'corpus.json'), 'utf8'));
const TARATURA = ['arietta_2014', 'mephisto_2009', 'scriabin28_2011', 'rach39-6_2008', 'chopin25-7_2004a'];
const casi = o.corpus && ['taratura', 'verifica', 'duo'].includes(o.casi) ? corpus.esecuzioni.filter(e => e.gruppo === o.casi).map(e => e.nome) : !o.casi || o.casi === 'tutti' ? corpus.esecuzioni.map(e => e.nome) : o.casi === 'taratura' ? TARATURA : o.casi === 'verifica' ? corpus.esecuzioni.map(e => e.nome).filter(n => !TARATURA.includes(n)) : o.casi.split(',');
const MOT = path.resolve(o.motore || path.join(__dirname, '../../../src/js/62-girapagine-motore.js')), GPM = B.caricaMotore(MOT);
const scen = (o.scenari || 'intero,cieco,pratica').split(','), OPZ = o.opz ? JSON.parse(o.opz) : {}, PREF = o.pref ? JSON.parse(o.pref) : {}, cond = o.audio || 'pulito';
let seme = 1; const rnd = () => (seme = (seme * 16807) % 2147483647) / 2147483647, tra = (x, y) => x + rnd() * (y - x);

/* --stanza: nelle pause si sente la stanza della registrazione (il secondo più quieto, ripetuto alternando il verso), non il silenzio digitale:
   su un telefono vero il fondo non sparisce quando smetti */
function fondoVero({ sr, x }) {
  const n = sr, h = sr >> 2; let best = Infinity, b0 = 0;
  for (let i = 0; i + n <= x.length; i += h) { let e = 0, z = 0; for (let k = 0; k < n; k += 3) { const v = x[i + k]; e += v * v; if (v === 0) z++; } if (z < n / 30 && e < best) { best = e; b0 = i; } }
  const g = x.slice(b0, b0 + n); return m => { const y = new Float32Array(m); for (let i = 0; i < m; i++) { const u = i % (2 * n); y[i] = g[u < n ? u : 2 * n - 1 - u]; } return y; };
}
const quiete = (audio, m) => { if (o.stanza) return (audio.fondo = audio.fondo || fondoVero(audio))(m); const y = new Float32Array(m); for (let i = 0; i < m; i++) y[i] = (rnd() - 0.5) * 6e-4; return y; };
function pratica(V, audio, s) {   // spezzoni di audio vero -> esecuzione di studio, con la sua verità
  seme = 1000 + 77 * s; for (let i = 0; i < 5; i++) rnd();
  const { sr, x } = audio, F = V.fps, bar = [];
  for (let k = 1; k < V.battuta.length; k++) if (V.battuta[k] >= 0 && V.battuta[k] === V.battuta[k - 1] + 1) bar.push(k / F);
  const pezzi = [], T = { fps: F, pos_q: [], battuta: [], pagina: [] }, attacchi = []; let t = 0, i0 = Math.floor(tra(0.05, 0.6) * bar.length);
  const muto = d => { const n = Math.round(d * F) / F, y = quiete(audio, Math.round(n * sr)); pezzi.push(y); for (let k = 0; k < Math.round(n * F); k++) { T.pos_q.push(-1); T.battuta.push(-1); T.pagina.push(-1); } t += n; };
  muto(1.5);
  for (let e = 0; e < 5; e++) {
    const ta = bar[i0], dur = tra(4, 14); let i1 = i0 + 1; while (i1 < bar.length - 1 && bar[i1] < ta + dur) i1++;
    const rip = 2 + Math.floor(rnd() * 3);
    for (let r = 0; r < rip; r++) {
      const tb = rnd() < 0.35 ? ta + (bar[i1] - ta) * tra(0.4, 0.9) : bar[i1], k0 = Math.round((ta - 0.1) * F), k1 = Math.round(tb * F), y = x.slice(Math.round(k0 / F * sr), Math.round(k1 / F * sr)), nf = Math.round(0.03 * sr);
      for (let i = 0; i < nf; i++) { y[i] *= i / nf; y[y.length - 1 - i] *= i / nf; }
      attacchi.push({ t, tipo: e === 0 && r === 0 ? 'inizio' : r === 0 ? 'altrove' : 'ripete', dur: (k1 - k0) / F }); pezzi.push(y); t += (k1 - k0) / F;
      for (let k = k0; k < k1; k++) { T.pos_q.push(V.pos_q[k]); T.battuta.push(V.battuta[k]); T.pagina.push(V.pagina[k]); }
      muto(rnd() < 0.4 ? tra(0.3, 1.2) : tra(1.5, 5));   // spesso si riattacca subito
    }
    i0 = rnd() < 0.5 ? Math.min(bar.length - 12, i1) : Math.floor(tra(0.02, 0.9) * bar.length); i0 = Math.max(0, i0);
  }
  const n = pezzi.reduce((s, p) => s + p.length, 0), y = new Float32Array(n); let q = 0; for (const p of pezzi) { y.set(p, q); q += p.length; }
  T.t_inizio = 0; T.t_fine = t; return { audio: { sr, x: y }, V: T, attacchi, pagina0: T.pagina.find(p => p >= 0) };
}
/* un frammento ripetuto: [audio, verità, riprese, prima battuta, battuta dopo l'ultima] */
function frammento(V, P, audio, s) {
  seme = 5000 + 7919 * Number(o.seme || 1) + 131 * s; for (let i = 0; i < 5; i++) rnd();
  const { sr, x } = audio, F = V.fps, tr = []; let c = null;   // tratti in cui le battute si seguono una per una: [battuta, secondo]
  for (let k = 1; k < V.battuta.length; k++) { const b = V.battuta[k], a = V.battuta[k - 1]; if (b === a) continue; if (b >= 0 && b === a + 1) { if (!c) tr.push(c = []); c.push([b, k / F]); } else c = null; }
  const buoni = tr.filter(t => t.length >= 14); let t, n, i0; for (let g = 0; g < 200; g++) { t = buoni[Math.floor(rnd() * buoni.length)]; n = 4 + Math.floor(rnd() * 13); i0 = 2 + Math.floor(rnd() * (t.length - n - 9)); if (i0 >= 2 && i0 + n + 6 < t.length && t[i0 + n][1] - t[i0][1] < 60 && t[i0 + n][1] - t[i0][1] > 5) break; }
  const pezzi = [], T = { fps: F, pos_q: [], battuta: [], pagina: [] }, attacchi = []; let q = 0; const B1 = i0 + n;
  const muto = d => { const m = Math.round(d * F), y = quiete(audio, Math.round(m / F * sr)); pezzi.push(y); for (let k = 0; k < m; k++) { T.pos_q.push(-1); T.battuta.push(-1); T.pagina.push(-1); } q += m / F; };
  const suona = (ta, tb, tipo) => { const k0 = Math.round((ta - 0.1) * F), k1 = Math.round(tb * F), y = x.slice(Math.round(k0 / F * sr), Math.round(k1 / F * sr)), nf = Math.round(0.03 * sr); for (let i = 0; i < nf; i++) { y[i] *= i / nf; y[y.length - 1 - i] *= i / nf; }
    attacchi.push({ t: q, tipo, dur: (k1 - k0) / F }); pezzi.push(y); q += (k1 - k0) / F; for (let k = k0; k < k1; k++) { T.pos_q.push(V.pos_q[k]); T.battuta.push(V.battuta[k]); T.pagina.push(V.pagina[k]); } };
  muto(1.5);
  for (let r = 0; r < 5; r++) {
    const u = rnd(), da = u < 0.7 || r === 4 ? i0 : u < 0.85 ? i0 - 1 - Math.floor(rnd() * 2) : i0 + 1 + Math.floor(rnd() * n * 0.6), fine = t[r === 4 ? Math.min(t.length - 1, B1 + 6) : B1][1];
    const meta = r < 4 && rnd() < 0.3, tb = meta ? t[da][1] + (fine - t[da][1]) * tra(0.3, 0.9) : fine;
    suona(t[da][1], tb, r === 0 ? 'prima' : da < i0 ? 'prima_batt' : da > i0 ? 'da_meta' : attacchi.pausa < 1.3 ? 'subito' : 'pausa'); if (r === 4) break;
    muto(attacchi.pausa = rnd() < 0.4 ? tra(0.3, 1.2) : tra(1.5, 5));
  }
  muto(1); const L = new Float32Array(pezzi.reduce((a, p) => a + p.length, 0)); let w = 0; for (const p of pezzi) { L.set(p, w); w += p.length; }
  T.t_inizio = 0; T.t_fine = q; return { audio: { sr, x: L }, V: T, attacchi, b0: t[i0][0], b1: t[i0][0] + n, t0: t[i0][1], pagina0: T.pagina.find(p => p >= 0) };
}
/* riprese: quando il motore, agganciato, sta entro una battuta (per almeno 1 s o fino alla fine); ritorni sbagliati del punto */
function misuraFrammento(S, V, attacchi) {
  const F = V.fps, bat = t => { const b = V.battuta[Math.round(t * F)]; return b == null ? -1 : b; }, at = attacchi.map(x => {
    let ini = null, b2 = false, ultimo = x.t; for (const v of S.traccia) { const t = v[0]; if (t < x.t || t > x.t + x.dur || v[5]) continue; const tb = bat(t); if (tb < 0) continue; ultimo = t; const d = v[8] ? 99 : Math.abs(v[3] - tb); if (d <= 2) b2 = true; if (d <= 1) { if (ini == null) ini = t; if (t - ini >= 1) break; } else ini = null; }
    return { tipo: x.tipo, dur: x.dur, r: ini != null ? ini - x.t : null, b2 }; });
  let falsi = 0, lontani = 0, ag = 0, n = 0, b1 = 0; const tr = S.traccia;
  for (let i = 1; i < tr.length; i++) { const t = tr[i][0], salto = tr[i][10] > tr[i - 1][10], preso = tr[i - 1][8] && !tr[i][8], tb = bat(t); if (tb >= 0) { n++; if (Math.abs(tr[i][3] - tb) <= 1) b1++; }
    if (salto && tb >= 0 && Math.abs(tr[i][3] - tb) > 2) { falsi++; if (Math.abs(tr[i - 1][3] - tb) <= 2) lontani++; if (o.dettagli) console.log(`   falso a ${t.toFixed(1)}s: ${tr[i - 1][3]}→${tr[i][3]} vera ${tb}`); } if (preso && tb >= 0 && Math.abs(tr[i][3] - tb) > 2) ag++; }
  return { at, falsi, lontani, agganciSbagliati: ag, b1: n ? b1 / n : 0 };
}
/* fotogrammi dell'estrattore in memoria su disco (solo motori con y/a), per tarare in fretta l'inseguitore */
const RETE = process.env.GP_RETE_FILE || [path.join(path.dirname(MOT), 'rete.js'), path.join(path.dirname(MOT), '61-girapagine-rete.js')].find(f => fs.existsSync(f)), haRete = !!GPM.spettrografo, tag = haRete && o.cache ? require('crypto').createHash('md5').update(fs.readFileSync(RETE)).update((fs.readFileSync(MOT, 'utf8').match(/function creaFFT[\s\S]*?const LIV/) || [''])[0]).digest('hex').slice(0, 8) : '';
function estrai(chiave, audio, t0) {
  if (!haRete || !o.cache) return null;
  const f = `${DATI}/cache/${tag}_${chiave}.f32`, L = 179; let D;
  if (!fs.existsSync(f)) {
    fs.mkdirSync(DATI + '/cache', { recursive: true }); const E = GPM.estrattore(audio.sr), v = []; let primo = -1, c = 0;
    for (let i = 0; i < audio.x.length; i += 1024) { c++; for (const q of E.push(audio.x.subarray(i, i + 1024))) { if (primo < 0) primo = c; const w = new Float32Array(L); w[0] = q.db; w[1] = q.muto ? 1 : 0; w[2] = c; if (!q.muto) { w.set(q.y, 3); w.set(q.a, 91); } v.push(w); } }
    D = new Float32Array(v.length * L); v.forEach((w, i) => D.set(w, i * L)); fs.writeFileSync(f + process.pid, Buffer.from(D.buffer)); fs.renameSync(f + process.pid, f);
  } else { const b = fs.readFileSync(f); D = new Float32Array(b.buffer, b.byteOffset, b.length / 4); }
  const { N, H, fps } = GPM.estrattore(audio.sr); let q = Math.round(t0 * audio.sr / H), resto = 0; const q0 = q;
  return { N, H, fps, push(x) { resto += x.length; const out = []; while (resto >= H) { resto -= H; const i = (q++ - 4) * L; const g = i >= 0 && i < D.length ? { db: D[i], muto: D[i + 1] > 0 || q - q0 < 5, n: q, y: D.subarray(i + 3, i + 91), a: D.subarray(i + 91, i + 179) } : { muto: true, n: q }; out.push(g); } return out; } };
}
/* quando perde il filo: più di 2 battute di errore per almeno 5 s. [secondo, battuta vera, battuta dell'app, durata] */
function perse(S, V) {
  const L = []; let da = null; const chiudi = t => { if (da && t - da[0] >= 5) L.push([Math.round(da[0]), da[1] + 1, da[2] + 1, Math.round(t - da[0])]); da = null; };
  for (const [t, , , bm, , mu] of S.traccia) { const tb = V.battuta[Math.round(t * V.fps)]; if (mu || tb == null || tb < 0) continue; if (Math.abs(bm - tb) > 2) { if (!da) da = [t, tb, bm]; } else chiudi(t); if (da) da.u = t; }
  if (da) chiudi(da.u); return L;
}
/* dove l'esecutore torna indietro o salta (ritornelli): lì chi suona gira a mano e preme il tasto */
function salti(V) {
  const L = []; let u = -1, ku = 0; V.pos_q.forEach((q, k) => { if (q < 0) return; if (u >= 0 && (q < u - 6 || (q > u + 12 && k - ku < 5))) L.push({ t: k / V.fps, p: V.pagina[k] }); u = q; ku = k; });   // in avanti dopo un buco della verità (registrazioni di telefono) non è un salto
  return L;
}
const ris = [], M = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN, pc = v => (100 * v).toFixed(0).padStart(3);
for (const nome of casi) {
  const e = corpus.esecuzioni.find(x => x.nome === nome), propria = fs.existsSync(`${DATI}/verita/${nome}_${cond}.json`), V = JSON.parse(fs.readFileSync(`${DATI}/verita/${nome}${propria ? '_' + cond : ''}.json`, 'utf8')), P0 = B.caricaNote(DATI + '/leggio', e.brano), P = !o.norisana && GPM.risana ? GPM.risana(P0) : P0;
  const base = path.basename(e.audio).replace('.wav', ''), suf = cond === 'pulito' ? '' : '_' + cond;
  intera = `${DATI}/audio${suf ? '_degradato' : ''}/${base}_24k${suf}.wav`,   // se c'è solo l'audio di studio degradato, basta quello
    audio = B.leggiWav(propria ? `${DATI}/audio_degradato/${nome}${suf}.wav` : fs.existsSync(intera) ? intera : `${DATI}/audio/${base}_24k.wav`), fps = GPM.estrattore(audio.sr).fps;
  // --rif altra: note vere prese da un'altra esecuzione dello stesso brano (i brani con una sola esecuzione si saltano)
  let rif = o.rif || 'app', altro = null;
  if (rif === 'altra') { const z = corpus.esecuzioni.find(x => x.brano === e.brano && x.nome !== nome); if (!z) continue; rif = 'note_di:' + z.nome; altro = { V: JSON.parse(fs.readFileSync(`${DATI}/verita/${z.nome}.json`, 'utf8')), midi: `${DATI}/midi/${path.basename(z.audio).replace('.wav', '')}.midi` }; }
  const R = B.costruisciRif(GPM, rif, P, V, fps, { tempo: o.tempo, midiFile: `${DATI}/midi/${base}.midi`, altro });
  const r = { caso: nome, audio: cond }; let riga = nome.padEnd(17);
  const sim = (au, VV, t0, t1, pag, ch, preme, extra) => { const S = B.simula(GPM, R, P, VV, au, { t0, t1, motore: OPZ, pref: extra && extra.pref || PREF, paginaAperta: pag, preme, passaggio: extra && extra.passaggio, E: estrai(ch, au, t0) }); return [S, B.metriche(S, P, VV, { t0, t1 })]; };
  for (const sc of scen) {
    if (sc === 'intero') {
      const [S, m] = sim(audio, V, Math.max(0, V.t_inizio - 2), V.t_fine + 2, propria ? Math.max(0, V.pagina.find(p => p >= 0)) : 0, `${propria ? nome : base}${suf}`, o.preme ? salti(V) : null);
      r.intero = { pagina: m.pagina, b2: m.entro2, giusti: m.giriBuoni, giri: m.giri, errGiri: m.errGiri, mancati: m.mancati, sbagliati: m.sbagliati, persa: perse(S, V), ms: m.msPasso, fid: m.fidMed, nRif: m.nRif };
      riga += ` | intero pag ${pc(m.pagina)} ±2b ${pc(m.entro2)} giri ${m.giriBuoni}/${m.giri} sbagl ${m.sbagliati} ${m.msPasso.toFixed(1)}ms` + (o.giri ? '  err ' + m.errGiri.join(' ') : '') + (o.perse ? '  perso a ' + r.intero.persa.map(x => `${x[0]}s(b${x[1]}→${x[2]})`).join(' ') : '');
      // calibrazione della fiducia: posizione giusta quando fiducia > 0.5 e quando <= 0.5
    } else if (sc === 'cieco' || sc === 'giusta') {
      const T = B.attacchi(V, P, Number(o.n || 8), Number(o.seme || 1)), L = [];
      for (const ta of T) { const k = Math.round(ta * V.fps), [S, m] = sim(audio, V, ta, Math.min(V.t_fine, ta + 60), sc === 'cieco' ? 0 : V.pagina[k], `${propria ? nome : base}${suf}`); L.push({ ta, b: V.battuta[k] + 1, r: B.ritrovo(S, P, V, ta), b2: m.entro2, pag: m.pagina, sb: m.sbagliati }); }
      r[sc] = L; riga += ` | ${sc} ${L.map(x => x.r == null ? 'mai' : x.r.toFixed(0)).join(' ')} pag ${pc(M(L.map(x => x.pag)))} ±2b ${pc(M(L.map(x => x.b2)))}`;
    } else if (sc === 'esporta') {   // audio di studio pulito + verità su disco, da degradare tutto intero (code del riverbero e rumore anche nelle pause)
      if (!o.frammenti) for (let s = 1; s <= Number(o.np || 2); s++) { const Q = pratica(V, audio, s), f = `${DATI}/audio/${nome}_prat${s}`; B.scriviWav(f + '.wav', Q.audio); fs.writeFileSync(`${DATI}/verita/${nome}_prat${s}.json`, JSON.stringify({ V: Q.V, attacchi: Q.attacchi, pagina0: Q.pagina0 })); }
      if (o.frammenti) for (let s = 1; s <= Number(o.np || 3); s++) { const Q = frammento(V, P, audio, s), f = `${nome}_fram${s}_${o.seme || 1}`; B.scriviWav(`${DATI}/audio/${f}.wav`, Q.audio); const { audio: _, ...W } = Q; fs.writeFileSync(`${DATI}/verita/${f}.json`, JSON.stringify(W)); }
    } else if (sc === 'frammento' || sc === 'dritto') {
      const L = [], modo = o.modo || 'passaggio';
      for (let s = Number(o.da || 1); s <= Number(o.np || 3); s++) {
        const ch = `${nome}${suf}_fram${s}_${o.seme || 1}`, fv = `${DATI}/verita/${nome}_fram${s}_${o.seme || 1}.json`, fp = `${DATI}/audio_degradato/${ch}.wav`;
        const Q = sc === 'frammento' && suf && !propria && fs.existsSync(fp) ? Object.assign({ audio: B.leggiWav(fp) }, JSON.parse(fs.readFileSync(fv, 'utf8'))) : frammento(V, P, audio, s);
        const zona = [R.fDi(P.misure[Q.b0]), Q.b1 < P.misure.length ? R.fDi(P.misure[Q.b1]) : R.nRif], extra = { passaggio: modo === 'passaggio' ? zona : null, pref: modo === 'sempre' ? { sempre: 1.2 } : null };
        if (sc === 'dritto') { const t1 = Math.min(V.t_fine, Q.t0 + 120, ...salti(V).map(x => x.t).filter(t => t > Q.t0)), [S, m] = sim(audio, V, Q.t0, t1, Q.pagina0, `${propria ? nome : base}${suf}`, null, extra), z = misuraFrammento(S, V, [{ t: Q.t0, tipo: 'dritto', dur: t1 - Q.t0 }]); L.push(Object.assign(z, { b2: m.entro2, pagina: m.pagina, sb: m.sbagliati, sec: t1 - Q.t0 })); continue; }
        const [S, m] = sim(Q.audio, Q.V, 0, Q.V.t_fine, Q.pagina0, ch, modo === 'passaggio' ? null : Q.attacchi.slice(1).map(x => ({ t: x.t - 0.05, p: Q.V.pagina[Math.round((x.t + 0.2) * Q.V.fps)] })).filter(x => x.p >= 0), extra), z = misuraFrammento(S, Q.V, Q.attacchi);
        if (o.traccia) { let u = -9; for (const v of S.traccia) if (v[0] - u >= 1) { u = v[0]; console.log(`     ${u.toFixed(1)}s vera ${Q.V.battuta[Math.round(u * Q.V.fps)]} motore ${v[3]}${v[8] ? ' cerca' : ''}${v[5] ? ' muto' : ''} fid ${v[4].toFixed(2)} riprese ${v[10]}`); } }
        if (o.dettagli) console.log(`  ${nome} ${s} b${Q.b0}-${Q.b1} ` + z.at.map(x => `${x.tipo}(${x.dur.toFixed(0)}s) ${x.r == null ? 'MAI' : x.r.toFixed(1)}`).join(' | ') + ` falsi ${z.falsi} ±1 ${pc(z.b1)} ms ${m.msPasso.toFixed(2)}`);
        L.push(Object.assign(z, { b2: m.entro2, pagina: m.pagina, sb: m.sbagliati, ms: m.msPasso, sec: Q.V.t_fine }));
      }
      r[sc] = L; const at = [].concat(...L.map(x => x.at)); riga += ` | ${sc} pag ${pc(M(L.map(x => x.pagina)))} ±1b ${pc(M(L.map(x => x.b1)))} ±2b ${pc(M(L.map(x => x.b2)))} mai ${at.filter(x => x.r == null).length}/${at.length} falsi ${L.reduce((a, x) => a + x.falsi, 0)}`;
    } else if (sc === 'pratica') {
      const L = [];
      for (let s = 1; s <= Number(o.np || 2); s++) {
        const fp = `${DATI}/audio_degradato/${nome}_prat${s}${suf}.wav`, pronto = suf && !propria && fs.existsSync(fp);
        const Q = pronto ? Object.assign({ audio: B.leggiWav(fp) }, JSON.parse(fs.readFileSync(`${DATI}/verita/${nome}_prat${s}.json`, 'utf8'))) : pratica(V, audio, s), [S, m] = sim(Q.audio, Q.V, 0, Q.V.t_fine, Q.pagina0, `${nome}${suf}_prat${s}_${Math.round(Q.V.t_fine * 10)}`,
          // 5.3.1: chi studia apre la pagina e preme il tasto quando ricomincia da un altro punto (non se riprende subito dopo una pausa brevissima)
          o.preme ? Q.attacchi.slice(1).map(x => ({ t: x.t - 0.05, p: Q.V.pagina[Math.round((x.t + 0.2) * Q.V.fps)] })).filter(x => x.p >= 0) : null);
        const at = Q.attacchi.map(x => { let ini = null; const F = Q.V.fps; for (const [t, p, so, bm, fi, mu] of S.traccia) { if (t < x.t || t > x.t + x.dur || mu) continue; const tb = Q.V.battuta[Math.round(t * F)]; if (tb == null || tb < 0) continue; if (Math.abs(bm - tb) <= 2) { if (ini == null) ini = t; if (t - ini >= 1.5) return { tipo: x.tipo, r: ini - x.t }; } else ini = null; } return { tipo: x.tipo, r: ini != null && x.t + x.dur - ini < 1.5 ? ini - x.t : null, corto: x.dur < 5 }; });
        L.push({ pagina: m.pagina, vis: m.visibile, b2: m.entro2, sb: m.sbagliati, at });
      }
      r.pratica = L; const at = [].concat(...L.map(x => x.at)); riga += ` | pratica pag ${pc(M(L.map(x => x.pagina)))} ±2b ${pc(M(L.map(x => x.b2)))} persi ${at.filter(x => x.r == null).length}/${at.length}`;
    }
  }
  ris.push(r); if (!o.zitto) console.log(riga);
}
if (o.uscita) fs.writeFileSync(o.uscita, JSON.stringify(ris));
else console.log(require('./riassunto.js').riassunto(ris));
