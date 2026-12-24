/* 5.2.2-5.2.3: il gira pagine segue a qualsiasi tempo e trova da solo il punto da cui attacchi (62-girapagine-motore.js, SPEC § 28.2).
   Uso: python3 tests/girapagine/genera_audio.py /tmp/gp_audio && node tests/girapagine_tempo.js /tmp/gp_audio
   Riferimento dalle note (MusicXML) al tempo scritto. Esecuzioni da 0,35 a 2 volte il tempo scritto, con tempo che cambia
   di continuo, attacchi a metà pagina con la pagina giusta aperta o con la prima pagina aperta («alla cieca»), salti.
   Per ogni esecuzione: quota del tempo in cui è aperta la pagina giusta, quota del tempo in cui la posizione è entro una
   battuta da quella vera, secondi per ritrovarsi dopo un attacco o un salto, giri sbagliati. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2] || '/tmp/gp_audio';
const ctx = {}; vm.createContext(ctx);
vm.runInContext(['61-girapagine-rete', '62-girapagine-motore'].map(f => fs.readFileSync(path.join(__dirname, '../src/js/' + f + '.js'), 'utf8')).join('\n') + ';this.GPM = GPM;', ctx);
const GPM = ctx.GPM;
const info = JSON.parse(fs.readFileSync(path.join(dir, 'pagine.json'), 'utf8'));
function wav(f) {
  const b = fs.readFileSync(path.join(dir, f + '.wav'));
  let o = 12, sr = 0, data = null;
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') sr = b.readUInt32LE(o + 12); if (id === 'data') data = b.subarray(o + 8, o + 8 + n); o += 8 + n + (n & 1); }
  const x = new Float32Array(data.length / 2); for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(2 * i) / 32768;
  return { sr, x };
}
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const PB = info.pagine_battuta, NPAG = PB.length;
const paginaDiBattuta = b => { let k = 0; while (k + 1 < NPAG && PB[k + 1] <= b) k++; return k; };
const fps = GPM.estrattore(wav('rif').sr).fps;
const P = GPM.leggiMusicXML(fs.readFileSync(path.join(dir, process.env.RIF_OMR ? 'partitura_omr.musicxml' : 'partitura.musicxml'), 'utf8'));
const R = GPM.rifDaNote(P, fps);
const fBat = P.misure.map(q => R.fDi(q));
const battutaDi = f => { let b = 0; while (b + 1 < fBat.length && fBat[b + 1] <= f) b++; return b; };

function segui(nome, cieca) {
  const { sr, x } = wav(nome), E = GPM.estrattore(sr), V = info.versioni[nome], bt = V.battute;
  const vera = t => { let k = 0; while (k + 1 < bt.length && bt[k + 1][1] <= t) k++; return t < bt[0][1] ? null : bt[k][0]; };
  const p0 = cieca ? 0 : paginaDiBattuta(bt[0][0]);
  const I = GPM.inseguitore(R.frames, { fps: E.fps, da: GPM.inizioPagina(R.giri, p0, NPAG, R.frames.length) });
  let pagina = p0, cand = -1, da = 0, nT = 0, okP = 0, okB = 0, lontano = 0; const giri = [], salti_motore = [];
  const salti = bt.map((v, k) => k === 0 || v[0] !== bt[k - 1][0] + 1 ? v[1] : null).filter(v => v != null);   // attacco e salti
  const ritrovo = salti.map(() => null);
  const blocco = 1024;
  for (let i = 0; i < x.length; i += blocco) {
    const t = i / sr;
    E.push(x.subarray(i, i + blocco)).forEach(f => {
      const b = vera(t);
      if (!f.muto) {
        I.passo(f);
        const p = GPM.paginaDi(R.giri, I.pos, NPAG, R.frames.length, 0);
        if (I.saltato) salti_motore.push(t);
        if (p !== cand) { cand = p; da = t; }   // come lgAuto: solo se è sicuro; la pagina seguente subito, le altre dopo 1 s
        if (p !== pagina && I.fiducia > (p === pagina + 1 ? 0.5 : 0.7) && (p === pagina + 1 || t - da >= 1)) { pagina = p; giri.push([t, p]); }
      }
      if (b == null) return;
      nT++;
      const giusta = pagina === paginaDiBattuta(b), vicina = Math.abs(battutaDi(I.pos) - b) <= 1;
      if (giusta) okP++; if (vicina) okB++; if (Math.abs(battutaDi(I.pos) - b) > 2) lontano++;
      salti.forEach((s, k) => { if (ritrovo[k] == null && t >= s && vicina && giusta) ritrovo[k] = +(t - s).toFixed(1); });
    });
  }
  // giro sbagliato: verso una pagina che non è quella che stai suonando in nessun momento entro 3 secondi
  const sbagliati = giri.filter(([t, p]) => { for (let u = t - 3; u <= t + 3; u += 0.1) { const b = vera(u); if (b != null && paginaDiBattuta(b) === p) return false; } return true; }).length;
  // salto falso: il motore salta lontano quando non hai né attaccato né saltato (entro 4 s)
  const falsi = salti_motore.filter(t => !salti.some(s => Math.abs(t - s) < 4)).length;
  return { pagina: okP / nT, battuta: okB / nT, lontano: lontano / nT, ritrovo, sbagliati, falsi };
}
const CASI = [['x035', false, '0,35× il tempo scritto'], ['x05', false, 'metà tempo'], ['lento', false, '0,6× con pause'], ['rubato', false, 'rubato'],
  ['x16', false, '1,6×'], ['x20', false, 'doppio tempo'], ['accel', false, 'da 0,5× a 2× e ritorno'],
  ['da_b13', false, 'da b. 13 (metà pag. 2), pagina aperta, 0,6×'], ['da_b37', false, 'da b. 37, pagina aperta, rubato'],
  ['da_b13', true, 'da b. 13 alla cieca (aperta pag. 1)'], ['da_b37', true, 'da b. 37 alla cieca'], ['da_b50', true, 'da b. 50 alla cieca, 1,4×'],
  ['sporco', false, 'rubato, rumore e 6% note sbagliate'], ['salto', false, 'salto indietro (b. 21 → 8)'], ['salto_av', false, 'salto avanti (b. 20 → 44), 0,7×']];
const res = {};
for (const [v, c, t] of CASI) {
  const t0 = Date.now(), r = segui(v, c); res[v + (c ? '_cieca' : '')] = r;
  console.log(`  ${t.padEnd(46)} pagina giusta ${(100 * r.pagina).toFixed(0).padStart(3)}%  entro 1 battuta ${(100 * r.battuta).toFixed(0).padStart(3)}%  ritrovato in ${r.ritrovo.map(x => x == null ? 'mai' : x + ' s').join(', ')}  giri sbagliati ${r.sbagliati}  salti falsi ${r.falsi}  altrove ${(100 * r.lontano).toFixed(0)}%  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
const tutti = Object.values(res);
console.log(`  in tutto: salti falsi ${tutti.reduce((a, r) => a + r.falsi, 0)}, tempo in un altro punto (oltre 2 battute) ${(100 * tutti.reduce((a, r) => a + r.lontano, 0) / tutti.length).toFixed(1)}% in media`);
if (process.argv[3] === 'solo') process.exit(0);
const tempi = ['x035', 'x05', 'lento', 'rubato', 'x16', 'x20', 'accel'];
ok(tempi.every(v => res[v].pagina >= 0.93), 'a ogni tempo, da 0,35× a 2×: pagina giusta almeno il 93% del tempo');
ok(tempi.every(v => res[v].battuta >= 0.9), 'a ogni tempo: entro una battuta almeno il 90% del tempo');
ok(['da_b13', 'da_b13_cieca', 'da_b50_cieca'].every(k => res[k].ritrovo[0] != null && res[k].ritrovo[0] <= 4), 'attacco a metà pagina, anche con un\'altra pagina aperta: si ritrova entro 4 secondi');
// b. 37 è nella ripresa letterale (= b. 5): finché la musica è identica non si può sapere quale delle due è; si ritrova alla sezione dopo
ok(['da_b37', 'da_b37_cieca'].every(k => res[k].ritrovo[0] != null && res[k].ritrovo[0] <= 10), 'attacco dentro una ripresa identica: si ritrova quando la musica diverge (entro 10 s)');
// 5.2.3: un salto vero si accetta solo quando il punto seguito smette di combaciare: si ritrova più tardi (prima 3,5-4,4 s), ma i salti falsi calano
ok(['salto', 'salto_av'].every(k => res[k].ritrovo.every(x => x != null && x <= 10)), 'salti avanti e indietro: si ritrova entro 10 secondi');
ok(tutti.reduce((a, r) => a + r.falsi, 0) <= 8, 'salti falsi (crede che tu abbia cambiato punto) al massimo 8 in tutte le esecuzioni (erano 15 prima della 5.2.3)');
ok(Object.values(res).every(r => r.sbagliati <= 3), 'al massimo tre giri sbagliati per esecuzione');
process.exitCode = fails ? 1 : 0;
