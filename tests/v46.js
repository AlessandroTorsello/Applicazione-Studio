/* 4.6: brani suonati a lezione, i passaggi tornano dopo metà della pausa del loro stato.
   Uso: node tests/v46.js [cartella schermate] */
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
  ok(await p.evaluate(() => APP_VERSION) === '5.3.2', 'versione 5.3.2');

  /* op111: Pr Pronto di 16 giorni fa (tocca fra 5) · Nr Non regge di 3 giorni fa (in ritardo) · Qt Quasi di 25 giorni fa
     (tetto 28 giorni dal voto) · Ok Pronto di oggi (21 > 11: non si sposta) · Cy col ciclo intensivo · Nu nuovo */
  const ids = await p.evaluate(() => tuttiDi('op111').slice(0, 6).map(f => f.id));
  const [Pr, Nr, Qt, Ok, Cy, Nu] = ids;
  await p.evaluate(([Pr, Nr, Qt, Ok, Cy, Nu]) => {
    const t = todayStr(), g = k => dayAdd(t, -k), e = (f, k, s, v) => ({ circuito: 1, andata: 1, etichetta: 'A1', frammento: f, brano: 'op111', secondi: 300, rep_completate: 4, test: { g: g(k) }, voto: v, stato: s, cieco: true, app: '4.5.0' });
    const ses = (id, k, l) => ({ id, tipo: 'circuito', modo: 'scritti', data: g(k), inizio: g(k) + 'T09:00:00', circuiti: [], log: l });
    D.impostazioni.visto_versione = APP_VERSION;
    [Pr, Nr, Qt, Ok, Cy].forEach(id => { D.stato_frammenti[id] = 'consolidato'; }); D.stato_frammenti[Nu] = 'nuovo';
    D.sessioni = [ses('s1', 25, [e(Qt, 25, 'quasi', 8.5)]), ses('s2', 16, [e(Pr, 16, 'pronto', 10), e(Cy, 16, 'pronto', 10)]), ses('s3', 3, [e(Nr, 3, 'non_regge', 3)]), ses('s4', 0, [e(Ok, 0, 'pronto', 10)])];
    D.cicli[Cy] = { n: 3, m: 6, dal: g(16), ora: g(16) + 'T09:00:00', app: '4.5.0' };
    D.rinvii = []; save();
  }, ids);
  await p.reload(); await w(800);
  const nrId = await p.evaluate(Nr => infoVoto(Nr).s.id, Nr);
  ok(nrId === 'non_regge' || nrId === 'nonregge' || (await p.evaluate(Nr => infoVoto(Nr).s.liv, Nr)) === 0, 'dati: Non regge riconosciuto');

  /* scheda della lezione */
  await p.evaluate(() => { location.hash = '#home'; }); await w(500);
  await p.locator('[data-act="lezione"]').first().click(); await w(500);
  ok(await p.locator('[data-lb="op111"]').count() === 1, 'scheda lezione: elenco dei brani con le spunte');
  ok(await p.locator('[data-lb="op111"]').isChecked() === false, 'nessun brano spuntato all\'inizio');
  await p.locator('#lm').fill('60');
  await p.locator('[data-lb="op111"]').check(); await w(300);
  const att = await p.evaluate(() => { const t = todayStr(); return passaggiLezione('op111', t).map(x => [x.fid, giorniTra(t, x.fino)]); });
  const m = new Map(att);
  ok(m.get(Pr) === 11, 'Pronto di 16 giorni fa: torna fra 11 giorni (metà di 21, in su)');
  ok(m.get(Nr) === 1, 'Non regge: torna domani');
  ok(m.get(Qt) === 3, 'Quasi di 25 giorni fa: 7 giorni, ma il tetto (28 giorni dal voto) lo ferma a 3');
  ok(!m.has(Ok), 'Pronto di oggi: tocca fra 21, la lezione non lo anticipa né lo sposta');
  ok(!m.has(Cy) && !m.has(Nu), 'esclusi il ciclo intensivo e i nuovi');
  ok((await p.locator('.lzb .lzn').first().textContent()) === att.length + ' passaggi', 'conteggio accanto al brano');
  await p.locator('.lzb details summary').first().click(); await w(250);
  await shot('v46-scheda-lezione');
  await p.locator(`[data-lf="${Qt}"]`).uncheck(); await w(200);
  ok((await p.locator('.lzb .lzn').first().textContent()) === (att.length - 1) + ' passaggi', 'togliere un passaggio aggiorna il conteggio');
  await p.locator('#lsave').click(); await w(600);
  const dopo = await p.evaluate(([Pr, Nr, Qt]) => {
    const s = D.sessioni.find(x => x.tipo === 'lezione');
    return { s, r: D.rinvii.filter(r => r.lezione === s.id).map(r => r.frammento), tPr: votoTesto(Pr), rip: daRipassare().map(f => f.id), q: infoVoto(Qt).rit, nr: infoVoto(Nr).rit };
  }, [Pr, Nr, Qt]);
  ok(dopo.s && dopo.s.brani.join() === 'op111' && dopo.s.log[0].secondi === 3600, 'la lezione salva i brani e il tempo');
  ok(dopo.r.includes(Pr) && dopo.r.includes(Nr) && !dopo.r.includes(Qt), 'rinvii creati per i passaggi spuntati, non per quello tolto');
  ok(dopo.tPr === 'Pronto · 16 giorni fa · suonato a lezione, torna fra 11 giorni', 'pagina del frammento: «suonato a lezione»');
  ok(!dopo.rip.includes(Nr) && dopo.rip.includes(Qt) && dopo.nr === -1, 'Non regge esce da «Da ripassare» fino a domani; il Quasi tolto resta');

  /* un voto nuovo chiude lo spostamento */
  ok(await p.evaluate(Pr => { setVotoStato(Pr, 'quasi', 'mano'); return !infoVoto(Pr).rinvio && infoVoto(Pr).rit === -20; }, Pr), 'un voto nuovo chiude lo spostamento della lezione (5.1: ha tenuto 16 giorni, quindi 20 e non 14)');

  /* riepilogo ed eliminazione della lezione */
  const sid = dopo.s.id;
  await p.evaluate(sid => { location.hash = '#summary/' + sid; }, sid); await w(600);
  ok((await p.locator('main').textContent()).includes('Brani suonati'), 'riepilogo della lezione: brani suonati');
  await p.locator('[data-act="delsess"]').click(); await w(400); await p.locator('#ask-ok').click(); await w(600);
  ok(await p.evaluate(([sid, Nr]) => !D.rinvii.some(r => r.lezione === sid) && infoVoto(Nr).rit >= 0, [sid, Nr]), 'eliminare la lezione annulla gli spostamenti');

  /* lezione nel passato prima dell'ultimo voto: niente */
  ok(await p.evaluate(Ok => spostaLezione(Ok, dayAdd(todayStr(), -2)) === null, Ok), 'lezione precedente all\'ultimo voto: nessuno spostamento');

  ok(!errs.length, 'nessun errore JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} controlli falliti` : '\ntutto ok');
  process.exit(fails ? 1 : 0);
})();
