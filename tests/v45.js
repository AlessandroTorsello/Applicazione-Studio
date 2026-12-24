/* 4.5: tasto «Mescola» nella composizione dei circuiti.
   Uso: node tests/v45.js [cartella schermate] */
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
  const shot = async name => { if (shots) { await w(250); await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); } };
  await p.goto(U); await w();
  ok(await p.evaluate(() => APP_VERSION) === '5.2.5', 'versione 5.2.5');

  /* analisi di una disposizione: coppie stesso brano attaccate (anche ultimo→primo), coppie vicine nella partitura nello stesso circuito */
  const esame = () => p.evaluate(() => {
    const C2 = D.bozza.circuiti.map(c => c.slot); let attaccati = 0, vicini = [];
    const pos = {}; C2.flat().forEach(id => { tuttiDi(fr(id).brano).forEach((f, k) => { pos[f.id] = k; }); });
    C2.forEach(sl => { const n = sl.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (j === i || (n === 2 && i === 1)) continue; if (fr(sl[i]).brano === fr(sl[j]).brano) attaccati++; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (fr(sl[i]).brano === fr(sl[j]).brano && Math.abs(pos[sl[i]] - pos[sl[j]]) === 1) vicini.push({ i, j, n }); });
    return { attaccati, vicini, lens: C2.map(s => s.length), andate: D.bozza.circuiti.map(c => c.andate), tutti: C2.flat().sort().join() };
  });
  const prepara = (ids, slot) => p.evaluate(([ids, slot]) => {
    D.impostazioni.visto_versione = APP_VERSION;
    ids.forEach(id => { D.stato_frammenti[id] = 'consolidato'; });
    D.bozza.selezionati = ids.slice(); D.bozza.circuiti = chunk(ids, slot).map((s, k) => ({ andate: 3 + (k % 2), slot: s }));
    save(); location.hash = '#compose';
  }, [ids, slot]);
  /* ids consecutivi di un brano (in ordine di battuta) */
  const consecutivi = (bid, n, da) => p.evaluate(([bid, n, da]) => tuttiDi(bid).slice(da, da + n).map(f => f.id), [bid, n, da]);

  /* caso 1: 3 circuiti da 3, tre brani, tre frammenti consecutivi per brano (in ordine: tutto attaccato) */
  const m = await consecutivi('mephisto', 3, 4), o = await consecutivi('op111', 3, 4), n = await consecutivi('nabucco', 3, 2);
  await prepara([...m, ...o, ...n], 3); await w(700);
  ok(await p.locator('[data-act="mescola"]').count() === 1, 'tasto Mescola nella composizione');
  const prima = await esame();
  ok(prima.attaccati > 0, 'prima: frammenti dello stesso brano uno dopo l\'altro');
  await shot('v45-prima');
  let tuttoBene = true;
  for (let k = 0; k < 8; k++) {
    await p.click('[data-act="mescola"]'); await w(250);
    const e = await esame();
    if (e.attaccati || e.vicini.length || e.tutti !== prima.tutti || e.lens.join() !== '3,3,3' || e.andate.join() !== prima.andate.join()) { tuttoBene = false; console.log(e); }
  }
  ok(tuttoBene, '3 brani × 3 vicini in 3 circuiti da 3: brani sempre alternati, vicini sempre in circuiti diversi, slot e andate invariati (8 prove)');
  await shot('v45-dopo');

  /* caso 2: un solo circuito da 4 con due brani, due coppie vicine: niente attaccati, vicini a metà (distanza 2) */
  const m2 = await consecutivi('mephisto', 2, 10), o2 = await consecutivi('op111', 2, 10);
  await prepara([...m2, ...o2], 4); await w(600);
  let ok2 = true;
  for (let k = 0; k < 6; k++) { await p.click('[data-act="mescola"]'); await w(200); const e = await esame(); if (e.attaccati || e.vicini.some(v => Math.min(v.j - v.i, v.n - (v.j - v.i)) !== 2)) { ok2 = false; console.log(e); } }
  ok(ok2, 'un circuito da 4, due brani: alternati e i vicini a metà del circuito');

  /* caso 3: un brano solo, 4 vicini, 2 circuiti da 2 → nessuna coppia vicina nello stesso circuito */
  const m3 = await consecutivi('mephisto', 4, 20);
  await prepara(m3, 2); await w(600);
  let ok3 = true;
  for (let k = 0; k < 6; k++) { await p.click('[data-act="mescola"]'); await w(200); const e = await esame(); if (e.vicini.length) { ok3 = false; console.log(e); } }
  ok(ok3, 'un brano solo: i frammenti vicini finiscono in circuiti diversi');

  /* caso 4: circuito da 3 con una coppia vicina obbligata */
  const m4 = await consecutivi('mephisto', 2, 30);
  await prepara(m4.concat(await consecutivi('op111', 1, 30)), 3); await w(600);
  await p.click('[data-act="mescola"]'); await w(200);
  const e4 = await esame();
  ok(e4.vicini.length === 1 && e4.vicini[0].i === 0, 'circuito da 3 con una coppia vicina obbligata: uno dei due è primo');
  /* caso 5: separazione impossibile (un brano, 5 frammenti consecutivi, un circuito): li dispone comunque al meglio, mai uno accanto al suo vicino */
  const r5 = await p.evaluate(() => { const ids = tuttiDi('mephisto').slice(0, 5).map(f => f.id); let buoni = true;
    for (let k = 0; k < 10; k++) { const s = mescolaCircuiti([{ andate: 3, slot: ids.slice() }])[0].slot.map(id => ids.indexOf(id));
      if (s.length !== 5 || new Set(s).size !== 5) buoni = false;
      for (let i = 0; i < 5; i++) if (Math.abs(s[i] - s[(i + 1) % 5]) === 1) buoni = false; }
    return buoni; });
  ok(r5, 'un brano solo in un circuito da 5: nessun errore, nessun vicino accanto all\'altro');
  ok(!errs.length, 'nessun errore' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? `${fails} FALLITI` : 'tutto ok'); process.exit(fails ? 1 : 0);
})();
