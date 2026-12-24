/* 5.2.0: lettura delle note dentro l'app (63-omr.js, SPEC § 28.4). Carica nel gira pagine la prima pagina di uno spartito
   vero e controlla che l'app ne ricavi le note da sola e passi a «gira da solo». I modelli (tools/girapagine/prepara_omr.py)
   e le partiture non sono nel repository: senza, la prova si salta.
   Uso: node tests/v520omr.js <cartella modelli omr> [PDF di partitura]
   Esempio: node tests/v520omr.js /tmp/omr_assets "/mnt/project-files/circuiti/partiture/Chopin op. 25 n. 7.pdf" */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const OMR = process.argv[2], PDF = process.argv[3] || '/mnt/project-files/circuiti/partiture/Chopin op. 25 n. 7.pdf';
const T = '/tmp/v520omr', ROOT = path.resolve(__dirname, '..');
if (!OMR || !fs.existsSync(OMR + '/vocab.json') || !fs.existsSync(PDF)) { console.log('salto: modelli OMR o partitura assenti'); process.exit(0); }
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '150', '-jpeg', '-singlefile', PDF, T + '/pagina']);
execFileSync('python3', [ROOT + '/src/build.py', ROOT + '/data/catalogo.json', T + '/docs', '', '', OMR], { stdio: 'ignore' });

(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 800, height: 1100 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  // l'involucro Android serve gli asset dell'APK da questo indirizzo (MainActivity.shouldInterceptRequest)
  await p.route('https://appassets.androidplatform.net/assets/**', r => {
    const f = T + '/docs/' + new URL(r.request().url()).pathname.slice(8), c = fs.existsSync(f);
    r.fulfill({ status: c ? 200 : 404, body: c ? fs.readFileSync(f) : '', headers: { 'Access-Control-Allow-Origin': '*',
      'Content-Type': f.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(f) ? 'text/javascript' : 'application/octet-stream' } });
  });
  const idb = (store) => p.evaluate(s => new Promise(res => { const o = indexedDB.open('summum_leggio');
    o.onsuccess = () => { const t = o.result.transaction(s).objectStore(s).getAll(); t.onsuccess = () => res(t.result[0] || null); }; }), store);
  await p.goto('file://' + T + '/docs/index.html#leggio'); await p.waitForTimeout(500);
  const t0 = Date.now();
  await p.setInputFiles('#lg-file', T + '/pagina.jpg');
  await p.waitForFunction(() => location.hash.startsWith('#suona/u'), null, { timeout: 30000 });
  await p.waitForTimeout(500);
  ok(/Leggo le note/.test(await p.textContent('#lg-stato')), 'mentre legge lo dice: ' + (await p.textContent('#lg-stato')).trim());
  let m = null;
  while (Date.now() - t0 < 900000) { await p.waitForTimeout(2000); m = await idb('spartiti'); if (m && m.conv && (m.conv.fatte >= m.n || m.conv.errore)) break; }
  const sec = (Date.now() - t0) / 1000;
  ok(m && m.conv && m.conv.fatte === 1 && !m.conv.errore && m.note === 'note', 'pagina letta (' + sec.toFixed(0) + ' s su questo server)');
  const n = await idb('note');
  const nn = n && n.P ? n.P.note.length / 3 : 0;
  ok(nn > 100, 'note ricavate: ' + nn + (n && n.P ? ', misure ' + n.P.misure.length : ''));
  const geo = n && n.P && n.P.geo ? n.P.geo.filter(Boolean) : [];
  ok(geo.length === (n && n.P ? n.P.misure.length : -1) && geo.every(g => g[1] < g[2] && g[3] < g[4] && g[4] <= 1), `posizione sulla pagina di ogni battuta, per il cursore (${geo.length})`);
  await p.waitForTimeout(500);
  ok((await p.textContent('#lg-stato')).trim() === '', 'stato pronto per l\'ascolto, senza prova');
  await p.goto('file://' + T + '/docs/index.html#leggio'); await p.waitForTimeout(800);
  ok(/gira da solo/.test(await p.textContent('#lg-miei')), 'in elenco: gira da solo');
  ok(!errs.length, 'nessun errore: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FALLITE` : '\nTutto ok'); process.exit(fails ? 1 : 0);
})();
