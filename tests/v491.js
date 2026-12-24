/* 4.10: capacità del giorno (ridimensionare i giorni nel carico). Uso: node tests/v491.js */
const { chromium } = require('playwright');
const path = require('path');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
  await p.goto(U); await p.waitForTimeout(450);
  ok(await p.evaluate(() => APP_VERSION) === '5.3.0', 'versione 5.3.0');
  const ids = await p.evaluate(() => {
    D.impostazioni.visto_versione = APP_VERSION;
    const l = C.frammenti.filter(f => !C.hidden.has(f.brano)).slice(0, 20).map(f => f.id), t = todayStr();
    l.forEach(id => { D.stato_frammenti[id] = 'consolidato'; D.riascolti.push({ frammento: id, data: dayAdd(t, -20), voto: 10, stato: 'pronto', fonte: 'mano', t: dayAdd(t, -20) + 'T10:00:00' }); });
    D.impostazioni.carico_max = 10; D.impostazioni.bilancia = false; azzeraBilancio(); return l;
  });
  const info = () => p.evaluate(() => { const P = pianoCarico(); return { g: P.giorni.slice(0, 8).map(g => g.length), tot: P.giorni.reduce((a, g) => a + g.length, 0) }; });
  let r = await info(); ok(r.g[1] === 20 && r.tot === 20, 'base: 20 domani (bilanciamento spento)');
  const dom = await p.evaluate(() => dayAdd(todayStr(), 1));
  await p.evaluate(d => { D.impostazioni.capacita = { [d]: 0 }; azzeraBilancio(); }, dom);
  r = await info(); console.log('   ', JSON.stringify(r));
  ok(r.g[1] === 0 && r.tot === 20 && Math.max(...r.g) <= 4, '0%: domani vuoto, passaggi sparsi prima e dopo (non ammassati)');
  ok(await p.evaluate(ids => ids.every(id => scadenza(id).rit !== -1), ids), 'scadenza(): nessuno è in scadenza domani (rit<0)');
  await p.evaluate(d => { D.impostazioni.capacita = { [d]: 0.5 }; azzeraBilancio(); }, dom);
  r = await info(); console.log('   50%', JSON.stringify(r)); ok(r.g[1] === 10 && r.tot === 20, '50% di 20 previsti: domani 10, gli altri 10 spostati');
  await p.evaluate(() => { delete D.impostazioni.capacita; azzeraBilancio(); });
  r = await info(); ok(r.g[1] === 20, 'tolta la capacità: di nuovo 20');
  /* anche all'indietro: 10 passaggi Pronto in scadenza fra 3 giorni, il giorno al 0% */
  const r3 = await p.evaluate(ids => {
    const t = todayStr(); D.riascolti = D.riascolti.filter(x => !ids.slice(10).includes(x.frammento));
    ids.slice(10).forEach(id => D.riascolti.push({ frammento: id, data: dayAdd(t, -18), voto: 10, stato: 'pronto', fonte: 'mano', t: dayAdd(t, -18) + 'T10:00:00' }));
    D.impostazioni.capacita = { [dayAdd(t, 3)]: 0 }; azzeraBilancio();
    const P = pianoCarico(), mv = ids.slice(10).map(id => P.voci.get(id));
    return { g: P.giorni.slice(0, 8).map(g => g.length), indietro: mv.filter(v => v.data < v.dn).length, oltre: mv.filter(v => giorniTra(v.data, v.dn) > v.anti).length, avanti: mv.filter(v => v.data > v.dn).length };
  }, ids);
  console.log('   ', JSON.stringify(r3));
  ok(r3.g[3] === 0 && r3.indietro > 0 && r3.oltre === 0, 'giorno al 0%: parte dei passaggi anticipata, mai oltre un quarto della pausa (5 giorni)');
  await p.evaluate(() => { delete D.impostazioni.capacita; azzeraBilancio(); });
  /* interfaccia */
  await p.evaluate(() => { location.hash = '#carico'; });
  await p.waitForTimeout(400);
  await p.evaluate(d => { caricoSel = d; render(); }, dom);
  await p.click('[data-act="ccap"]'); await p.waitForTimeout(300);
  await p.click('.ccp[data-v="0"]'); await p.click('#ccok'); await p.waitForTimeout(300);
  ok(await p.evaluate(d => capGiorno(d) === 0, dom), 'da interfaccia: giorno al 0%');
  ok((await p.textContent('body')).includes('giorno di pausa'), 'il dettaglio dice giorno di pausa');
  ok(errs.length === 0, 'nessun errore: ' + errs.join('|'));
  await b.close(); console.log(fails ? fails + ' FALLITI' : 'TUTTO OK'); process.exit(fails ? 1 : 0);
})();
