/* 5.4.0: il motore d'ascolto (62-girapagine-motore.js) senza e con un frammento noto, su audio sintetico.
   1) senza passaggio(), con i valori di allora, deve dare fotogramma per fotogramma gli stessi numeri della 5.3.2: dalla 5.5.0 cambiano solo i valori (tests/girapagine/reale/prototipi/62-motore-5.3.2.js);
   2) casi limite di passaggio(da, a).
   Uso: python3 tests/girapagine/genera_audio.py /tmp/gp_audio && node tests/v540motore.js /tmp/gp_audio */
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2] || '/tmp/gp_audio';
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const carica = f => { const c = {}; vm.createContext(c); vm.runInContext([path.join(__dirname, '../src/js/61-girapagine-rete.js'), f].map(x => fs.readFileSync(x, 'utf8')).join('\n') + ';this.GPM = GPM;', c); return c.GPM; };
const NUOVO = carica(path.join(__dirname, '../src/js/62-girapagine-motore.js')), VECCHIO = carica(path.join(__dirname, 'girapagine/reale/prototipi/62-motore-5.3.2.js'));
const info = JSON.parse(fs.readFileSync(path.join(dir, 'pagine.json'), 'utf8'));
function wav(f) {
  const b = fs.readFileSync(path.join(dir, f + '.wav')); let o = 12, sr = 0, d = null;
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'fmt ') sr = b.readUInt32LE(o + 12); if (id === 'data') d = b.subarray(o + 8, o + 8 + n); o += 8 + n + (n & 1); }
  const x = new Float32Array(d.length / 2); for (let i = 0; i < x.length; i++) x[i] = d.readInt16LE(2 * i) / 32768; return { sr, x };
}
const SR = wav('corto').sr;
const fotogrammi = (G, nome, s) => { const { sr, x } = wav(nome), E = G.estrattore(sr), y = x.subarray(0, Math.round(s * sr)), F = []; for (let i = 0; i < y.length; i += 1024) F.push(...E.push(y.subarray(i, i + 1024))); return F; };
const rif = G => { const fps = G.estrattore(SR).fps, P = G.leggiMusicXML(fs.readFileSync(path.join(dir, 'partitura.musicxml'), 'utf8')); return { fps, P, R: G.rifDaNote(P, fps) }; };
const A = rif(NUOVO), B = rif(VECCHIO), fps = A.fps, N = A.R.frames.length, NP = info.pagine_battuta.length;

/* ---------- 1. uguale alla 5.3.2 ---------- */
{
  let tot = 0, diversi = 0;
  for (const [nome, sec] of [['rubato', 40], ['salto', 60], ['da_meta', 25], ['sporco', 25]]) {
    const ALLORA = { ritorna: 0, beta: 0.5, stanca: 0.35, stancaFuori: 0.35, sogliaFuori: 0.95, confFuori: 4, avanti: 15, credMin: 1, credSec: 0.3, recupera: 1.5 };
    const una = (G, X) => {
      const p0 = info.versioni[nome].pagine[0].pagina, ini = p => G.inizioPagina(X.R.giri, p, NP, N);
      const I = G.inseguitore(X.R.frames, Object.assign({ fps, da: ini(p0), a: ini(p0 + 1) }, ALLORA)), out = []; let k = 0;
      for (const f of fotogrammi(G, nome, sec)) {
        if (++k === Math.round(18 * fps)) I.cerca(ini(1), ini(2)); if (k === Math.round(22 * fps)) I.cerca(ini(0), ini(1), ini(0) + 20);   // il tasto premuto due volte
        if (f.muto) I.silenzio(); else I.passo(f); out.push([I.modo, I.pos, I.punto, I.v, I.fiducia].join());
      }
      return out;
    };
    const a = una(NUOVO, A), b = una(VECCHIO, B); tot += a.length; if (a.length !== b.length) diversi += 1e6; a.forEach((x, i) => { if (x !== b[i]) diversi++; });
  }
  ok(tot > 1000 && diversi === 0, `senza un frammento noto, con i valori di allora, il motore dà gli stessi numeri della 5.3.2 (${tot} fotogrammi, ${diversi} diversi)`);
  const p = NUOVO.compatta(A.P), q = VECCHIO.compatta(B.P); ok(JSON.stringify(p) === JSON.stringify(q), 'stesse note compatte dallo stesso MusicXML');
}

