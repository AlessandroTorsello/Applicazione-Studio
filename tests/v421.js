/* 4.2.1: Inciampa diventa Sufficiente (pausa 2 giorni, anche dopo una prova), freccetta della partitura giusta in ogni
   sezione della scelta dei passaggi, rinvio dei passaggi da ripassare di un numero di giorni scelto da te.
   Uso: node tests/v421.js [cartella schermate] */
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
  ok(await p.evaluate(() => APP_VERSION) === '5.0.0', 'versione 5.0.0');
  ok(await p.evaluate(() => { const s = STATO.get('inciampa'); return s.nome === 'Sufficiente' && s.breve === 'Sufficiente' && s.pausa === 2 && s.valore === 6 && STATI.map(x => x.nome).join() === 'Non regge,Sufficiente,Pulito lento,Quasi,Pronto'; }),
    'Inciampa si chiama Sufficiente, pausa di 2 giorni (l\'id resta per i voti salvati)');

  /* dati: A Quasi di 16 giorni fa (da ripassare, 2 di ritardo), B Sufficiente di 4 giorni fa (2 di ritardo), Cp Pronto di oggi */
  const A = 'op111-6-10', B = 'op111-16-19', Cp = 'op111-20-23';
  await p.evaluate(([A, B, Cp]) => {
    const t = todayStr(), g = k => dayAdd(t, -k), e = (f, v, k, s) => ({ circuito: 1, andata: 1, etichetta: 'A1', frammento: f, brano: 'op111', secondi: 300, rep_completate: 4, test: { g: g(k) }, voto: v, stato: s, cieco: true, app: '4.2.0' });
    D.impostazioni.visto_versione = '4.2.1';
    D.sessioni = [{ id: 's1', tipo: 'circuito', modo: 'scritti', data: g(16), inizio: g(16) + 'T09:00:00', circuiti: [], log: [e(A, 8.5, 16, 'quasi')] },
      { id: 's2', tipo: 'circuito', modo: 'scritti', data: g(4), inizio: g(4) + 'T09:00:00', circuiti: [], log: [e(B, 5.5, 4, 'inciampa')] },
      { id: 's3', tipo: 'circuito', modo: 'scritti', data: t, inizio: t + 'T09:00:00', circuiti: [], log: [e(Cp, 10, 0, 'pronto')] }];
    save();
  }, [A, B, Cp]);
  await p.reload(); await w(800);
  ok(await p.evaluate(B => votoTesto(B) === 'Sufficiente · 4 giorni fa · da ripassare, 2 giorni di ritardo' && infoVoto(B).rit === 2, B), 'un Sufficiente di 4 giorni fa: 2 giorni di ritardo');
  ok((await txt('.qlist')).includes('Sufficiente'), 'home: lo stato si chiama Sufficiente');

  /* freccetta della partitura: lo stesso frammento è in «Da ripassare oggi», in «Per voto» e nell'elenco del brano */
  await p.evaluate(() => { location.hash = '#select'; }); await w(700);
  await p.evaluate(() => { const d = document.querySelector('details.acc[data-brano="op111"]'); if (!d.open) d.querySelector('summary').click(); }); await w(300);
  const vis = k => p.evaluate(k => { const x = document.querySelector(`[data-scorebox="${k}"]`); return !!x && !x.hidden && !!x.querySelector('img') && x.getBoundingClientRect().height > 20; }, k);
  ok(await p.locator(`[data-score="rip:${B}"]`).count() === 1 && await p.locator(`[data-score="pv:${B}"]`).count() === 1 && await p.locator(`[data-score="sel:${B}"]`).count() === 1, 'tre copie del frammento, ognuna con la sua chiave');
  await p.click(`details[data-brano="op111"] [data-score="sel:${B}"]`); await w(400);
  ok(await vis(`sel:${B}`) && !(await vis(`pv:${B}`)) && !(await vis(`rip:${B}`)), 'nell\'elenco del brano la freccetta apre il ritaglio sotto la sua riga');
  await shot('v421-partitura-elenco');
  await p.click(`[data-score="rip:${B}"]`); await w(400);
  ok(await vis(`rip:${B}`), 'in «Da ripassare oggi» la freccetta apre il suo ritaglio');
  await p.click(`[data-score="rip:${B}"]`); await w(200); await p.click(`details[data-brano="op111"] [data-score="sel:${B}"]`); await w(200);
  ok(!(await vis(`rip:${B}`)) && !(await vis(`sel:${B}`)), 'e lo richiude');
  ok(await p.evaluate(() => { const b = document.createElement('div'); b.innerHTML = '<button data-score="x:1"></button><div data-scorebox="x:1" data-fid="op111-6-10" hidden></div><button data-score="x:1"></button><div data-scorebox="x:1" data-fid="op111-6-10" hidden></div>'; document.body.append(b); bindScores(b); b.querySelectorAll('[data-score]')[1].click(); const r = [...b.querySelectorAll('[data-scorebox]')].map(x => x.hidden).join(); b.remove(); openScores.delete('x:1'); return r === 'true,false'; }),
    'anche con due chiavi uguali si apre il ritaglio che segue la freccetta');

  /* rinvio dalla scelta dei passaggi: si spuntano, si scrive il numero di giorni */
  ok(await p.evaluate(() => daRipassare().map(f => f.id).join()) === `${B},${A}`, "prima del rinvio: due da ripassare (stesso ritardo: prima lo stato più indietro)");
  await p.click('[data-act="rinviadue"]'); await w();
  ok(await p.locator('.sheet.on [data-rv]').count() === 2 && await p.locator('#rvok').isDisabled(), 'foglio del rinvio: i due passaggi, nessuno spuntato');
  await p.check(`.sheet.on [data-rv="${A}"]`); await p.fill('#rvg', '5'); await w(200);
  ok((await txt('#rvp')).startsWith('Torna in «Da ripassare»') === false && (await txt('#rvp')).startsWith('1 passaggio torna in «Da ripassare»'), 'anteprima: quando torna');
  await shot('v421-rinvio');
  await p.click('#rvok'); await w(600);
  const r1 = await p.evaluate(A => ({ due: daRipassare().map(f => f.id).join(), t: votoTesto(A), r: D.rinvii[D.rinvii.length - 1] }), A);
  ok(r1.due === B && r1.t === 'Quasi · 16 giorni fa · rinviato, torna fra 5 giorni' && r1.r.giorni === 5 && r1.r.app === '5.0.0' && r1.r.fino > r1.r.il, 'rinviato di 5 giorni: esce da «Da ripassare» e lo dice');
  ok((await txt('.card.due .label')).includes('· 1'), 'la scelta dei passaggi si aggiorna');

  /* rinvio dalla pagina del frammento; togliere il rinvio */
  await p.evaluate(B => { location.hash = '#frag/' + B; }, B); await w(700);
  await p.click('[data-act="rinvia"]'); await w();
  ok(await p.locator('.sheet.on [data-rv]').count() === 0 && (await txt('.sheet.on h2')).startsWith('Rinvia bb.') && !(await p.locator('#rvno').count()), 'dalla pagina del frammento: un solo passaggio, niente da togliere');
  await p.fill('#rvg', '2'); await p.click('#rvok'); await w(600);
  ok(await p.evaluate(B => infoVoto(B).rit === -2 && !daRipassare().length, B) && (await txt('main')).includes('rinviato, torna fra 2 giorni'), 'rinviato anche se in ritardo; la pagina lo mostra');
  await p.click('[data-act="rinvia"]'); await w();
  ok(await p.locator('#rvno').count() === 1, 'con un rinvio attivo si può togliere');
  await p.click('#rvno'); await w(600);
  ok(await p.evaluate(B => infoVoto(B).rit === 2 && daRipassare().some(f => f.id === B) && D.rinvii.filter(r => r.frammento === B).pop().tolto === 'mano', B), 'tolto il rinvio torna da ripassare');

  /* un voto nuovo chiude il rinvio; il rinvio non anticipa mai; finito il rinvio il ritardo conta da lì */
  ok(await p.evaluate(A => { setVotoStato(A, 'lento', 'mano', { cieco: false }); const r = D.rinvii.filter(x => x.frammento === A).pop(); return r.tolto === 'voto' && infoVoto(A).rit === -4 && !infoVoto(A).rinvio; }, A), 'un voto nuovo chiude il rinvio (5.0: da Quasi a Lento la pausa di 6 giorni si accorcia a 4)');
  ok(await p.evaluate(Cp => { rinvia([Cp], 3); const i = infoVoto(Cp); return i.rit === -21 && !i.rinvio && votoTesto(Cp).endsWith('tocca fra 21 giorni'); }, Cp), 'un rinvio più corto della pausa non cambia niente');
  ok(await p.evaluate(B => { const t = todayStr(); D.rinvii.push({ frammento: B, il: dayAdd(t, -3), giorni: 1, fino: dayAdd(t, -2), app: '4.2.1' }); const i = infoVoto(B); return i.rit === 2 && !i.rinvio; }, B), 'rinvio finito: il ritardo resta quello della pausa se è più grande');
  ok(await p.evaluate(() => { const x = normalize({}); return Array.isArray(x.rinvii) && Array.isArray(datiBackup().rinvii); }), 'i rinvii sono nei dati e nel backup');

  /* prova: Sufficiente con la sua pausa; testi */
  ok(await p.evaluate(() => { setVotoStato('op111-24-28', VOTO.prova_sporco_stato, 'prova', {}); const i = infoVoto('op111-24-28'); return i.s.nome === 'Sufficiente' && i.rit === -2; }), 'prova: punto sporco = Sufficiente, torna fra 2 giorni');
  await p.evaluate(() => { location.hash = '#rules/metodo'; }); await w();
  const rg = await p.locator('#metodo').evaluate(e => e.textContent);
  ok(rg.includes('Sufficiente 2') && !rg.includes('Inciampa') && rg.includes('quei passaggi passano a Sufficiente'), 'regole: Sufficiente, 2 giorni di partenza, prova senza eccezione');
  ok(!errs.length, 'nessun errore JavaScript ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' controlli falliti' : 'tutti i controlli superati'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRORE DEL TEST', e); process.exit(2); });
