/* Unisce i MusicXML per pagina di omr_catalogo.py in leggio/<brano>/note.js e scrive leggio.json.
   Uso: node tools/girapagine/unisci_note.js <cartella del leggio> <cartella di lavoro> [brano=battute ...]
   «brano=battute» (per esempio mephisto=909) dà il numero vero di battute: se l'OMR ne trova lo stesso numero, l'app
   mostra la battuta in cui sei; altrimenti no (i numeri sarebbero sbagliati). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/js/62-girapagine-motore.js'), 'utf8') + ';this.GPM = GPM;', ctx);
const GPM = ctx.GPM, [leg, lav] = process.argv.slice(2, 4);
const veri = Object.fromEntries(process.argv.slice(4).map(x => x.split('=')).map(([b, n]) => [b, Number(n)]));
const mappa = {};
fs.readdirSync(leg).filter(b => fs.statSync(path.join(leg, b)).isDirectory()).sort().forEach(b => {
  const pagine = fs.readdirSync(path.join(leg, b)).filter(f => /^p\d+\.webp$/.test(f)).sort();
  if (!pagine.length) return;
  const lista = pagine.map(f => { const x = path.join(lav, b, f.replace('.webp', '.musicxml'));
    if (!fs.existsSync(x)) return null;
    let P; try { P = GPM.leggiMusicXML(fs.readFileSync(x, 'utf8')); } catch (e) { return null; }
    // 5.2.3: posizione delle battute sulla pagina (geometria.py), per il cursore
    const g = x.replace('.musicxml', '.geo.json');
    if (fs.existsSync(g)) { const geo = JSON.parse(fs.readFileSync(g, 'utf8')); if (geo.length === P.misure.length) P.geo = geo; }
    return P; });
  const lette = lista.filter(Boolean).length;
  const dim = require('child_process').execFileSync('python3', ['-c', 'import sys;from PIL import Image;print(*Image.open(sys.argv[1]).size)', path.join(leg, b, pagine[0])]).toString().trim().split(' ').map(Number);
  const info = { n: pagine.length, w: dim[0], h: dim[1], note: false };
  if (lette === pagine.length || lette >= pagine.length - 1) {
    const P = GPM.unisciPagine(lista);
    if (veri[b] && veri[b] !== P.misure.length) P.numeri = null;
    const C = GPM.compatta(P);
    fs.writeFileSync(path.join(leg, b, 'note.js'), `window.LEGGIO_NOTE=window.LEGGIO_NOTE||{};window.LEGGIO_NOTE[${JSON.stringify(b)}]=${JSON.stringify(C)};\n`);
    info.note = true;
    console.log(b, pagine.length, 'pagine,', P.misure.length, 'battute' + (veri[b] ? ` (vere ${veri[b]})` : ''), P.note.length, 'note,', P.geo ? P.geo.filter(Boolean).length + ' battute sulla pagina' : 'senza posizioni');
  } else console.log(b, pagine.length, 'pagine, note lette solo per', lette);
  mappa[b] = info;
});
fs.writeFileSync(path.join(leg, 'leggio.json'), JSON.stringify(mappa, null, 1));
