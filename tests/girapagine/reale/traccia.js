/* Traccia di una esecuzione: ogni 2 s battuta vera, battuta del motore, pagina vera/app, fiducia, tempo stimato, salti.
   Uso: node traccia.js <caso> [--rif app] [--audio pulito] [--motore file] [--opz json] [--ogni 2] [--da t] [--a t] */
const path = require('path'), fs = require('fs');
const B = require('./banco.js');
const a = process.argv.slice(2), caso = a[0], o = {};
for (let i = 1; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i];
const DATI = o.dati || '/tmp/gp';
const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, 'corpus.json'), 'utf8'));
const e = corpus.esecuzioni.find(x => x.nome === caso);
const GPM = B.caricaMotore(o.motore || path.join(__dirname, '../../../src/js/62-girapagine-motore.js'));
const V = JSON.parse(fs.readFileSync(path.join(DATI, 'verita', caso + '.json'), 'utf8'));
const P = B.caricaNote(path.join(DATI, 'leggio'), e.brano);
const base = path.basename(e.audio).replace('.wav', '');
const suf = o.audio && o.audio !== 'pulito' ? '_' + o.audio : '';
const audio = B.leggiWav(path.join(DATI, 'audio' + (suf ? '_degradato' : ''), base + '_24k' + suf + '.wav'));
const fps = GPM.estrattore(audio.sr).fps;
const R = B.costruisciRif(GPM, o.rif || 'app', P, V, fps, { tempo: o.tempo, midiFile: path.join(DATI, 'midi', base + '.midi') });
const t0 = Number(o.da || Math.max(0, V.t_inizio - 2)), t1 = Number(o.a || V.t_fine + 2);
const S = B.simula(GPM, R, P, V, audio, { t0, t1, motore: o.opz ? JSON.parse(o.opz) : {}, paginaAperta: o.pagina != null ? Number(o.pagina) : (V.pagina[Math.round(t0 * V.fps)] >= 0 ? V.pagina[Math.round(t0 * V.fps)] : 0) });
const ogni = Number(o.ogni || 2); let last = -1e9;
for (const [t, p, so, bm, fi, mu, sa, pos] of S.traccia) {
  if (t - last < ogni && !sa) continue; last = t;
  const k = Math.round(t * V.fps);
  console.log(`${t.toFixed(1).padStart(7)}  vera b${String(V.battuta[k] + 1).padStart(4)} p${V.pagina[k] + 1}  motore b${String(bm + 1).padStart(4)} p${p + 1}${so ? '½' : ' '} fid ${fi.toFixed(2)}${mu ? ' muto' : ''}${sa ? ' SALTO' : ''}`);
}
