/* 4.3: «Per scadenza» al posto di «Per voto»; ciclo di studio per frammento (n giorni di studio, m di pausa).
   Uso: node tests/v43.js [cartella schermate] */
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
  ok(await p.evaluate(() => APP_VERSION) === '5.2.5', 'versione 5.2.5');
  ok(await p.evaluate(() => { const x = normalize({ cicli: [1] }); return x.cicli && !Array.isArray(x.cicli) && typeof normalize({}).cicli === 'object'; }), 'cicli nei dati (sempre un oggetto)');

  /* A Quasi 16 giorni fa (2 di ritardo), B Sufficiente 4 giorni fa (2), Cp Pronto oggi (in pausa 21), Dl Pulito lento 3 giorni fa (in pausa 5) */
  const A = 'op111-6-10', B = 'op111-16-19', Cp = 'op111-20-23', Dl = 'op111-24-28', E = 'op111-29-31';
  const base = () => p.evaluate(([A, B, Cp, Dl]) => {
    const t = todayStr(), g = k => dayAdd(t, -k), e = (f, v, k, s) => ({ circuito: 1, andata: 1, etichetta: 'A1', frammento: f, brano: 'op111', secondi: 300, rep_completate: 4, test: { g: g(k) }, voto: v, stato: s, cieco: true, app: '4.2.1' });
    D.impostazioni.visto_versione = APP_VERSION; D.cicli = {}; D.rinvii = []; D.storia_frammenti = []; D.impostazioni.ciclo_default = undefined;
    D.sessioni = [{ id: 's1', tipo: 'circuito', modo: 'scritti', data: g(16), inizio: g(16) + 'T09:00:00', circuiti: [], log: [e(A, 8.5, 16, 'quasi')] },
      { id: 's2', tipo: 'circuito', modo: 'scritti', data: g(4), inizio: g(4) + 'T09:00:00', circuiti: [], log: [e(B, 5.5, 4, 'inciampa')] },
      { id: 's4', tipo: 'circuito', modo: 'scritti', data: g(3), inizio: g(3) + 'T09:00:00', circuiti: [], log: [e(Dl, 7, 3, 'lento')] },
      { id: 's3', tipo: 'circuito', modo: 'scritti', data: t, inizio: t + 'T09:00:00', circuiti: [], log: [e(Cp, 10, 0, 'pronto')] }];
    save();
  }, [A, B, Cp, Dl]);
  await base(); await p.reload(); await w(800);

  /* Per scadenza */
  await p.evaluate(() => { location.hash = '#select'; }); await w(700);
  ok((await txt('#pervoto summary')).includes('Per scadenza') && (await txt('#pervoto .pill')) === '4', '«Per scadenza» con tutti i frammenti che hanno una scadenza');
  await p.click('#pervoto summary'); await w(300);
  const ordine = await p.evaluate(() => [...document.querySelectorAll('#pervoto [data-score^="pv:"]')].map(x => x.dataset.score.slice(3)).slice(0, 4).join());
  ok(ordine === [B, A, Dl, Cp].join(), 'ordine: scaduti dal ritardo più grande (a parità lo stato più indietro), poi in pausa dal più vicino');
  ok(await p.evaluate(() => [...document.querySelectorAll('#pervoto .dchip')].slice(0, 4).map(x => x.textContent).join() === '+2 g,+2 g,fra 5 g,fra 21 g' && document.querySelector('#pervoto .accbody').textContent.includes('Mai votati')), 'giorni su ogni riga (+2 g, fra 3 g…), in fondo «Mai votati»');
  await shot('v43-per-scadenza');

  /* ciclo dalla pagina del frammento, su un frammento mai votato */
  await p.evaluate(E => { location.hash = '#frag/' + E; }, E); await w(700);
  ok((await txt('[data-act="ciclo"]')) === 'Ciclo intensivo', 'pagina del frammento: tasto Ciclo intensivo');
  await p.click('[data-act="ciclo"]'); await w();
  ok(await p.inputValue('#cyn') === '3' && await p.inputValue('#cym') === '6' && (await txt('#cyok')) === 'Attiva' && !(await p.locator('#cyno').count()), 'foglio: 3 giorni di studio e 6 di pausa di partenza');
  await shot('v43-ciclo-foglio');
  await p.click('#cyok'); await w(600);
  const c1 = await p.evaluate(E => ({ c: D.cicli[E], s: D.storia_frammenti.pop(), x: scadenza(E), t: votoTesto(E), due: daRipassare().map(f => f.id) }), E);
  ok(c1.c && c1.c.n === 3 && c1.c.m === 6 && c1.c.dal === await p.evaluate(() => todayStr()) && c1.s.tipo === 'ciclo_attivato', 'ciclo salvato con data di inizio e nella storia dei frammenti');
  ok(c1.x.rit === 0 && c1.t === 'ciclo intensivo 3+6 · giorno 1 di 3' && c1.due.includes(E), 'senza voto: da ripassare oggi, giorno 1 di 3');
  ok((await txt('[data-act="ciclo"]')) === 'Ciclo intensivo 3+6' && (await txt('main')).includes('ciclo intensivo 3+6 · giorno 1 di 3'), 'la pagina mostra il ciclo');
  await shot('v43-ciclo-pagina');

  /* regola dei giorni: sessioni finte con E nel registro */
  const conGiorni = (fid, giorni, dal) => p.evaluate(([fid, giorni, dal]) => {
    const t = todayStr(); D.cicli[fid].dal = dayAdd(t, -dal);
    D.sessioni = D.sessioni.filter(s => !s.finta);
    giorni.forEach((k, j) => D.sessioni.push({ id: 'f' + j + fid, finta: true, tipo: 'circuito', modo: 'scritti', data: dayAdd(t, -k), inizio: dayAdd(t, -k) + 'T10:00:00', circuiti: [], log: [{ circuito: 1, andata: 1, etichetta: 'A1', frammento: fid, brano: 'op111', secondi: 200, rep_completate: 4 }] }));
    save(); const x = scadenza(fid); return { rit: x.rit, t: votoTesto(fid), due: daRipassare().some(f => f.id === fid) };
  }, [fid, giorni, dal]);
  let r = await conGiorni(E, [0], 0);
  ok(r.rit === -1 && r.t === 'ciclo intensivo 3+6 · giorno 1 di 3 fatto' && !r.due, 'studiato oggi: fatto, torna domani');
  r = await conGiorni(E, [1], 1);
  ok(r.rit === 0 && r.t === 'ciclo intensivo 3+6 · giorno 2 di 3' && r.due, 'studiato ieri: oggi il giorno 2');
  r = await conGiorni(E, [3], 3);
  ok(r.rit === 2 && r.due, 'due giorni saltati a metà blocco: in ritardo di 2, il conto non si azzera');
  r = await conGiorni(E, [2, 1, 0], 2);
  ok(r.rit === -7 && r.t === 'ciclo intensivo 3+6 · pausa, torna fra 7 giorni' && !r.due, 'tre giorni di studio: 6 giorni interi di pausa, torna fra 7');
  r = await conGiorni(E, [9, 8, 7], 10);
  ok(r.rit === 0 && r.t === 'ciclo intensivo 3+6 · pausa finita' && r.due, 'pausa finita: torna da ripassare');
  r = await conGiorni(E, [5, 4, 3, 1], 6);
  ok(r.rit === -4 && !r.due, 'un giorno di studio durante la pausa non la cambia');
  r = await conGiorni(E, [12, 11, 4], 13);
  ok(r.rit === -3 && r.t.includes('pausa, torna fra 3 giorni'), 'giorni saltati a metà blocco traslano tutto: il terzo giorno chiude il blocco anche dopo 6 giorni fermo');
  r = await conGiorni(E, [12, 11], 13);
  ok(r.rit === 10 && r.t.includes('giorno 3 di 3') && r.due, 'fermo da 11 giorni a metà blocco: tocca il giorno 3');

  /* con i cinque stati: il ciclo decide */
  ok(await p.evaluate(B => { setCiclo(B, 3, 6); const t = todayStr(); D.sessioni.push({ id: 'oggiB', tipo: 'circuito', modo: 'scritti', data: t, inizio: t + 'T11:00:00', circuiti: [], log: [{ circuito: 1, andata: 1, etichetta: 'A1', frammento: B, brano: 'op111', secondi: 100, rep_completate: 4 }] }); save();
    return infoVoto(B).rit === 2 && !daRipassare().some(f => f.id === B) && votoTesto(B) === 'Sufficiente · ciclo intensivo 3+6 · giorno 1 di 3 fatto'; }, B), 'stato scaduto ma studiato oggi nel ciclo: non è da ripassare; il voto resta visibile');
  ok(await p.evaluate(Cp => { setCiclo(Cp, 3, 6); return !daRipassare().some(f => f.id === Cp) && votoTesto(Cp) === 'Pronto · ciclo intensivo 3+6 · giorno 1 di 3 fatto' && (D.sessioni = D.sessioni.filter(s => s.id !== 's3'), setVotoStato(Cp, 'pronto', 'mano', { cieco: false }), daRipassare().some(f => f.id === Cp)); }, Cp), 'Pronto (pausa 21) col ciclo: lo studio di oggi conta come giorno 1; con il solo voto a mano, è da studiare');
  ok(await p.evaluate(Cp => { setCiclo(Cp, null); return !D.cicli[Cp] && !daRipassare().some(f => f.id === Cp) && infoVoto(Cp).rit === -21 && D.storia_frammenti.pop().tipo === 'ciclo_tolto'; }, Cp), 'tolto il ciclo torna la pausa dello stato');
  ok(await p.evaluate(Dl => { setCiclo(Dl, 3, 6); rinvia([Dl], 3); const x = scadenza(Dl); const a = x.rit === -3 && !!x.rinvio && votoTesto(Dl).endsWith('rinviato, torna fra 3 giorni'); setVotoStato(Dl, 'quasi', 'mano', { cieco: false }); return a && scadenza(Dl).rit === 0; }, Dl), 'un rinvio sposta anche il ciclo; un voto nuovo lo chiude');

  /* foglio: cambia i numeri, poi diventano quelli di partenza; togli */
  await p.evaluate(E => { location.hash = '#frag/' + E; render(); }, E); await w(700);
  await p.click('[data-act="ciclo"]'); await w();
  ok((await txt('#cyok')) === 'Salva' && await p.locator('#cyno').count() === 1, 'ciclo attivo: Salva e Togli il ciclo');
  await p.fill('#cyn', '4'); await p.fill('#cym', '5'); await p.click('#cyok'); await w(600);
  ok(await p.evaluate(E => D.cicli[E].n === 4 && D.cicli[E].m === 5 && D.impostazioni.ciclo_default.n === 4 && D.storia_frammenti.pop().tipo === 'ciclo_cambiato', E), 'numeri cambiati, data di inizio tenuta');
  await p.click('[data-act="ciclo"]'); await w(); await p.fill('#cym', '0'); await p.click('#cyok'); await w(300);
  ok(await p.locator('.sheet.on #cyok').count() === 1 && await p.evaluate(E => D.cicli[E].m === 5, E), 'pausa 0 rifiutata');
  await p.click('#cyno'); await w(600);
  ok(await p.evaluate(E => !D.cicli[E], E) && (await txt('[data-act="ciclo"]')) === 'Ciclo intensivo' && (await txt('#cyno').catch(() => '')) === '', 'tolto dal ciclo intensivo dal foglio');
  await p.evaluate(() => { location.hash = '#frag/op111-32-33'; }); await w(600);
  await p.click('[data-act="ciclo"]'); await w();
  ok(await p.inputValue('#cyn') === '4' && await p.inputValue('#cym') === '5', 'un nuovo ciclo parte dagli ultimi numeri usati');
  await p.click('.sheet.on [data-act="closesheet"]'); await w();

  /* dalla scheda del frammento nella scelta dei passaggi: attivare e togliere */
  await p.evaluate(() => { location.hash = '#select'; }); await w(700);
  await p.evaluate(Dl => openPreview(Dl), Dl); await w();
  ok((await txt('.sheet.on [data-act="ciclo"]')) === 'Ciclo intensivo 3+6', 'scheda del frammento: tasto del ciclo intensivo');
  await p.click('.sheet.on [data-act="ciclo"]'); await w();
  await p.click('#cyno'); await w(600);
  ok(await p.evaluate(Dl => !D.cicli[Dl], Dl), 'tolto dal ciclo intensivo dalla scheda');
  await p.evaluate(Dl => setCiclo(Dl, 3, 6), Dl);
  /* tasto delle novità */
  await p.evaluate(() => { location.hash = '#settings'; }); await w(600);
  ok(await p.evaluate(() => { const b = document.querySelector('[data-act="news"]'); return !b || b.textContent.trim().startsWith('Novità della versione 5'); }), 'tasto: Novità della versione 5');
  /* scelta dei passaggi: etichetta «intensivo»; backup; rinomine del catalogo */
  await p.evaluate(B => { location.hash = '#select'; }, B); await w(700);
  ok(await p.locator(`.frow:has([data-score="sel:${B}"]) .tag:text("intensivo")`).count() >= 1 || await p.evaluate(B => [...document.querySelectorAll('.frow')].some(r => r.innerHTML.includes(B) && r.querySelector('.tag') && [...r.querySelectorAll('.tag')].some(t => t.textContent === 'intensivo')), B), 'etichetta «intensivo» sulle righe');
  await shot('v43-scelta');
  ok(await p.evaluate(B => !!datiBackup().cicli[B], B), 'i cicli sono nel backup');
  ok(await p.evaluate(() => { const R = CATALOGO.rinomina_frammenti || {}, o = Object.keys(R)[0]; if (!o) return true; const x = normalize({ cicli: { [o]: { n: 3, m: 6, dal: '2026-11-01' } } }); return !!x.cicli[R[o]] && !x.cicli[o]; }), 'cicli passano ai frammenti rinominati del catalogo');
  /* 4.4: Storico › Brani con tutti i frammenti e il tasto Intensivo */
  await p.evaluate(() => { location.hash = '#tutti'; }); await w(700);
  ok((await txt('.seg .on')) === 'Brani' && await p.locator('details[data-tutti]').count() >= 5, 'Storico › Brani: un elenco per brano');
  await p.click('details[data-tutti="op111"] summary'); await w(300);
  const nOp = await p.evaluate(() => tuttiDi('op111').length);
  ok(await p.locator('details[data-tutti="op111"] .frow').count() === nOp, 'tutti i frammenti del brano');
  const chip = p.locator(`details[data-tutti="op111"] [data-act="ciclo"][data-id="${A}"]`);
  ok((await chip.innerText()) === 'Intensivo', 'tasto Intensivo spento');
  await p.evaluate(() => window.scrollTo(0, 400)); await chip.click(); await w(); await p.click('#cyok'); await w(600);
  ok(await p.evaluate(A => !!D.cicli[A], A) && (await p.locator(`details[data-tutti="op111"] [data-act="ciclo"][data-id="${A}"]`).innerText()).startsWith('Intensivo ') && await p.locator('details[data-tutti="op111"][open]').count() === 1, 'attivato dall\'elenco: il brano resta aperto');
  await shot('v44-brani');
  await p.click(`details[data-tutti="op111"] [data-act="ciclo"][data-id="${A}"]`); await w(); await p.click('#cyno'); await w(600);
  ok(await p.evaluate(A => !D.cicli[A], A), 'tolto dall\'elenco');
  /* 4.4: nel circuito in corso */
  await p.evaluate(A => { D.bozza.cfg = { tipo: 'circuito', slot: 3, andate: 3, modo: 'scritti' }; D.bozza.selezionati = [A, 'op111-11-15', 'op111-16-19']; D.bozza.circuiti = []; save(); location.hash = '#compose'; }, A); await w(800);
  const avvia = p.locator('[data-act="start"], button:has-text("Inizia")').first();
  if (await avvia.count()) { await avvia.click(); await w(800); }
  const inRun = await p.evaluate(() => location.hash === '#run' && !!D.sessione_aperta);
  ok(inRun, 'circuito avviato');
  if (inRun) {
    const fid = await p.evaluate(() => { const S = D.sessione_aperta; return S.circuiti[S.pos.c].slot[S.pos.s].frammento; });
    ok(await p.locator('.l3 [data-act="ciclo"]').count() === 1, 'nel circuito: tasto Intensivo sul frammento in corso');
    await shot('v44-circuito');
    await p.click('.l3 [data-act="ciclo"]'); await w(); await p.click('#cyok'); await w(700);
    ok(await p.evaluate(fid => !!D.cicli[fid] && location.hash === '#run', fid) && (await txt('.l3 [data-act="ciclo"]')).startsWith('Intensivo '), 'attivato dal circuito, si resta nel circuito');
  }
  /* 4.4: niente famiglie né trillo 3-5 */
  await p.evaluate(() => { location.hash = '#form/op111/op111-6-10'; }); await w(600);
  ok(!/Famiglia|Trillo/.test(await txt('main')), 'modulo del frammento senza famiglia né trillo 3-5');
  ok(!errs.length, 'nessun errore JavaScript ' + errs.join(' | '));
  await b.close();
  console.log(fails ? `${fails} FALLITI` : 'tutto ok');
  process.exit(fails ? 1 : 0);
})();
