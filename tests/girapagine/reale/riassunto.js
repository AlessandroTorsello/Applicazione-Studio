/* Riassunto di uno o più risultati di prova.js. Uso: node riassunto.js etichetta=glob_o_file ... */
const fs = require('fs'), path = require('path');
const M = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN, pc = v => isNaN(v) ? '-' : (100 * v).toFixed(0) + '%', med = v => { v = v.slice().sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : NaN; };
function riassunto(R) {
  const out = [];
  const I = R.filter(r => r.intero).map(r => r.intero); if (I.length) out.push(`INTERO pag ${pc(M(I.map(x => x.pagina)))} (min ${pc(Math.min(...I.map(x => x.pagina)))}) ±2b ${pc(M(I.map(x => x.b2)))} giri ${I.reduce((s, x) => s + x.giusti, 0)}/${I.reduce((s, x) => s + x.giri, 0)} sbagl ${I.reduce((s, x) => s + x.sbagliati, 0)} ms ${M(I.map(x => x.ms)).toFixed(1)}`);
  for (const k of ['cieco', 'giusta']) { const L = [].concat(...R.filter(r => r[k]).map(r => r[k])); if (!L.length) continue; const t = L.filter(x => x.r != null).map(x => x.r), f = s => pc(t.filter(x => x <= s).length / L.length); out.push(`${k.toUpperCase()} (${L.length}) entro 5s ${f(5)} 10s ${f(10)} 20s ${f(20)} mai ${pc(1 - t.length / L.length)} mediana ${med(t).toFixed(1)}s pag ${pc(M(L.map(x => x.pag)))} ±2b ${pc(M(L.map(x => x.b2)))} sbagl ${L.reduce((s, x) => s + x.sb, 0)}`); }
  const Q = [].concat(...R.filter(r => r.pratica).map(r => r.pratica)); if (Q.length) { const at = [].concat(...Q.map(x => x.at)), g = tp => { const L = at.filter(x => x.tipo === tp), t = L.filter(x => x.r != null).map(x => x.r); return `${tp} ${pc(t.length / L.length)}/${med(t).toFixed(1)}s`; }; out.push(`PRATICA (${Q.length}, ${at.length} riprese) pag ${pc(M(Q.map(x => x.pagina)))} vis ${pc(M(Q.map(x => x.vis)))} ±2b ${pc(M(Q.map(x => x.b2)))} ritrovati: ${g('inizio')} ${g('ripete')} ${g('altrove')} sbagl ${Q.reduce((s, x) => s + x.sb, 0)}`); }
  for (const k of ['frammento', 'dritto']) {
    const Q = [].concat(...R.filter(r => r[k]).map(r => r[k])); if (!Q.length) continue; const at = [].concat(...Q.map(x => x.at)), S = f => Q.reduce((s, x) => s + x[f], 0);
    const d = L => { const t = L.map(x => x.r == null ? 99 : x.r), f = s => pc(t.filter(x => x <= s).length / L.length); return `${med(t).toFixed(1)}s, entro 2s ${f(2)} 3s ${f(3)} 5s ${f(5)} mai ${L.filter(x => x.r == null).length}/${L.length}`; };
    out.push(`${k.toUpperCase()} (${Q.length} prove, ${(S('sec') / 60).toFixed(0)} min) pag ${pc(M(Q.map(x => x.pagina)))} ±1b ${pc(M(Q.map(x => x.b1)))} ±2b ${pc(M(Q.map(x => x.b2)))} giri sbagl ${S('sb')} | ripartenze false ${S('falsi')} (di cui da punto giusto ${S('lontani')}), agganci sbagliati ${S('agganciSbagliati')}` + (k === 'frammento' ? ` | ${M(Q.map(x => x.ms)).toFixed(2)} ms\n  tutte ${d(at)}` + ['prima', 'subito', 'pausa', 'prima_batt', 'da_meta'].map(tp => '\n  ' + tp.padEnd(10) + ' ' + d(at.filter(x => x.tipo === tp))).join('') : ` | aggancio ${d(at)}`));
  }
  return out.join('\n');
}
module.exports = { riassunto };
if (require.main === module) for (const x of process.argv.slice(2)) { const [e, d] = x.includes('=') ? x.split('=') : [path.basename(x), x]; const F = fs.statSync(d).isDirectory() ? fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => path.join(d, f)) : [d]; console.log('== ' + e + ` (${F.length} file)\n` + riassunto([].concat(...F.map(f => JSON.parse(fs.readFileSync(f, 'utf8')))))); }
