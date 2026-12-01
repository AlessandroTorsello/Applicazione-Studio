/* 4.1.2: «Nuovi da testare» senza scadenza, recupero dallo storico dei passaggi spariti, nessun ritorno dopo un esito.
   Uso: node tests/v412.js */
const { chromium } = require('playwright');
const path = require('path');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const w = (ms = 500) => p.waitForTimeout(ms);
  await p.goto(U); await w();
  const ids = await p.evaluate(() => C.frammenti.filter(f => f.brano === 'rach39-6' && eNuovo(f.id)).slice(0, 6).map(f => f.id));
  /* dati come li lascia la 4.1.1: tre passaggi segnati 5 giorni fa e spariti dalla coda, uno risegnato oggi
     (data slittata a oggi), uno con Non regge dopo la sessione, uno studiato in una sessione con vecchi id del Nabucco */
  await p.evaluate(ids => {
    const g = n => dayAdd(todayStr(), n);
    D.impostazioni.visto_versione = '4.1.1';
    D.sessioni = [
      { id: 's1', tipo: 'libera', data: g(-5), inizio: g(-5) + 'T09:00:00', brani: [], studiati: [ids[0], ids[1], ids[2], ids[3]], log: [], circuiti: [] },
      { id: 's2', tipo: 'libera', data: g(0), inizio: g(0) + 'T09:00:00', brani: [], studiati: [ids[2]], log: [], circuiti: [] },
      { id: 's3', tipo: 'libera', data: g(-4), inizio: g(-4) + 'T09:00:00', brani: [], studiati: ['nabucco-sinfonia-25-30'], log: [], circuiti: [] }];
    D.da_testare = [{ frammento: ids[2], data: g(0) }];
    D.esiti_nuovi = [{ frammento: ids[3], data: g(-2), esito: 'non_regge' }];
    localStorage.setItem('circuiti_studio_v2', JSON.stringify(D));
  }, ids);
  await p.reload(); await w(900);
  const q = await p.evaluate(() => ({ coda: nuoviDaTestare().map(f => f.id), dt: D.da_testare, salvato: JSON.parse(localStorage.getItem('circuiti_studio_v2')).da_testare.length }));
  const nab = await p.evaluate(() => CATALOGO.rinomina_frammenti['nabucco-sinfonia-25-30']);
  ok(q.coda.includes(ids[0]) && q.coda.includes(ids[1]), 'i passaggi spariti tornano in «Nuovi da testare»');
  ok(q.coda.includes(ids[2]), 'il passaggio risegnato oggi resta visibile (prende la data della prima sessione)');
  ok(!q.coda.includes(ids[3]), 'un passaggio con Non regge dopo la sessione non torna');
  ok(nab && q.coda.includes(nab), 'sessione con il vecchio id del Nabucco: torna il frammento lungo ' + nab);
  ok(q.salvato === q.dt.length && q.dt.length === 4, 'coda salvata (4 voci)');
  /* nessuna scadenza: 30 giorni dopo è ancora lì */
  const tardi = await p.evaluate(() => { const v = D.da_testare.map(x => x.data); D.da_testare.forEach(x => { x.data = dayAdd(todayStr(), -30); }); const r = nuoviDaTestare().length; D.da_testare.forEach((x, i) => { x.data = v[i]; }); return r; });
  ok(tardi === 4, 'segnati 30 giorni fa: la coda è ancora intera');
  /* Regge e Non regge li tolgono e un nuovo avvio non li rimette */
  await p.evaluate(ids => { esitoNuovo(ids[0], true); esitoNuovo(ids[1], false); }, ids);
  await p.reload(); await w(900);
  const q2 = await p.evaluate(() => nuoviDaTestare().map(f => f.id));
  ok(!q2.includes(ids[0]) && !q2.includes(ids[1]) && q2.length === 2, 'dopo Regge / Non regge non ricompaiono al riavvio');
  /* Riporta tra i nuovi: non torna in coda per sessioni vecchie */
  await p.evaluate(ids => { setStatoFr(ids[0], 'nuovo'); }, ids);
  await p.reload(); await w(900);
  ok(!(await p.evaluate(() => nuoviDaTestare().map(f => f.id))).includes(ids[0]), '«Riporta tra i nuovi» non lo rimette in coda per le sessioni passate');
  /* risegnare e togliere la spunta in una sessione nuova non cancella la voce più vecchia */
  await p.evaluate(ids => { const s = { id: 's4', tipo: 'libera', data: todayStr(), brani: [], studiati: [], log: [], circuiti: [] }; D.sessioni.push(s); segnaStudiati(s, [ids[2]]); segnaStudiati(s, []); }, ids);
  ok((await p.evaluate(() => nuoviDaTestare().map(f => f.id))).includes(ids[2]), 'spunta messa e tolta oggi: il passaggio segnato giorni fa resta');
  ok(!errs.length, 'nessun errore JavaScript ' + errs.join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} controlli falliti` : '\ntutti i controlli superati');
  process.exit(fails ? 1 : 0);
})();
