/* 4.9.4: spostamenti che durano nei giorni, arretrati distribuiti, salvataggio illeggibile, stato dato dopo,
   slot saltato, rinvio riattivato, ciclo mai iniziato. Uso: node tests/v494.js [cartella schermate] */
const { chromium } = require('playwright');
const path = require('path');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
const shots = process.argv[2] || null;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const nuova = async raw => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 })).newPage();
    p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.clock.install({ time: new Date('2026-12-22T09:00:00') });
    if (raw) await p.addInitScript(r => localStorage.setItem('circuiti_studio_v2', r), raw);
    await p.goto(U); await p.waitForTimeout(150); return p;
  };
  const shot = async (p, n) => { if (shots) { await p.clock.runFor(400); await p.screenshot({ path: path.join(shots, n) }); } };
  const giorno = async (p, i) => { await p.clock.setSystemTime(new Date(`2026-12-${i}T09:00:00`)); await p.evaluate(() => { PIANO = null; }); };
  const g = p => p.evaluate(() => pianoCarico().giorni.slice(0, 15).map(x => x.length));

  /* 1. date promesse: 24 Quasi in scadenza il 24, 25 e 26 dicembre; tre giorni a 0% */
  let p = await nuova();
  await p.evaluate(() => {
    D.impostazioni.visto_versione = APP_VERSION;
    const l = C.frammenti.filter(f => !C.hidden.has(f.brano)).slice(0, 40).map(f => f.id), t = todayStr(); window.L = l;
    l.forEach(id => { D.stato_frammenti[id] = 'consolidato'; });
    window.V = (id, k, s, v) => D.riascolti.push({ frammento: id, data: dayAdd(t, -k), voto: v, stato: s, fonte: 'mano', t: dayAdd(t, -k) + 'T10:00:00' });
    l.slice(0, 24).forEach((id, i) => V(id, 12 - i % 3, 'quasi', 8.5));
    D.impostazioni.carico_max = 8; D.impostazioni.capacita = { '2026-12-24': 0, '2026-12-25': 0, '2026-12-26': 0 }; azzeraBilancio();
  });
  const prom = await p.evaluate(() => Object.fromEntries([...pianoCarico().voci.values()].map(v => [v.fid, v.data])));
  ok(Object.values(prom).every(d => d < '2026-12-24' || d > '2026-12-26'), 'piano: nessuno il 24, 25 e 26');
  let rotte = 0;
  for (const i of [23, 24, 25, 26, 27]) {
    await giorno(p, i);
    const oggi = await p.evaluate(() => daRipassare().map(f => f.id)), t = `2026-12-${i}`;
    rotte += oggi.filter(id => prom[id] > t).length;
    if (i > 23 && i < 27) ok(oggi.length === 0, `il ${i} (0%) la lista è vuota`);
    if (i === 23) await p.evaluate(() => daRipassare().forEach(f => setVotoStato(f.id, 'quasi', 'mano')));
  }
  ok(rotte === 0, 'nessun passaggio torna prima della data promessa');
  const att = Object.values(prom).filter(d => d === '2026-12-27').length;
  ok((await p.evaluate(() => daRipassare().length)) === att && att > 0, `il 27 tornano i ${att} promessi`);
  ok(await p.evaluate(() => { const id = daRipassare()[0].id; setVotoStato(id, 'quasi', 'mano'); return !D.bilancio.voci[id] || pianoCarico() && !D.bilancio.voci[id]; }), 'un voto nuovo chiude la data promessa');
  /* giorno al 50%: la percentuale non si riapplica a quel che resta */
  await p.evaluate(() => { const t = todayStr(); D.riascolti = []; L.slice(0, 8).forEach(id => D.riascolti.push({ frammento: id, data: dayAdd(t, -13), voto: 8.5, stato: 'quasi', fonte: 'mano', t: 'x' })); D.impostazioni.capacita = { '2026-12-28': 0.5 }; azzeraBilancio(); });
  ok((await g(p))[1] === 4, '50% di 8: ne restano 4');
  await giorno(p, 28); ok((await g(p))[0] === 4, 'il giorno dopo sono ancora 4, non 2');
  await p.evaluate(() => { const f = daRipassare()[0]; setVotoStato(f.id, 'quasi', 'mano'); }); ok((await g(p))[0] === 3, 'dopo un voto ne restano 3');
  /* bilanciamento spento: le date dei giorni ridotti durano lo stesso */
  await p.evaluate(() => { D.impostazioni.bilancia = false; const t = todayStr(); D.riascolti = []; L.slice(0, 6).forEach(id => D.riascolti.push({ frammento: id, data: dayAdd(t, -14), voto: 8.5, stato: 'quasi', fonte: 'mano', t: 'x' })); D.impostazioni.capacita = { '2026-12-28': 0 }; azzeraBilancio(); });
  const a1 = await g(p); await giorno(p, 29); const a2 = await g(p);
  ok(a1[0] === 0 && a2[0] === a1[1] && a2[0] < 6, 'bilanciamento spento: il giorno dopo valgono le date promesse');

  /* 2. arretrati: 40 passaggi scaduti da 10 giorni, massimo 8 */
  p = await nuova();
  await p.evaluate(() => {
    D.impostazioni.visto_versione = APP_VERSION; const t = todayStr(), l = C.frammenti.filter(f => !C.hidden.has(f.brano)).slice(0, 44).map(f => f.id);
    l.forEach((id, i) => { D.stato_frammenti[id] = 'consolidato'; D.riascolti.push({ frammento: id, data: dayAdd(t, -24), voto: i < 40 ? 8.5 : 6, stato: i < 40 ? 'quasi' : 'inciampa', fonte: 'mano', t: 'x' }); });
    D.impostazioni.carico_max = 8; azzeraBilancio();
  });
  let r = await g(p); console.log('    arretrati', r.join(' '));
  ok(r[0] === 8 && Math.max(...r) <= 8 && r.reduce((a, x) => a + x, 0) === 44, '44 arretrati: 8 oggi, mai più di 8 al giorno, nessuno perso');
  ok(await p.evaluate(() => daRipassare().filter(f => infoVoto(f.id).s.id === 'inciampa').length) === 4, 'i 4 Sufficiente restano a oggi');
  await giorno(p, 23); r = await g(p); ok(r[0] <= 8 && r.reduce((a, x) => a + x, 0) === 44, 'se salti anche oggi la lista resta entro il massimo: ' + r.join(' '));

  /* 3. rinvio riattivato, ciclo mai iniziato */
  const x = await p.evaluate(() => {
    const id = L2(), t = todayStr(); function L2() { return C.frammenti.filter(f => !C.hidden.has(f.brano))[50].id; }
    D.stato_frammenti[id] = 'consolidato'; D.riascolti.push({ frammento: id, data: dayAdd(t, -20), voto: 8.5, stato: 'quasi', fonte: 'mano', t: 'x' });
    rinvia([id], 9); const a = infoVoto(id).rit; setVotoStato(id, 'lento', 'mano'); const b = infoVoto(id).rit; setVoto(id, null, 'mano'); const c = infoVoto(id).rit;
    chiudiRinvio(id, 'mano'); const d = infoVoto(id).rit;
    setCiclo(id, 3, 5); D.cicli[id].dal = dayAdd(t, -8); const z = statoCiclo(id).rit; setCiclo(id, null);
    return { a, b, c, d, z };
  });
  ok(x.a === -9 && x.b === -6 && x.c === -9 && x.d === 6, 'rinvio: chiuso dal voto, riattivato se togli il voto, toglibile a mano ' + JSON.stringify(x));
  ok(x.z === 8, 'ciclo intensivo mai iniziato: 8 giorni di ritardo');

  /* 4. slot saltato e stato dato dopo */
  p = await nuova();
  await p.evaluate(() => { D.impostazioni.visto_versione = APP_VERSION; D.impostazioni.rep_per_rep = true; const l = C.frammenti.filter(f => f.brano === 'op111').slice(0, 2).map(f => f.id); window.L = l;
    l.forEach(id => { D.stato_frammenti[id] = 'consolidato'; }); D.bozza.circuiti = [{ andate: 3, slot: l }]; startSession('scritti'); });
  const w = async (ms = 500) => { await p.clock.runFor(ms); await p.waitForTimeout(60); };
  await w(8000); await p.click('[data-act="skipslot"]'); await w();
  if (await p.$('#ask-ok') && await p.evaluate(() => $('#sheet').classList.contains('on'))) { await p.click('#ask-ok'); await w(); }
  ok(await p.evaluate(() => D.sessione_aperta.pos.s === 1), 'primo slot saltato');
  await p.click('[data-act="fatto"]'); await w(); ok(await p.isVisible('#r1ok'), 'secondo slot: chiede lo stato');
  await p.click('#r1ok'); await w();
  ok(await p.isVisible('[data-act="statotardi"]'), 'senza stato: compare «Dai lo stato»'); await shot(p, 'stato-dopo.png');
  await p.click('[data-act="statotardi"]'); await w(); await p.click('[data-sk="quasi"]'); await w();
  ok(!(await p.$('[data-act="statotardi"]')) && await p.evaluate(() => infoVoto(L[1]).s.id === 'quasi'), 'stato dato: la riga sparisce e il voto vale');
  for (let i = 0; i < 3; i++) { await p.click('[data-act="fatto"]'); await w(); }
  ok(await p.evaluate(() => { const S = D.sessione_aperta, e = S.log.find(l => l.frammento === L[1]); return S.pos.a === 2 && S.pos.s === 0 && e.stato === 'quasi' && e.tardi === true && !!e.test; }), 'registro con stato e «tardi»');
  await p.click('[data-act="fatto"]'); await w(); ok(await p.isVisible('#r1ok'), 'andata 2: lo slot saltato chiede ancora il test');

  /* 5. salvataggio illeggibile */
  const rotto = '{"versione":3,"sessioni":[{"id":"s1"';
  p = await nuova(rotto); await p.clock.runFor(1000); await p.waitForTimeout(100);
  ok(await p.evaluate(() => { save(); return localStorage.getItem('circuiti_studio_v2'); }) === rotto, 'i dati originali non vengono sovrascritti');
  ok(await p.evaluate(() => localStorage.getItem(KEY_KO)) === rotto, 'copia tenuta a parte');
  ok((await p.textContent('#sheet')).includes('I dati salvati non si leggono'), 'avviso all\'avvio'); await shot(p, 'illeggibile.png');
  await p.click('#sheet [data-act="closesheet"]'); await p.clock.runFor(400);
  ok((await p.textContent('main')).includes('non si leggono'), 'avviso in home');
  await p.evaluate(() => replaceAll({ sessioni: [], impostazioni: {} }, 'ok')); 
  ok(await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('circuiti_studio_v2')); return Array.isArray(o.sessioni) && !datiKO; }), 'dopo il ripristino di un backup si salva di nuovo');
  p = await nuova(JSON.stringify({ versione: 3, sessioni: [], frammenti_utente: [null], rinvii: [null], impostazioni: { visto_versione: '4.9.3' } }));
  ok(await p.evaluate(() => D.frammenti_utente.length === 0 && !!C && !datiKO), 'una voce vuota non blocca l\'avvio');

  ok(errs.length === 0, 'nessun errore: ' + errs.join('|'));
  await b.close(); console.log(fails ? fails + ' FALLITI' : 'TUTTO OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
