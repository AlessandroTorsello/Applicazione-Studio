/* Calcola gli spettri (192 bande × fotogramma, uint8) con lo stesso codice JS dell'app, per addestra.py.
   Uso: node spettri.js <motore.js> <uscita.u8> <file.wav> */
const fs = require('fs'), path = require('path');
const B = require('../banco.js');
const [mot, out, wav] = process.argv.slice(2);
const GPM = B.caricaMotore(mot), { sr, x } = B.leggiWav(wav), S = GPM.spettrografo(sr);
const pezzi = [];
for (let i = 0; i < x.length; i += 1024) for (const f of S.push(x.subarray(i, i + 1024))) { const u = new Uint8Array(192); for (let b = 0; b < 192; b++) u[b] = Math.min(255, Math.round(f.x[b] * 255)); pezzi.push(Buffer.from(u)); }
fs.writeFileSync(out, Buffer.concat(pezzi));