/* ---------- 2. passaggio(da, a) ---------- */
const bt = A.R.frames.battute, battutaDi = j => { let i = 0; while (i + 1 < bt.length && bt[i + 1] <= j) i++; return i; };
const F = fotogrammi(NUOVO, 'rif', 60), muto = F.find(f => f.muto) || { muto: true, y: new Float32Array(F[0].y.length) };
const suona = (I, f) => { if (f.muto) I.silenzio(); else I.passo(f); return I; };
const battSec = info.versioni.rif.battute, sec = i => battSec[i][1];
const tratto = (b0, b1) => F.slice(Math.round((sec(b0) - 0.05) * fps), Math.round(sec(b1) * fps));
const nuovo = () => NUOVO.inseguitore(A.R.frames, { fps, da: 0, a: bt[8] });
const sano = I => isFinite(I.pos) && isFinite(I.punto) && isFinite(I.v) && I.pos >= 0 && I.pos < N;
{
  let I = nuovo(); I.passaggio(); ok(I.zona === null, 'senza argomenti non c\'è più un frammento');
  for (const [da, a, che] of [[NaN, 5, 'NaN'], [null, null, 'null'], [undefined, 9, 'undefined']]) { I = nuovo(); I.passaggio(da, a); ok(I.zona === null, `da = ${che}: ignorato`); }
  let bene = true;
  for (const [da, a] of [[-50, 40], [N + 100, N + 200], [N - 1, N], [200, 100], [0, N * 3], [bt[4], NaN], [bt[4], bt[4]], [bt[4], undefined]]) {
    I = nuovo(); I.passaggio(da, a); const z = I.zona; bene = bene && z && z[0] >= 0 && z[1] > z[0] && z[1] <= N; for (const f of tratto(4, 8)) { suona(I, f); if (!sano(I)) { bene = false; break; } }
  }
  ok(bene, 'estremi fuori dal brano, rovesciati o vuoti: zona valida e posizione sempre finita');
}
{
  const I = nuovo(); I.passaggio(bt[10], bt[14]); let max = 0;
  for (let r = 0; r < 4; r++) { for (const f of tratto(10, 14)) suona(I, f); ok(I.modo === 'segue' && Math.abs(battutaDi(I.pos) - 13) <= 1, `frammento di 4 battute, volta ${r + 1}: a fine giro è a battuta ${battutaDi(I.pos) + 1} (vera 14)`); for (let i = 0; i < 2 * fps; i++) I.silenzio(); }
  ok(I.riprese >= 3, `ripartenze riconosciute: ${I.riprese}`);
  for (let i = 0; i < 180 * fps; i++) { I.silenzio(); max = Math.max(max, I.pos); } ok(sano(I) && I.pos >= bt[8] && I.pos < bt[16], 'tre minuti di silenzio: resta nel frammento');
  for (const f of tratto(10, 14)) suona(I, f); ok(Math.abs(battutaDi(I.pos) - 13) <= 1, 'e dopo riprende a seguire');
  I.cerca(bt[24], bt[32]); ok(I.zona === null, 'cerca() toglie il frammento: tasto e giro a mano funzionano come prima');
  for (const f of tratto(24, 29)) suona(I, f); ok(Math.abs(battutaDi(I.pos) - 28) <= 1, `poi segue altrove: battuta ${battutaDi(I.pos) + 1} (vera 29)`);
}
{
  const I = nuovo(); I.passaggio(bt[20], bt[21]); let bene = true; for (let r = 0; r < 6; r++) { for (const f of tratto(20, 21)) { suona(I, f); bene = bene && sano(I); } for (let i = 0; i < 1.5 * fps; i++) I.silenzio(); }
  ok(bene && I.pos >= bt[18] && I.pos < bt[24], `frammento di una battuta ripetuto 6 volte: resta lì (battuta ${battutaDi(I.pos) + 1}, vera 21)`);
}
{
  const I = nuovo(); I.passaggio(bt[4], bt[8]); for (const f of tratto(4, 20)) suona(I, f);
  ok(I.riprese === 0 && Math.abs(battutaDi(I.pos) - 19) <= 1, `prosegue oltre la fine: nessuna ripartenza falsa, battuta ${battutaDi(I.pos) + 1} (vera 20)`);
}
{
  const I = nuovo(); I.passaggio(bt[4], bt[8]); for (let i = 0; i < 60 * fps; i++) suona(I, muto); ok(sano(I) && I.zona, 'un minuto di silenzio prima di cominciare: niente si muove');
  for (const f of tratto(4, 8)) suona(I, f); ok(Math.abs(battutaDi(I.pos) - 7) <= 1, 'poi si aggancia');
}
{
  // telefono con fruscio: nella pausa i fotogrammi non sono muti, ma non c'è nessun attacco
  const fruscio = { muto: false, y: new Float32Array(88).fill(-12), a: new Float32Array(88).fill(-6) }, I = nuovo(); I.passaggio(bt[10], bt[14]); let giuste = 0;
  for (let r = 0; r < 4; r++) { for (const f of tratto(10, 14)) suona(I, f); if (I.modo === 'segue' && Math.abs(battutaDi(I.pos) - 13) <= 1) giuste++; for (let i = 0; i < 5 * fps; i++) suona(I, fruscio); if (r < 3) ok(Math.abs(battutaDi(I.pos) - 10) <= 1, `pausa con fruscio ${r + 1}: aspetta all'inizio del frammento (battuta ${battutaDi(I.pos) + 1}, vera 11)`); }
  ok(giuste === 4 && I.riprese >= 3, `pause con fruscio: ${giuste} volte su 4 a fine giro è al posto giusto`);
}
console.log(fails ? fails + ' FALLITI' : 'TUTTO OK'); process.exitCode = fails ? 1 : 0;
