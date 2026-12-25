/* 4.2: cinque stati al posto del voto in decimi, pause in giorni al posto del calo, voto alla cieca,
   backup con la divisione dei frammenti e la storia di divisioni e unioni.
   Uso: node tests/v42.js [cartella schermate] */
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
  const txt = sel => p.locator(sel).first().innerText();
  const shot = async name => { if (shots) { await w(250); await p.screenshot({ path: `${shots}/${name}.png` }); } };
  await p.goto(U); await w();
  ok(await p.evaluate(() => APP_VERSION) === '5.4.0', 'versione 5.4.0');
  ok(await p.evaluate(() => STATI.map(s => s.id + ':' + pausaPartenza(s)).join()) === 'non_regge:1,inciampa:2,lento:8,quasi:14,pronto:21', 'cinque stati con le pause dopo un primo voto (dal più indietro)');

  /* dati come li lascia la 4.1.2: voti in decimi, di giorni diversi */
  const A = 'op111-6-10', B = 'op111-16-19', Cq = 'op111-20-23', Dl = 'mephisto-202-206', E = 'op111-11-15';
  await p.evaluate(([A, B, Cq, Dl, E]) => {
    const t = todayStr(), g = k => dayAdd(t, -k), e = (f, v, k) => ({ circuito: 1, andata: 1, etichetta: 'A1', frammento: f, brano: f.split('-')[0], secondi: 300, rep_completate: 4, test: { g: g(k) }, voto: v });
    D.impostazioni.visto_versione = '4.1.2';
    D.sessioni = [
      { id: 'o1', tipo: 'circuito', modo: 'scritti', data: g(20), inizio: g(20) + 'T09:00:00', circuiti: [], log: [e(A, 8, 20)] },
      { id: 'o2', tipo: 'circuito', modo: 'scritti', data: g(16), inizio: g(16) + 'T09:00:00', circuiti: [], log: [e(Cq, 9, 16), e(B, 8.5, 16)] },
      { id: 'o3', tipo: 'circuito', modo: 'scritti', data: g(10), inizio: g(10) + 'T09:00:00', circuiti: [], log: [e(Dl, 7.5, 10)] },
      { id: 'o4', tipo: 'circuito', modo: 'scritti', data: g(5), inizio: g(5) + 'T09:00:00', circuiti: [], log: [e(A, 8.5, 5), e(E, 6.5, 5)] }];
    save();
  }, [A, B, Cq, Dl, E]);
  await p.reload(); await w(900);
  ok(await p.locator('.sheet.on').count() === 1 && (await txt('.sheet.on h2')).includes('versione 5'), 'chi arriva dalla 4.1.2 vede le novità della 5');
  await p.evaluate(() => { D.impostazioni.rep_per_rep = true; save(); closeSheet(); });   // qui si prova la guida Rep per Rep await w();
  const r = await p.evaluate(() => daRipassare().map(f => `${f.id}|${RIP.get(f.id).s.id}|${RIP.get(f.id).rit}`));
  /* Cq: 9 = Quasi, 16 giorni → +2; B: 8,5 = Quasi, 16 giorni → +2; Dl: 7,5 = Pulito lento, 10 giorni → +2 (5.1: la prima pausa è 8); E: 6,5 = Sufficiente, 5 giorni → +3;
     A: ultimo 8,5 di 5 giorni fa (il vecchio 8 di 20 giorni fa non conta) → non c'è. A parità di ritardo: stato più indietro, poi brano e battuta. */
  ok(r.join() === `${E}|inciampa|3,${Dl}|lento|2,${B}|quasi|2,${Cq}|quasi|2`, 'da ripassare: pausa finita, per ritardo, poi stato, brano e battuta: ' + r.join(' '));
  ok(await p.evaluate(A => !daRipassare().some(f => f.id === A) && votoTesto(A) === 'Quasi (8,5) · 5 giorni fa · tocca fra 13 giorni', A), 'conta l\'ultimo voto; i voti in decimi mostrano anche il numero (5.1: 18 giorni di pausa, perché aveva tenuto 15 giorni)');
  ok((await txt('.tile[data-act="ripasso"] .tn')) === '4' && (await txt('.tile[data-act="ripasso"]')).includes('pausa finita'), 'home: 4 da ripassare, «pausa finita»');
  ok(await p.locator('.qlist .q').count() === 3 && (await txt('.qlist .vchip')) === 'Sufficiente', 'home: i tre più in ritardo, col loro stato');
  await shot('v42-home');

  /* voto del test alla cieca */
  await p.evaluate(A => { D.bozza.cfg = Object.assign(D.bozza.cfg, { tipo: 'circuito', modo: 'scritti', slot: 1, andate: 3 }); D.bozza.selezionati = [A]; D.bozza.circuiti = [{ andate: 3, slot: [A] }]; save(); startSession(); }, A); await w(700);
  ok((await txt('.diag')) === 'Rep 1 è il test del giorno', 'Rep 1: nessun voto precedente in vista');
  await p.click('[data-act="fatto"]'); await w();
  const foglio = await txt('.sheet.on');
  ok(await p.locator('.sheet.on [data-sk]').count() === 5 && !/8,5|Quasi \(|giorni fa/.test(foglio) && foglio.includes('Alla cieca'), 'foglio del voto: cinque stati, alla cieca (nessun voto precedente)');
  await p.click('.sheet.on [data-sk="lento"]'); await w(200);
  await shot('v42-voto-alla-cieca');
  await p.click('.sheet.on [data-sk="lento"]'); await w(200);
  ok(!(await p.locator('.sheet.on [data-sk].on').count()), 'un secondo tocco toglie lo stato scelto');
  await p.click('.sheet.on [data-sk="pronto"]'); await p.click('#r1ok'); await w(300);
  ok((await txt('#toast')).includes('Pronto · torna fra 30 giorni · prima: Quasi (8,5), 5 giorni fa'), 'dopo il voto compare quello precedente: ' + await txt('#toast'));
  ok((await txt('.diag')) === 'Test di oggi: Pronto', 'Rep 2: stato di oggi');
  for (let i = 0; i < 3; i++) { await p.click('[data-act="fatto"]'); await w(300); }
  await p.evaluate(() => closeSession()); await w(600);
  const l = await p.evaluate(() => D.sessioni.find(s => s.log.some(x => x.stato)).log.find(x => x.stato));
  ok(l.stato === 'pronto' && l.voto === 10 && l.cieco === true && l.app === '5.4.0' && l.test, 'registro: stato, valore, alla cieca, versione dell\'app');
  ok(await p.evaluate(A => infoVoto(A).s.id === 'pronto' && infoVoto(A).rit === -30, A), 'Pronto: torna fra 30 giorni, il massimo (21 al primo voto, ma ha già tenuto due volte)');

  /* condizioni reali in Rep 3: da Pulito lento in su */
  ok(await p.evaluate(() => { const S = { cur: { test: { g: todayStr() }, voto: 7, stato: 'lento' } }, T = { cur: { test: { g: todayStr() }, voto: 5.5, stato: 'inciampa' } };
    return statoOggi(S, 'x').liv >= LIV(VOTO.rep3_reale_da) && statoOggi(T, 'x').liv < LIV(VOTO.rep3_reale_da); }), 'Rep 3 reale da Pulito lento in su');

  /* correzione del voto dallo storico: un voto in decimi resta com'era se non cambi stato */
  const sid = await p.evaluate(() => 'o3');
  await p.evaluate(sid => { location.hash = '#session/' + sid; }, sid); await w();
  await p.evaluate(() => editLog('o3', 0)); await w();
  ok(await p.locator('.sheet.on select#ev option').count() === 6 && (await p.locator('.sheet.on select#ev').inputValue()) === 'lento', 'correzione: elenco degli stati, scelto quello del voto in decimi');
  await p.click('#esave'); await w();
  ok(await p.evaluate(() => { const x = D.sessioni.find(s => s.id === 'o3').log[0]; return x.voto === 7.5 && !x.stato; }), 'salvando senza cambiare stato il 7,5 resta');
  await p.evaluate(() => editLog('o3', 0)); await w();
  await p.selectOption('.sheet.on select#ev', 'quasi'); await p.click('#esave'); await w();
  ok(await p.evaluate(() => { const x = D.sessioni.find(s => s.id === 'o3').log[0]; return x.voto === 8.5 && x.stato === 'quasi'; }), 'cambiando stato si salva lo stato');

  /* pagina del frammento */
  await p.evaluate(A => { location.hash = '#frag/' + encodeURIComponent(A); }, A); await w();
  const fp = await txt('main');
  ok(fp.includes('Pronto · oggi · tocca fra 30 giorni') && fp.includes('Pausa di 30 giorni, il massimo che hai scelto.') && /Quasi\s*8,5/.test(fp), 'pagina del frammento: stato e pausa in una riga, perché la pausa è quella, voti di prima col numero');
  ok(await p.locator('main svg.chart text', { hasText: 'Pronto' }).count() === 1, 'grafico del voto per stati');
  await shot('v42-frammento');
  /* voto a mano */
  await p.click('[data-act="votomano"]'); await w();
  ok(await p.locator('.sheet.on [data-sk]').count() === 5, 'voto a mano: cinque stati');
  await p.click('.sheet.on [data-sk="inciampa"]'); await p.click('#vmok'); await w();
  ok(await p.evaluate(A => { const v = D.riascolti.find(x => x.frammento === A && x.fonte === 'mano'); return v && v.stato === 'inciampa' && v.cieco === false && v.app === '5.4.0' && infoVoto(A).s.id === 'inciampa'; }, A), 'voto a mano salvato come stato (non alla cieca)');

  /* backup: divisione dei frammenti, rinomine, stati, storia delle divisioni */
  await p.evaluate(() => { dividiFrammento('op111-40-43'); }); await w();
  await p.fill('.sheet.on #dvn', '42'); await p.click('#dvok'); await w(1200);
  await p.evaluate(() => { unisciFrammento('op111-44-47'); }); await w(); await p.click('#ask-ok'); await w(1200);
  await p.evaluate(() => { delFrag('op111-2-4'); }); await w(); await p.click('#ask-ok'); await w(600);
  const st = await p.evaluate(() => D.storia_frammenti.map(x => x.tipo + ':' + JSON.stringify(x.da || x.frammento || x.in)));
  ok(st.length === 3 && st[0].startsWith('divisione:{"id":"op111-40-43","battute":"40-43"}') && st[1].startsWith('unione:') && st[2].startsWith('nascosto:'), 'storia dei frammenti: divisione, unione, nascosto: ' + st.join(' | '));
  const bk = await p.evaluate(() => { const x = datiBackup(); return { e: x.esportato, storia: x.storia_frammenti.length }; });
  const fr = id => bk.e.frammenti.find(f => f.id === id);
  ok(bk.e.app === '5.4.0' && bk.e.frammenti.length > 300 && fr('op111-40-43').battute === '40-41' && fr('op111-40-43').origine === 'modificato' && fr('op111-2-4').nascosto === true && bk.e.frammenti.some(f => f.battute === '42-43' && f.origine === 'aggiunto'),
    'backup: divisione dei frammenti com\'è oggi (modificati, aggiunti, nascosti)');
  ok(Object.keys(bk.e.rinomine_catalogo).length > 50 && bk.e.stati_voto.length === 5 && bk.e.brani.some(x => x.id === 'nabucco' && x.stato === 'nuovo') && bk.storia === 3, 'backup: rinomine del catalogo, stati con le pause, brani, storia');
  ok(await p.evaluate(() => { const x = normalize(JSON.parse(JSON.stringify(datiBackup()))); return !('esportato' in x) && x.storia_frammenti.length === 3; }), 'importando il backup l\'elenco esportato non entra nei dati');

  /* prova: punto sporco = Sufficiente, torna dopo 2 giorni come ogni Sufficiente (4.2.1) */
  ok(await p.evaluate(() => { setVotoStato('op111-24-28', VOTO.prova_sporco_stato, 'prova', {}); const i = infoVoto('op111-24-28'); return i.s.id === 'inciampa' && i.s.nome === 'Sufficiente' && i.rit === -2 && !daRipassare().some(f => f.id === 'op111-24-28'); }), 'prova: punto sporco = Sufficiente, torna fra 2 giorni');

  /* regole */
  await p.evaluate(() => { location.hash = '#rules/metodo'; }); await w();
  const rg = await p.locator('#metodo').evaluate(e => e.textContent);
  ok(rg.includes('Voto in cinque stati') && rg.includes('alla cieca') && rg.includes('un modello come FSRS') && !/cala da solo/.test(rg), 'regole del metodo aggiornate');
  ok(!errs.length, 'nessun errore JavaScript ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' controlli falliti' : 'tutti i controlli superati'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRORE DEL TEST', e); process.exit(2); });
