/* 5.4.0: il gira pagine aperto dalla sua sezione deve restare uguale, pixel per pixel, a quello della 5.3.2.
   Uso: node tests/confronto532.js <cartella>, dove <cartella>/docs532 e <cartella>/docs sono le due versioni compilate con
   src/build.py (la prima dal codice della 5.3.2, commit eeea467) con gli stessi ritagli e lo stesso leggio. */
const { chromium } = require('playwright'), { pathToFileURL } = require('url'), B = process.argv[2];
(async () => {
  const b = await chromium.launch(); let tot = 0, div = 0; const errs = [];
  const giro = async (dir, vp) => {
    const c = await b.newContext({ viewport: vp, hasTouch: true }), p = await c.newPage(), out = []; p.on('pageerror', e => errs.push(dir + ' ' + e));
    await p.addInitScript(() => { const T = 1.8e12; Date.now = () => T; });
    await p.goto(pathToFileURL(B + '/' + dir + '/index.html').href); await p.waitForTimeout(300);
    const pronto = id => p.waitForFunction(i => LG && LG.id === i && LG.rif !== undefined && document.querySelector('#lg-num') && document.querySelector('#lg-num').textContent && [...document.querySelectorAll('#lg-pag img')].every(m => m.complete && m.naturalWidth), id, { timeout: 20000 });
    const foto = async nome => { await p.waitForTimeout(250); out.push([nome, await p.evaluate(() => { const l = document.querySelector('#lg') || document.querySelector('#app'); return l.outerHTML.replace('class="lg "', 'class="lg"').replace(/v?5\.(3\.2|4\.0)/g, 'V') + JSON.stringify([...l.querySelectorAll('*')].map(e => { const r = e.getBoundingClientRect(); return [String(e.className).trim(), r.x, r.y, r.width, r.height].join(); })) + document.querySelector('#ov').innerHTML; }), (await p.screenshot()).toString('base64')]); };
    await p.evaluate(() => { location.hash = '#leggio'; }); await foto('leggio');
    for (const id of ['b:op111', 'b:scriabin9-1', 'b:nabucco']) {
      await p.evaluate(i => { location.hash = '#suona/' + encodeURIComponent(i); }, id); await pronto(id); await foto(id + ' aperto');
      await p.keyboard.press('PageDown'); await foto(id + ' avanti'); await p.keyboard.press('PageDown'); await p.keyboard.press('PageUp'); await foto(id + ' indietro');
      await p.evaluate(() => lgOpzioni()); await foto(id + ' opzioni'); await p.evaluate(() => closeSheet()); await p.waitForTimeout(300);
      await p.evaluate(() => { location.hash = '#leggio'; }); await p.waitForTimeout(150); await p.evaluate(i => { location.hash = '#suona/' + encodeURIComponent(i); }, id); await pronto(id); await foto(id + ' riaperto alla stessa pagina');
    }
    await c.close(); return out;
  };
  for (const vp of [{ width: 360, height: 740 }, { width: 800, height: 1280 }, { width: 1280, height: 800 }]) {
    const [x, y] = await Promise.all([giro('docs532', vp), giro('docs', vp)]);
    x.forEach((r, i) => { tot++; const h = r[1] !== y[i][1], f = r[2] !== y[i][2]; if (h || f) { div++; console.log('DIVERSO', vp.width, r[0], h ? 'dom' : '', f ? 'immagine' : ''); if (h) { let k = 0; while (r[1][k] === y[i][1][k]) k++; console.log('  5.3.2:', r[1].slice(Math.max(0, k - 60), k + 120), '\n  5.4.0:', y[i][1].slice(Math.max(0, k - 60), k + 120)); } } });
  }
  console.log(`${tot} schermate confrontate, ${div} diverse, errori: ${errs.join(' | ') || 'nessuno'}`); await b.close();
})();
