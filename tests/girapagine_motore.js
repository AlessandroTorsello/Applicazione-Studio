/* 5.2: prova del motore d'ascolto del gira pagine (src/js/62-girapagine-motore.js) su audio sintetico di pianoforte.
   Uso: python3 tests/girapagine/genera_audio.py /tmp/gp_audio && node tests/girapagine_motore.js /tmp/gp_audio
   Per ogni esecuzione «dal vivo»: quando il motore gira ogni pagina rispetto al momento vero in cui la pagina comincia
   (negativo = in anticipo). Riferimento: o un'esecuzione registrata (rif.wav, la «prova»), o le note (rif_note.json). */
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
const NPAG = info.pagine_battuta.length;
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

function costruisciRif(nome) {
  const { sr, x } = wav(nome), E = GPM.estrattore(sr), P = GPM.prova(), pag = info.versioni[nome].pagine;
  const blocco = 1024; let k = 1;
  for (let i = 0; i < x.length; i += blocco) {
    const t = i / sr;
    while (k < pag.length && t >= pag[k].t) { P.gira(pag[k].pagina); k++; }
    P.aggiungi(E.push(x.subarray(i, i + blocco)));
  }
  return Object.assign(P.fine(), { fps: E.fps });
}

function segui(R, nome, opz) {
  opz = opz || {};
  const { sr, x } = wav(nome), E = GPM.estrattore(sr), rif = R.frames || GPM.spacchetta(R.dati);
  const pag = info.versioni[nome].pagine;
  const p0 = pag[0].pagina;
  const I = GPM.inseguitore(rif, { fps: E.fps, da: GPM.inizioPagina(R.giri, p0, NPAG, rif.length) });
  let pagina = p0, cand = -1, da = 0; const giri = [];
  const ant = Math.round((opz.anticipo || 0) * E.fps);
  const blocco = 1024;
  for (let i = 0; i < x.length; i += blocco) {
    const t = i / sr;
    E.push(x.subarray(i, i + blocco)).forEach(f => {
      if (f.muto) return;
      I.passo(f);
      // come lgAuto (64-girapagine.js): solo se è sicuro; la pagina seguente subito, le altre dopo 1 s nello stesso punto
      const p = GPM.paginaDi(R.giri, I.pos, NPAG, rif.length, ant);
      if (p !== cand) { cand = p; da = t; }
      if (p === pagina || I.fiducia <= (p === pagina + 1 ? 0.5 : 0.7) || (p !== pagina + 1 && t - da < 1)) return;
      giri.push({ p, t, salto: p !== pagina + 1 }); pagina = p;
    });
  }
  // confronto: per ogni inizio pagina vero (dopo il primo) il giro corrispondente
  const err = [];
  pag.slice(1).forEach((v, idx) => {
    const g = giri.find(g => g.p === v.pagina && Math.abs(g.t - v.t) < 12 && !g.usato);
    if (g) { g.usato = true; err.push(+(g.t - v.t).toFixed(2)); } else err.push(null);
  });
  const extra = giri.filter(g => !g.usato).length;
  return { err, extra };
}
function riassumi(nome, r) {
  const buoni = r.err.filter(e => e != null && e >= -4 && e <= 1.5).length;
  console.log(`  ${nome.padEnd(8)} errori (s): ${r.err.map(e => e == null ? 'mancato' : (e > 0 ? '+' : '') + e).join('  ')}${r.extra ? '  | giri in più: ' + r.extra : ''}`);
  return { buoni, tot: r.err.length, extra: r.extra };
}
const VERS = ['rubato', 'lento', 'veloce', 'da_meta', 'salto', 'sporco'];
function prova(titolo, R) {
  const t0 = Date.now(), tutti = {};
  console.log(titolo + ':');
  VERS.forEach(v => { tutti[v] = riassumi(v, segui(R, v)); });
  const tot = Object.values(tutti).reduce((a, x) => [a[0] + x.buoni, a[1] + x.tot, a[2] + x.extra], [0, 0, 0]);
  console.log(`  ${tot[0]}/${tot[1]} giri entro -4/+1,5 s, ${tot[2]} giri sbagliati in più  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  return { tutti, tot };
}
const fps = GPM.estrattore(wav('rif').sr).fps;
const daNote = f => { const P = GPM.leggiMusicXML(fs.readFileSync(path.join(dir, f), 'utf8')); return Object.assign(GPM.rifDaNote(P, fps), { fps, P }); };
const A = prova('riferimento registrato (prova)', costruisciRif('rif'));
const Rn = daNote('partitura.musicxml');
ok(Rn.P.misure.length === info.battute && Rn.P.pagine.join() === info.pagine_battuta.join(), 'MusicXML: battute e pagine lette');
const B = prova('riferimento dalle note (MusicXML esatto)', Rn);
const C = prova('riferimento dalle note con errori da OMR (12% note perse e 12% sbagliate)', daNote('partitura_omr.musicxml'));
ok(A.tot[0] >= A.tot[1] - 8, 'prova registrata: al massimo 8 giri fuori tempo (ripiego senza note)');
ok(B.tot[0] >= B.tot[1] - 3, 'note esatte: al massimo 3 giri fuori tempo');
// 5.3: 5 fuori tempo come il motore 5.2.5, ma 12 giri in più (erano 0): metà del brano è una ripresa identica e gli errori, diversi
// nelle due copie, lo fanno passare dall'una all'altra, soprattutto dopo le pause. Limite noto, tests/girapagine/reale/DIAGNOSI.md
ok(C.tot[0] >= C.tot[1] - 5, 'note da OMR: al massimo 5 giri fuori tempo');
ok(B.tutti.rubato.buoni === B.tutti.rubato.tot && B.tutti.da_meta.buoni === B.tutti.da_meta.tot, 'note esatte: rubato e partenza da metà senza errori');
process.exitCode = fails ? 1 : 0;
