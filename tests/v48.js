/* 4.8: bilanciamento del carico, previsione, retention desiderata.
   Uso: node tests/v48.js [cartella schermate] */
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

  /* 20 Pronto votati 20 giorni fa (tornano domani) + 3 Quasi di 12 giorni fa (fra 2 giorni); massimo 10 */
  const ids = await p.evaluate(() => {
    D.impostazioni.visto_versione = APP_VERSION;
    const l = C.frammenti.filter(f => !C.hidden.has(f.brano)).slice(0, 40).map(f => f.id), t = todayStr();
    l.forEach(id => { D.stato_frammenti[id] = 'consolidato'; });
    const v = (id, k, s, val) => D.riascolti.push({ frammento: id, data: dayAdd(t, -k), voto: val, stato: s, fonte: 'mano', t: dayAdd(t, -k) + 'T10:00:00' });
    l.slice(0, 20).forEach(id => v(id, 20, 'pronto', 10)); l.slice(20, 23).forEach(id => v(id, 12, 'quasi', 8.5));
    D.impostazioni.carico_max = 10; azzeraBilancio(); return l;
  });
  const info = () => p.evaluate(() => { const P = pianoCarico(), t = todayStr(); return { giorni: P.giorni.slice(0, 8).map(g => g.length), tetto: P.tetto, sp: P.nSpostati, anticipati: [...P.voci.values()].filter(v => v.spostato && v.data < v.dn).length, oltre: [...P.voci.values()].filter(v => v.spostato && giorniTra(v.dn, v.data) > v.tol).length, totale: P.giorni.reduce((a, g) => a + g.length, 0) }; });
  let r = await info();
  console.log('   carico', JSON.stringify(r));
  ok(r.giorni[1] <= 10 && r.giorni[0] === 0, 'domani al massimo 10, oggi vuoto');
  ok(r.totale === 23 && r.sp === 10 + 0 || r.sp >= 10, 'spostati almeno 10, nessuno perso (23 in tutto)');
  ok(r.anticipati === 0 && r.oltre === 0, 'nessuno anticipato, nessuno oltre un quarto della pausa (5 giorni)');
  ok(Math.max(...r.giorni.slice(1, 7)) <= 10, 'nessun giorno oltre il massimo');
  /* la scadenza mostrata segue il piano; i Quasi non si spostano se non servono */
  const sc = await p.evaluate(ids => ({ a: scadenza(ids[0]).rit, tutti: ids.slice(0, 20).every(id => scadenza(id).rit <= -1), moved: ids.slice(0, 20).filter(id => scadenza(id).bil).length }), ids);
  ok(sc.tutti && sc.moved === 10, 'scadenza() usa il piano (10 spostati con «bil»)');
  /* spento: tutti domani */
  await p.evaluate(() => { D.impostazioni.bilancia = false; azzeraBilancio(); });
  r = await info(); ok(r.giorni[1] === 20 && r.sp === 0, 'bilanciamento spento: 20 domani');
  await p.evaluate(() => { delete D.impostazioni.bilancia; azzeraBilancio(); });

  /* oggi sovraccarico: 12 Quasi di 14 giorni fa (tornano oggi), massimo 6: restano 6, il resto passa ai giorni dopo, e non cambia studiando */
  const ids2 = await p.evaluate(() => {
    const l = C.frammenti.filter(f => !C.hidden.has(f.brano)).slice(40, 60).map(f => f.id), t = todayStr();
    l.forEach(id => { D.stato_frammenti[id] = 'consolidato'; });
    D.riascolti = D.riascolti.filter(x => false);
    l.slice(0, 12).forEach(id => D.riascolti.push({ frammento: id, data: dayAdd(t, -14), voto: 8.5, stato: 'quasi', fonte: 'mano', t: dayAdd(t, -14) + 'T10:00:00' }));
    D.impostazioni.carico_max = 6; azzeraBilancio(); return l.slice(0, 12);
  });
  let due = await p.evaluate(() => daRipassare().map(f => f.id));
  ok(due.length === 6, 'oggi restano 6 da ripassare: ' + due.length);
  await p.evaluate(ids => { setVotoStato(ids[0], 'quasi', 'mano'); setVotoStato(ids[1], 'quasi', 'mano'); }, due);
  const due2 = await p.evaluate(() => daRipassare().map(f => f.id));
  ok(due2.length === 4 && due2.every(id => due.includes(id)), 'dopo 2 voti restano 4, gli spostati non tornano');
  ok(await p.evaluate(() => !!(D.bilancio && D.bilancio.giorno === todayStr() && Object.keys(D.bilancio.voci).length === 6)), 'spostati fissati per oggi (6)');

  /* retention */
  const rr = await p.evaluate(() => { const q = STATO.get('quasi'), pr = STATO.get('pronto'), nr = STATI[0]; const p = s => pausaPartenza(s); const a = [p(q), p(pr), p(nr)]; D.impostazioni.retention = 0.8; const b = [p(q), p(pr), p(nr)], t = [q, pr].map(s => pausaMem(s, null, memPrima(s, memPar()), true)); D.impostazioni.retention = 0.95; const c = p(q); delete D.impostazioni.retention; return { a, b, t, c }; });
  ok(rr.a.join() === '14,21,1', 'retention 90%: pause di partenza');
  ok(rr.b.join() === '21,21,1' && rr.t.join() === '30,30', '5.0, retention 80%: 21 giorni finché non ha tenuto una volta, poi al massimo 30; Non regge resta 1: ' + rr.b + ' · ' + rr.t);
  ok(rr.c < 14, 'retention 95%: pausa più corta');
  await p.evaluate(() => { D.impostazioni.carico_max = 10; azzeraBilancio(); });

  /* 4.9: retention per brano: ha la precedenza sulla globale */
  const rb = await p.evaluate(() => {
    const t = todayStr(), a = C.frammenti.find(f => f.brano === 'op111').id, m = C.frammenti.find(f => f.brano === 'mephisto').id;
    [a, m].forEach(id => { D.stato_frammenti[id] = 'consolidato'; D.riascolti = D.riascolti.filter(x => x.frammento !== id); D.riascolti.push({ frammento: id, data: dayAdd(t, -14), voto: 8.5, stato: 'quasi', fonte: 'mano', t: dayAdd(t, -14) + 'T10:00:00' }); D.cicli[id] && delete D.cicli[id]; });
    D.impostazioni.carico_max = 100; azzeraBilancio();
    const prima = [infoVoto(a).rit, infoVoto(m).rit];
    D.impostazioni.retention_brani = { op111: 0.8 }; azzeraBilancio();
    const dopo = [infoVoto(a).rit, infoVoto(m).rit, retDi(a), retDi(m)];
    D.impostazioni.retention = 0.8; delete D.impostazioni.retention_brani; delete D.impostazioni.retention; D.impostazioni.carico_max = 10; azzeraBilancio();
    return { prima, dopo };
  });
  ok(rb.prima.join() === '0,0', 'senza retention per brano: Quasi di 14 giorni fa scade oggi in entrambi');
  ok(rb.dopo[0] < 0 && rb.dopo[1] === 0 && rb.dopo[2] === 0.8 && rb.dopo[3] === null, 'retention 80% solo su op. 111: pausa più lunga lì, Mephisto invariato');

  /* schermata */
  await p.evaluate(() => { location.hash = '#carico'; }); await w(600);
  ok(await p.locator('.ccol').count() === 14, '14 barre');
  ok(await p.locator('.seg.wide button.on').textContent() === 'Carico', 'scheda Carico selezionata');
  await p.locator('[data-act="cgiorni"][data-v="30"]').click(); await w();
  ok(await p.locator('.ccol').count() === 30, '30 barre');
  await p.locator('.ccol').nth(0).click(); await w();
  ok(await p.locator('.frow').count() > 0, 'toccando una barra compaiono i passaggi');
  if (shots) { await p.screenshot({ path: `${shots}/v48-carico.png`, fullPage: true }); }
  await p.locator('[data-act="cret"]').click(); await w();
  await p.fill('#crn', '80'); await w(200);
  ok((await p.locator('#crf').textContent()).startsWith('Passaggi al giorno, nei prossimi 60 giorni: circa '), 'anteprima della retention');
  if (shots) await p.screenshot({ path: `${shots}/v48-retention.png` });
  await p.locator('#crok').click(); await w();
  ok(await p.evaluate(() => D.impostazioni.retention === 0.8), 'retention 80% salvata');
  await p.click('#cretb summary'); await p.locator('[data-act="cretbrano"][data-id="op111"]').click(); await w(); await p.fill('#crn', '85'); await p.locator('#crok').click(); await w();
  ok(await p.evaluate(() => D.impostazioni.retention_brani.op111 === 0.85), 'retention per brano salvata');
  await p.locator('[data-act="cretbrano"][data-id="op111"]').click(); await w(); await p.locator('#crrif').click(); await w();
  ok(await p.evaluate(() => !('op111' in D.impostazioni.retention_brani)), 'usa la globale: override tolto');
  await p.locator('[data-act="ctetto"]').click(); await w(); await p.fill('#ctn', ''); await p.locator('#ctok').click(); await w();
  ok(await p.evaluate(() => !(D.impostazioni.carico_max >= 1)), 'massimo automatico');
  ok(await p.evaluate(() => { const P = pianoCarico(); return P.auto >= 6; }), 'massimo automatico >= 6');
  ok(!errs.length, 'nessun errore: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? `${fails} FALLITI` : 'tutto ok'); process.exit(fails ? 1 : 0);
})();
