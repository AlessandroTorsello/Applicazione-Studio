/* Quanto combaciano le note del catalogo (OMR) con quelle suonate davvero (MIDI MAESTRO allineato da prepara.py).
   Per ogni nota vera: c'è nel catalogo la stessa altezza entro ±1 semiminima? (richiamo) E viceversa (precisione). Per brano e per pagina.
   Uso: node qualita_omr.js [casi]   (--ottava: accetta la stessa nota in un'altra ottava) */
const fs = require('fs'), path = require('path'), B = require('./banco.js'), DATI = process.env.DATI || '/tmp/gp';
const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, 'corpus.json'))), ott = process.argv.includes('--ottava');
const casi = process.argv.slice(2).filter(x => !x.startsWith('--'));
for (const e of corpus.esecuzioni) {
  if (casi.length && !casi.includes(e.nome)) continue;
  const V = JSON.parse(fs.readFileSync(`${DATI}/verita/${e.nome}.json`)), P = B.caricaNote(DATI + '/leggio', e.brano), M = B.leggiMidiNote(`${DATI}/midi/${path.basename(e.audio).replace('.wav', '.midi')}`);
  const vere = B.noteSulCatalogo(P, V, M), k = p => ott ? p % 12 : p, idx = L => { const m = new Map(); L.forEach(n => { const q = k(n[2]); if (!m.has(q)) m.set(q, []); m.get(q).push(n[0]); }); m.forEach(v => v.sort((a, b) => a - b)); return m; };
  const vicina = (m, n) => { const v = m.get(k(n[2])); if (!v) return false; let lo = 0, hi = v.length; while (lo < hi) { const c = (lo + hi) >> 1; if (v[c] < n[0] - 1) lo = c + 1; else hi = c; } return lo < v.length && v[lo] <= n[0] + 1; };
  const iO = idx(P.note), iV = idx(vere), pag = q => { let b = 0; while (b + 1 < P.misure.length && P.misure[b + 1] <= q + 1e-6) b++; let p = 0; while (p + 1 < P.pagine.length && P.pagine[p + 1] <= b) p++; return p; };
  const R = P.pagine.map(() => [0, 0]), Q = P.pagine.map(() => [0, 0]);
  vere.forEach(n => { const p = pag(n[0]); R[p][1]++; if (vicina(iO, n)) R[p][0]++; }); P.note.forEach(n => { const p = pag(n[0]); Q[p][1]++; if (vicina(iV, n)) Q[p][0]++; });
  const s = X => X.reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]), pc = x => x[1] ? Math.round(100 * x[0] / x[1]) : '-';
  console.log(e.nome.padEnd(18), 'richiamo', pc(s(R)) + '%', 'precisione', pc(s(Q)) + '%', '| richiamo per pagina', R.map(pc).join(' '));
}
