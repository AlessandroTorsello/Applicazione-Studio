/* 4.7: tasto per brano che aggiunge un passaggio consolidato senza voto, a caso.
   Uso: node tests/v47.js [cartella schermate] */
const { chromium } = require('playwright');
const path = require('path');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
const shots = process.argv[2] || null;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 })).newPage();
  const w = (ms = 450) => p.waitForTimeout(ms);
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { errs.push('finestra di sistema: ' + d.message()); d.dismiss(); });
  await p.goto(U); await w();
  ok(await p.evaluate(() => APP_VERSION) === '5.3.1', 'versione 5.3.1');
  /* op111: tutti consolidati; i primi 3 votati, il 4° nuovo, i 5° e 6° senza voto, il resto votato */
  const ids = await p.evaluate(() => {
    D.impostazioni.visto_versione = APP_VERSION;
    const l = tuttiDi('op111').map(f => f.id), t = todayStr();
    l.forEach(id => { D.stato_frammenti[id] = 'consolidato'; });
    D.stato_frammenti[l[3]] = 'nuovo';
    l.forEach((id, k) => { if (k !== 3 && k !== 4 && k !== 5) D.riascolti.push({ frammento: id, data: t, voto: 8, stato: 'quasi', fonte: 'mano', t: new Date().toISOString() }); });
    D.bozza.selezionati = []; save(); location.hash = '#select'; return l;
  });
  await w(700);
  if (!(await p.locator('details.acc[data-brano="op111"]').evaluate(d => d.open))) { await p.locator('details.acc[data-brano="op111"] > summary').click(); await w(); }
  const btn = p.locator('[data-act="addsenzavoto"][data-brano="op111"]');
  ok(await btn.count() === 1, 'tasto nel brano');
  ok((await btn.textContent()).includes('(2)') && !(await btn.isDisabled()), 'conta 2 candidati (il nuovo e i votati esclusi)');
  await btn.click(); await w();
  let sel = await p.evaluate(() => D.bozza.selezionati.slice());
  ok(sel.length === 1 && [ids[4], ids[5]].includes(sel[0]), 'aggiunto uno dei due senza voto');
  ok(await p.locator(`input[data-sel="${sel[0]}"]`).first().isChecked(), 'spunta visibile');
  ok((await p.locator('#toast').textContent()).startsWith('Aggiunto bb.'), 'avviso con le battute');
  ok((await btn.textContent()).includes('(1)'), 'conta aggiornata a 1');
  await btn.click(); await w();
  sel = await p.evaluate(() => D.bozza.selezionati.slice().sort());
  ok(sel.join() === [ids[4], ids[5]].sort().join(), 'secondo clic: l\'altro');
  ok(await btn.isDisabled() && (await btn.textContent()).includes('Nessun passaggio'), 'senza candidati: tasto spento con scritta chiara');
  ok((await p.locator('#selnote').textContent()).startsWith('2 passaggi'), 'nota in basso aggiornata');
  ok(!(await p.locator('#gocompose').isDisabled()), 'si può andare a comporre');
  /* casualità: su molte prove escono entrambi */
  const visti = await p.evaluate(() => { const s = new Set(); for (let k = 0; k < 40; k++) { D.bozza.selezionati = []; aggiungiSenzaVoto('op111'); s.add(D.bozza.selezionati[0]); } return s.size; });
  ok(visti === 2, 'scelta a caso tra i candidati');
  if (shots) { await p.evaluate(() => { D.bozza.selezionati = []; save(); render(); }); await w(); await p.screenshot({ path: `${shots}/v47.png` }); }
  ok(!errs.length, 'nessun errore: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? `${fails} FALLITI` : 'tutto ok'); process.exit(fails ? 1 : 0);
})();
