/* 5.0.0: pausa propria di ogni passaggio, «Regge» col primo circuito, massimo sui giorni di studio, cestino, mappa dei brani,
   unioni, drop-out, circuiti rimasti, un tocco per slot, voti a memoria, nuova disposizione delle sezioni.
   Uso: node tests/v500.js [cartella schermate] */
const { chromium } = require('playwright');
const path = require('path');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
const shots = process.argv[2] || null;
let fails = 0;
const fmt = x => String(Math.round(x * 10) / 10).replace('.', ',');
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const uguali = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a) + ' invece di ' + JSON.stringify(b)));
(async () => {
  const b = await chromium.launch(), errs = [];
  /* Pagina nuova al 22 dicembre 2026 (martedì), ore 9. raw = dati già salvati. */
  const nuova = async (raw, ora) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 })).newPage();
    p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.clock.install({ time: new Date(ora || '2026-12-22T09:00:00') });
    if (raw) await p.addInitScript(r => { if (!localStorage.getItem('circuiti_studio_v2')) localStorage.setItem('circuiti_studio_v2', r); }, typeof raw === 'string' ? raw : JSON.stringify(raw));
    await p.goto(U); await p.waitForTimeout(150);
    p.w = async (ms = 900) => { await p.clock.runFor(ms); await p.waitForTimeout(70); };
    p.txt = sel => p.locator(sel).first().innerText();
    p.vai = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.w(300); };
    p.tocca = async sel => { await p.click(sel); await p.w(); };
    p.hash = () => p.evaluate(() => decodeURIComponent(location.hash));
    p.foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n), fullPage: true }); };
    /* L = 40 passaggi consolidati di op. 111 I e Arietta; V(id, giorni fa, stato) = un voto a mano; T(id) = pausa di oggi */
    await p.evaluate(() => {
      D.impostazioni.visto_versione = APP_VERSION;
      window.L = [...inOrdine('op111'), ...inOrdine('op111-2')].map(f => f.id);
      window.V = (id, k, s, v) => { const x = STATO.get(s); D.riascolti.push({ frammento: id, data: dayAdd(todayStr(), -k), voto: v == null ? x.valore : v, stato: v == null ? s : undefined, scala: 10, fonte: 'mano', t: dayAdd(todayStr(), -k) + 'T06:00:00.000Z' }); PIANO = null; };
      window.S = (id, k, s, sec, extra) => { const x = STATO.get(s), d = dayAdd(todayStr(), -k); return Object.assign({ circuito: 1, andata: 1, etichetta: 'A1', frammento: id, brano: fr(id).brano, secondi: sec || 200, rep_completate: 4, test: { g: d }, voto: x.valore, stato: s, cieco: true, app: APP_VERSION }, extra || {}); };
      window.ses = (id, k, log, extra) => { const d = dayAdd(todayStr(), -k); D.sessioni.push(Object.assign({ id, tipo: 'circuito', modo: 'scritti', data: d, inizio: d + 'T10:00:00.000Z', fine: d + 'T11:00:00.000Z', circuiti: [{ n: 1, andate_previste: 3, slot: log.map((l, i) => ({ etichetta: 'A' + (i + 1), frammento: l.frammento })) }], log }, extra || {})); PIANO = null; };
      window.pausa = id => pausaDi(mappaVoti().get(id).ultimo, id);
      window.linea = id => mappaVoti().get(id).storia.map(e => [e.esito, Math.round(stabilita(e.m, STATO.get('quasi')))]);   // 5.1: esito e stabilità in giorni; i numeri del modello sono in tests/v510.js
      window.pulisci = () => { D.riascolti = []; D.sessioni = []; D.rinvii = []; D.cicli = {}; D.storia_frammenti = []; D.esiti_nuovi = []; D.cestino = []; D.rimasti = null; D.unioni_no = []; D.sessione_aperta = null; delete D.impostazioni.retention; delete D.impostazioni.pausa_max; delete D.impostazioni.carico_max; D.impostazioni.capacita = {}; D.bilancio = { giorno: null, voci: {} }; save(); };
      save();
    });
    return p;
  };

  /* ---------- 1. la pausa di ogni passaggio ---------- */
  let p = await nuova();
  ok(await p.evaluate(() => APP_VERSION) === '5.2.1', 'versione 5.2.1');
  let r = await p.evaluate(() => {
    pulisci(); const [a, q, c, d, e, f, g, h] = L;
    V(a, 14, 'quasi'); V(a, 0, 'quasi');                       // conferma dopo 14 giorni
    V(q, 3, 'quasi'); V(q, 0, 'quasi');                        // conferma dopo 3 giorni
    V(c, 14, 'quasi'); V(c, 6, 'lento'); V(c, 0, 'quasi');     // è sceso a Lento, poi è risalito
    V(d, 6, 'lento'); V(d, 0, 'lento');                        // fermo
    V(e, 9, 'quasi', 8); V(e, 0, 'lento', 7.5);                // mezzo punto in meno, tra due voti in decimi
    V(f, 20, 'pronto'); V(f, 0, 'non_regge');                  // crollo
    V(g, 0, 'quasi'); V(h, 0, 'pronto');                       // primo voto
    return { p: [a, q, c, d, e, f, g, h].map(pausa), l: [a, q, c, d, e].map(linea) };
  });
  uguali(r.p, [17, 15, 7, 7, 8, 1, 14, 21], 'due Quasi possono tornare in giorni diversi: confermato dopo 14 giorni 17, dopo 3 giorni 15, risalito da Lento 7, primo voto 14');
  uguali(r.l[0], [[null, 14], ['tiene', 17]], 'conferma alla pausa giusta: stabilità da 14 a 17 giorni');
  uguali(r.l[2], [[null, 14], ['cala', 5], ['sale', 7]], 'cala: stabilità da 14 a 5 giorni; sale: 7');
  uguali(r.l[3], [[null, 11], ['fermo', 9]], 'fermo sotto Quasi: stabilità un po\' più corta');
  uguali(r.l[4], [[null, 14], ['pari', 14]], 'mezzo punto tra due voti in decimi non conta');
  r = await p.evaluate(() => {
    pulisci(); const [a, q, c] = L; [90, 69, 46, 21, 0].forEach(k => V(a, k, 'pronto')); V(q, 0, 'pronto');
    const x = [pausa(a), pausa(q)]; D.impostazioni.pausa_max = 60; const y = [pausa(a), pausa(q)]; delete D.impostazioni.pausa_max;
    D.impostazioni.retention = 0.8; const z = [pausa(a), pausa(q)]; D.impostazioni.retention = 0.95; const w = [pausa(a), pausa(q)]; delete D.impostazioni.retention;
    D.impostazioni.retention_brani = { op111: 0.8 }; V(c, 20, 'quasi'); V(c, 0, 'quasi'); const k = pausa(c); delete D.impostazioni.retention_brani; return { x, y, z, w, k, k0: pausa(c) };
  });
  ok(r.x[0] === 30 && r.x[1] === 21, 'quattro conferme: si ferma a 30 giorni; primo voto Pronto 21');
  ok(r.y[0] > 30 && r.y[0] <= 60, 'pausa massima cambiata a 60: ' + r.y[0]);
  ok(r.z[0] === 30 && r.z[1] === 21, 'retention 80%: prima di una conferma mai oltre 21 giorni');
  ok(r.w[0] < 30 && r.w[1] === 12, 'retention 95%: pause più corte (' + r.w + ')');
  ok(r.k > r.k0, 'retention solo per un brano: ' + r.k + ' invece di ' + r.k0);
  /* la pagina del passaggio dice perché */
  await p.evaluate(() => { pulisci(); V(L[0], 14, 'quasi'); V(L[0], 0, 'quasi'); save(); }); await p.vai('#frag/' + await p.evaluate(() => encodeURIComponent(L[0])));
  let t = await p.txt('main');
  ok(t.includes('Pausa di 17 giorni: torna quando la tenuta scende al 90%.') && t.includes('dopo 14 giorni · tiene') && /17 g ▲/.test(t), 'pagina del passaggio: pausa, da dove parte e perché');
  ok(!/bpm/i.test(t), 'senza bpm la pagina non ne parla'); await p.foto('v500-passaggio.png');
  /* cambiare un voto vecchio ricalcola tutto: niente di salvato */
  ok(await p.evaluate(() => { D.riascolti[0].voto = 7; D.riascolti[0].stato = 'lento'; const x = pausa(L[0]); return x === 12 && !D.memoria && !D.riascolti.some(v => 'm' in v || 'R' in v); }), 'correggere un voto passato ricalcola tutto (Lento e poi Quasi: 12 giorni invece di 17); nei voti non si salva niente');

  /* ---------- 2. voti a memoria, retention misurata ---------- */
  r = await p.evaluate(() => {
    pulisci(); const l = L.slice(0, 12); ses('m0', 14, l.map(id => S(id, 14, 'quasi', 200))); ses('m1', 3, l.map(id => S(id, 3, 'lento', 8)));
    const n = segnaMemoria(D.sessioni), m = D.sessioni[1].memoria, q0 = D.sessioni[0].memoria, x = [pausa(l[0]), linea(l[0])], y = tenutaMisurata().find(z => z.s.id === 'quasi').n;
    D.sessioni[1].memoria = false; const w = [pausa(l[0]), linea(l[0])], y2 = tenutaMisurata().find(z => z.s.id === 'quasi'); save();
    return { n, m, q0, x, w, y, y2: [y2.n, y2.ok, Math.round(y2.attesi * 100) / 100], ancora: segnaMemoria(D.sessioni) };
  });
  ok(r.n === 1 && r.m === 'auto' && r.q0 == null && r.ancora === 0, '12 voti in 8 secondi l\'uno: riconosciuti come a memoria; la tua scelta poi resta');
  uguali(r.x, [8, [[null, 14], ['memoria', 14]]], 'a memoria: lo stato vale, la stabilità non si muove');
  uguali(r.w, [6, [[null, 14], ['cala', 5]]], 'se dici che non erano a memoria, contano');
  uguali([r.y, r.y2], [0, [12, 0, 11.03]], 'retention misurata: a memoria esclusi; altrimenti 0 su 12 tengono, attesi 11 (dopo 11 giorni su 14)');
  await p.vai('#summary/m1'); await p.tocca('main details.sub2 summary'); await p.tocca('[data-act="memoria"][data-v="1"]');
  ok(await p.evaluate(() => D.sessioni[1].memoria === true && pausa(L[0]) === 8), 'dal riepilogo si cambia a mano');
  uguali(await p.evaluate(() => wilson(24, 30).map(x => Math.round(x * 100))), [63, 90], 'intervallo di Wilson (24 su 30: 63-90%)');

  /* ---------- 3. «Regge» fissa il primo circuito; i mai votati restano fuori ---------- */
  r = await p.evaluate(() => {
    pulisci(); const [a, q, c] = L; [a, q, c].forEach(id => { D.stato_frammenti[id] = 'nuovo'; }); esitoNuovo(a, true); esitoNuovo(q, false);
    D.stato_frammenti[c] = 'consolidato'; D.esiti_nuovi.push({ frammento: c, data: dayAdd(todayStr(), -9), ora: 'x', esito: 'regge' });   // «Regge» di prima della 5.0
    PIANO = null; return { a: scadenza(a), t: votoTesto(a), q: scadenza(q), c: scadenza(c), altri: L.slice(3).every(id => !scadenza(id)), piano: [...pianoCarico().voci.keys()].length };
  });
  ok(r.a && r.a.rit === -3 && r.t === 'regge dal 22 dic · primo circuito fra 3 giorni', '«Regge»: primo circuito dopo 3 giorni');
  ok(!r.q && !r.c && r.altri && r.piano === 1, 'Non regge, i «Regge» di prima e i consolidati mai votati restano fuori dal piano');
  await p.clock.setSystemTime(new Date('2026-12-25T09:00:00'));
  r = await p.evaluate(() => { PIANO = null; const x = daRipassare().map(f => f.id); V(L[0], 0, 'lento'); return { x, dopo: scadenza(L[0]).rit, n: daRipassare().length }; });
  ok(r.x.length === 1 && r.dopo === -8 && r.n === 0, 'il 25 è in «Da ripassare»; dal primo voto in poi segue la sua linea');
  await p.clock.setSystemTime(new Date('2026-12-22T09:00:00'));

  /* ---------- 4. massimo sui giorni in cui studia, arretrati ---------- */
  r = await p.evaluate(() => {
    pulisci(); L.forEach(id => { D.stato_frammenti[id] = 'consolidato'; });
    const t = todayStr(), gg = []; for (let k = 1; k <= 28; k++) if ([1, 3, 5].includes(dparse(dayAdd(t, -k)).getDay())) gg.push(k);   // circuiti solo lunedì, mercoledì e venerdì
    gg.forEach((k, i) => ses('g' + i, k, [Object.assign(S(L[70], k, 'quasi'), { voto: null, test: undefined, stato: undefined })]));
    const W = giorniCircuito(t); L.slice(0, 30).forEach(id => V(id, 0, 'lento')); const auto = calcolaPiano(t, { voci: {} }, true).auto, fl = flussoStimato(); D.riascolti = [];
    L.slice(0, 30).forEach((id, i) => V(id, i < 10 ? 44 : 16, 'quasi'));   // 30 arretrati: 10 di 30 giorni, 20 di 2 giorni
    D.impostazioni.carico_max = 8; D.bilancio = { giorno: null, voci: {} }; PIANO = null; const P = pianoCarico(), voci = [...P.voci.values()];
    return { quota: Math.round(W.quota * 100), sett: [...W.sett].sort(), auto, fl, media: W.media, oggi: P.giorni[0].length, giorni: [...new Set(voci.filter(v => v.spostato).map(v => dparse(v.data).getDay()))].sort(), max: Math.max(...P.giorni.map(g => g.length)), tot: P.giorni.reduce((a, g) => a + g.length, 0),
      vecchiOggi: P.giorni[0].filter(v => L.indexOf(v.fid) < 10).length, vecchi: Math.max(...voci.filter(v => L.indexOf(v.fid) < 10).map(v => v.a)), nuovi: Math.max(...voci.filter(v => L.indexOf(v.fid) >= 10).map(v => v.a)), fin: P.finite };
  });
  ok(r.quota === 44 && r.sett.join() === '1,3,5', 'giorni di circuito riconosciuti: lunedì, mercoledì e venerdì, 12 giorni su 27 (' + r.quota + '%)');
  ok(r.media === null && r.auto === Math.ceil(r.fl * 1.25 / (12 / 27)) && r.fl > 30 / 14 && r.fl < 30 / 8, 'massimo automatico diviso per i giorni in cui studi: ' + r.auto + ' (' + fmt(r.fl) + ' al giorno per 30 Lento)');
  ok(r.oggi === 8 && r.max <= 8 && r.tot === 30 && r.giorni.every(g => [1, 3, 5].includes(g)), 'arretrati: 8 oggi, gli altri solo di lunedì, mercoledì e venerdì, nessuno perso ' + JSON.stringify(r.giorni));
  ok(r.vecchiOggi === 8 && r.vecchi < r.nuovi && r.fin.n === 30 && r.fin.altri === 22 && r.fin.max === 30, 'chi è più in ritardo resta a oggi o prende il giorno più vicino; il resto è contato');
  await p.vai('#home'); ok((await p.txt('.tile[data-act="ripasso"]')).replace(/\s+/g, ' ').includes('8 30 scaduti · fino a 30 g'), 'Oggi dice quante pause sono finite davvero: ' + (await p.txt('.tile[data-act="ripasso"]')).replace(/\s+/g, ' '));
  r = await p.evaluate(() => {   // una settimana ferma non deve far salire il massimo
    const t = todayStr(), fermo = da => { D.sessioni = []; for (let k = da + 1; k <= da + 42; k++) if ([1, 3, 5].includes(dparse(dayAdd(t, -k)).getDay())) ses('v' + k, k, [Object.assign(S(L[70], k, 'quasi'), { voto: null, test: undefined, stato: undefined })]); return giorniCircuito(t); };
    const x = [0, 9, 16].map(fermo).map(w => [w.n, w.su, [...w.sett].sort().join('')]); D.sessioni = []; return x;
  });
  ok(r.every(x => x[0] === 12 && x[1] === 28 && x[2] === '135'), 'una pausa lunga non cambia i giorni di studio né il massimo ' + JSON.stringify(r));

  /* ---------- 5. un tocco per slot ---------- */
  p = await nuova();
  const avvia = async (cc, prima) => { await p.evaluate(([cc, prima]) => { if (prima) pulisci(); L.forEach(id => { D.stato_frammenti[id] = 'consolidato'; }); D.bozza.cfg = Object.assign(D.bozza.cfg, { tipo: 'circuito', modo: 'scritti' }); D.bozza.circuiti = cc.map(c => ({ andate: c[0], slot: c[1].map(i => L[i]) })); D.bozza.selezionati = cc.flatMap(c => c[1].map(i => L[i])); save(); startSession('scritti'); }, [cc, prima !== false]); await p.w(); };
  const log = () => p.evaluate(() => (D.sessione_aperta || D.sessioni[D.sessioni.length - 1]).log.map(l => [l.circuito, l.andata, l.etichetta, l.rep_completate, l.stato || null, !!l.drop_out]));
  const voto = async s => { await p.tocca('[data-act="fatto"]'); await p.tocca(`.sheet.on [data-sk="${s}"]`); };
  await avvia([[2, [0, 1]]]); await p.evaluate(() => { V(L[0], 10, 'quasi'); save(); });
  ok((await p.txt('.repnum')).startsWith('Rep 1') && (await p.txt('.fatto')).includes('poi: il voto'), 'primo slot: prima il test');
  await p.tocca('[data-act="fatto"]'); ok(await p.locator('.sheet.on [data-sk]').count() === 5 && !(await p.locator('#r1ok').count()), 'foglio del voto senza «Avanti»');
  await p.tocca('.sheet.on [data-sk="quasi"]');
  ok(!(await p.locator('.sheet.on').count()) && (await p.txt('.fatto')).startsWith('Fatto, 4 su 4') && (await p.txt('#toast')).includes('Quasi · torna fra 16 giorni · prima: Quasi, 10 giorni fa'), 'un tocco sullo stato: voto dato, foglio chiuso, dice quando torna e com\'era prima');
  await p.foto('v500-tocco.png');
  await p.tocca('[data-act="votocambia"]'); await p.tocca('.sheet.on [data-sk="lento"]');
  ok(await p.evaluate(() => D.sessione_aperta.cur.stato === 'lento' && D.sessione_aperta.cur.voto === 7), 'il voto si cambia subito');
  await p.click('[data-act="fatto"]'); await p.click('[data-act="fatto"]'); await p.w();   // doppio tocco
  uguali(await log(), [[1, 1, 'A1', 4, 'lento', false]], '«Fatto» chiude lo slot con 4 Rep su 4; un doppio tocco non salta il successivo');
  await voto('pronto'); await p.tocca('#altro > summary'); await p.tocca('[data-act="repfatte"][data-n="2"]');
  ok((await p.txt('.fatto')).startsWith('Fatto, 2 su 4'), 'in «Altro»: Rep fatte'); await p.fill('#note', 'prova nota'); await p.tocca('[data-act="fatto"]');
  ok((await p.txt('.repnum')).includes('Rep da 1 a 4') && !(await p.locator('#altro[open]').count()) && !(await p.locator('.sheet.on').count()), 'andata 2: niente voto, un tocco solo; «Altro» si richiude');
  await p.tocca('#altro > summary'); await p.click('#altro details >> text=Varianti di Rep 2 e Rep 3'); await p.tocca('[data-act="vincolo"][data-rep="3"]'); await p.locator('.sheet.on .sigpick[data-pick="MET"]').last().click(); await p.w();
  await p.tocca('[data-act="fatto"]'); ok(await p.locator('#bpm').count() === 1, 'con MET chiede i bpm'); await p.fill('#bpm', '92'); await p.tocca('#bpok');
  await p.tocca('[data-act="fatto"]');
  ok((await p.hash()).startsWith('#summary/'), 'ultimo slot: la sessione si chiude');
  uguali(await log(), [[1, 1, 'A1', 4, 'lento', false], [1, 1, 'B1', 2, 'pronto', false], [1, 2, 'A1', 4, null, false], [1, 2, 'B1', 4, null, false]], 'registro uguale a quello della guida Rep per Rep');
  r = await p.evaluate(() => { const l = D.sessioni[0].log; return [l[1].note, l[2].vincolo_rep3, l[2].bpm_rep3, l[0].cieco, l[1].cieco, l.every(x => x.app || !x.test)]; });
  uguali(r, ['prova nota', 'MET', 92, null, true, true], 'nota, variante e bpm registrati; il voto cambiato dopo aver visto il precedente non è alla cieca');
  /* guida Rep per Rep e ritorno, a sessione aperta; chiusura a metà slot */
  await avvia([[2, [2, 3]]]); await voto('quasi'); await p.tocca('#altro > summary'); await p.tocca('[data-act="repperrep"]');
  ok((await p.txt('.repnum')).startsWith('Rep 2') && await p.evaluate(() => D.impostazioni.rep_per_rep === true), '«Guidami Rep per Rep»: riprende dalla Rep 2'); await p.tocca('[data-act="fatto"]');
  ok((await p.txt('.repnum')).startsWith('Rep 3'), 'guida: una Rep alla volta'); await p.tocca('[data-act="repperrep"]'); ok((await p.txt('.fatto')).startsWith('Fatto, 4 su 4') && !(await p.evaluate(() => D.impostazioni.rep_per_rep)), 'e si torna a un tocco');
  await p.evaluate(() => closeSession()); await p.w();
  uguali(await log(), [[1, 1, 'A1', 2, 'quasi', false]], 'sessione chiusa a metà slot: conta le Rep fatte finora e il voto');
  /* slot saltato senza niente: il test si chiede all'andata dopo */
  await avvia([[2, [4]]]); await p.tocca('[data-act="skipslot"]'); await p.tocca('#ask-ok');
  ok((await p.txt('.l1')).includes('Andata 2/2') && (await p.txt('.fatto')).includes('poi: il voto'), 'slot saltato: il test torna all\'andata dopo');
  await p.tocca('[data-act="fatto"]'); await p.tocca('#r1no'); ok(await p.locator('[data-act="statotardi"]').count() === 1, 'senza voto: resta «Dai lo stato»');
  await p.evaluate(() => { D.sessione_aperta = null; save(); });

  /* ---------- 6. drop-out ---------- */
  await avvia([[2, [0, 1, 2]], [2, [3, 4]]]);
  await voto('quasi'); await p.tocca('[data-act="fatto"]');
  await voto('lento'); await p.tocca('[data-act="dropnow"]'); ok(await p.locator('.sheet.on [data-rp]').count() === 4, 'drop-out dopo il voto: chiede le Rep fatte (1-4)'); await p.tocca('[data-rp="3"]');
  uguali(await log(), [[1, 1, 'A1', 4, 'quasi', false], [1, 1, 'B1', 3, 'lento', true]], 'drop-out registrato con le Rep fatte e il voto');
  ok((await p.txt('.l1')).includes('Slot C1') && (await p.txt('[data-act="repback"]')).includes('Annulla drop-out'), 'si passa al successivo; il tasto dice «Annulla drop-out»');
  await p.tocca('[data-act="repback"]');
  ok((await p.txt('.l1')).includes('Slot B1') && await p.evaluate(() => Object.keys(D.sessione_aperta.dropout).length === 0 && D.sessione_aperta.cur.stato === 'lento' && D.sessione_aperta.log.length === 1), 'torna sul passaggio uscito, di nuovo nel circuito, col suo voto (prima lo scavalcava)');
  await p.tocca('[data-act="fatto"]'); await voto('quasi'); await p.tocca('[data-act="fatto"]');
  ok((await p.txt('.l1')).includes('Andata 2/2 · Slot A1'), 'andata 2'); await p.tocca('[data-act="fatto"]');
  await p.tocca('[data-act="dropnow"]'); ok(await p.locator('.sheet.on [data-rp]').count() === 5, 'in contesto si può uscire anche senza Rep (0-4)'); await p.tocca('[data-rp="0"]');
  uguali((await log()).slice(-1), [[1, 2, 'B1', 0, null, true]], 'uscito con 0 Rep: resta registrato, così si può annullare');
  /* rimetterlo: riusa il suo slot, in fondo */
  r = await p.evaluate(() => { const S = D.sessione_aperta, prima = S.circuiti[0].slot.map(x => x.etichetta); const sl = aggiungiSlot(S, 0, L[1]); save(); render(); return { prima, dopo: S.circuiti[0].slot.map(x => x.etichetta), sl: sl.etichetta, s: S.pos.s, drop: Object.keys(S.dropout).length }; });
  uguali([r.prima, r.dopo, r.sl, r.s, r.drop], [['A1', 'B1', 'C1'], ['A1', 'C1', 'B1'], 'B1', 1, 0], 'aggiungere un passaggio in drop-out lo rimette una volta sola, in fondo');
  await p.w(); await p.tocca('[data-act="fatto"]'); ok((await p.txt('.l1')).includes('Slot B1'), 'e il suo turno arriva alla fine di questa andata');
  await p.tocca('[data-act="fatto"]'); ok((await p.txt('.l1')).startsWith('Circuito 2'), 'poi il circuito 2');
  /* aggiungere un passaggio già previsto più avanti */
  await avvia([[2, [0]], [2, [1, 2]]]); await p.evaluate(() => { circAddBrano = 'op111'; circAddSheet(); }); await p.w();
  await p.tocca(`[data-add="${await p.evaluate(() => L[1])}"]`); ok((await p.txt('.sheet.on h2')).includes('È già nel circuito 2'), 'passaggio già previsto più avanti: lo dice'); await p.tocca('#ask-ok');
  uguali(await p.evaluate(() => D.sessione_aperta.circuiti.map(c => c.slot.map(x => L.indexOf(x.frammento)))), [[0, 1], [2]], '«Spostalo qui»: una volta sola');
  await p.evaluate(() => { closeOverlays(); D.sessione_aperta = null; save(); }); await p.w();

  /* ---------- 7. circuiti rimasti ---------- */
  await avvia([[3, [0, 1]], [3, [2, 3]], [4, [4]]]); await voto('quasi'); await p.tocca('[data-act="fatto"]');
  await p.evaluate(() => closeSession()); await p.w(); await p.vai('#home');
  t = (await p.txt('.rimasti')).replace(/\s+/g, ' ');
  ok(t.includes('Riprendi: 3 circuiti rimasti 4 passaggi, preparati oggi'), 'Oggi propone quello che non hai suonato: ' + t); await p.foto('v500-oggi.png');
  await p.tocca('[data-act="rimastino"]'); ok(!(await p.locator('.rimasti').count()), 'la ✕ li toglie'); await p.tocca('#toast button'); ok(await p.locator('.rimasti').count() === 1, '«Annulla» li rimette');
  await p.evaluate(() => { V(L[2], 0, 'pronto'); save(); render(); }); ok((await p.txt('.rimasti')).includes('3 passaggi'), 'chi riceve un voto nel frattempo esce dall\'elenco');
  await p.tocca('[data-act="riprendi"]'); await p.w();
  uguali(await p.evaluate(() => [location.hash, D.bozza.circuiti.map(c => [c.andate, c.slot.map(id => L.indexOf(id))])]), ['#compose', [[3, [1]], [3, [3]], [4, [4]]]], '«Riprendi» prepara gli stessi circuiti con le stesse andate');
  await p.tocca('[data-act="start"]'); ok(await p.evaluate(() => rimastiOra() === null && !!D.sessione_aperta.rimasti_prima), 'alla partenza escono dai rimasti');
  await p.evaluate(() => { scarta(); }); await p.w(); await p.tocca('#ask-ok'); await p.w();
  ok(await p.evaluate(() => rimastiOra() && rimastiOra().n) === 3, 'se scarti la sessione tornano');

  /* ---------- 8. cestino ---------- */
  await avvia([[2, [0, 1]]]); await voto('quasi'); await p.w(65000); await p.tocca('[data-act="fatto"]'); await voto('lento');
  await p.tocca('[data-act="runmenu"]');
  r = await p.evaluate(() => [...document.querySelectorAll('.sheet.on button')].map(x => x.dataset.act)); ok(r.indexOf('discard') === r.length - 1 && r.indexOf('closesheet') < r.indexOf('discard'), 'menu: «Scarta» è l\'ultimo, staccato da «Termina e salva»');
  await p.tocca('[data-act="discard"]'); t = await p.txt('.sheet.on .asktext'); ok(/^1 slot, 2 voti, 1 min/.test(t) && t.includes('30 giorni nel cestino'), 'la conferma dice che cosa si perde: ' + t); await p.tocca('#ask-ok'); await p.w();
  ok(await p.evaluate(() => !D.sessione_aperta && D.cestino.length === 1 && !D.sessioni.length && !mappaVoti().size) && await p.hash() === '#home', 'scartata: via dallo storico e i voti non contano');
  await p.tocca('#toast button'); await p.w();
  ok(await p.hash() === '#run' && await p.evaluate(() => D.sessione_aperta.timer.since === null && D.sessione_aperta.log.length === 1 && D.sessione_aperta.cur.stato === 'lento' && !D.cestino.length), '«Annulla»: la sessione è di nuovo aperta, in pausa, dov\'era');
  await p.evaluate(() => { scarta(); }); await p.w(); await p.tocca('#ask-ok'); await p.vai('#history');
  ok((await p.txt('[data-act="cestino"]')) === 'Cestino · 1 sessione', 'in fondo a Storico c\'è il cestino'); await p.tocca('[data-act="cestino"]'); await p.foto('v500-cestino.png');
  await p.tocca('[data-act="recupera"]'); await p.w();
  uguali([(await p.hash()).startsWith('#summary/'), await log(), await p.evaluate(() => [D.cestino.length, mappaVoti().size, D.sessioni[0].tipo])], [true, [[1, 1, 'A1', 4, 'quasi', false], [1, 1, 'B1', 1, 'lento', false]], [0, 2, 'circuito']], 'recuperata: torna nello Storico con slot e voti');
  /* sessione eliminata: con gli spostamenti di una lezione */
  r = await p.evaluate(async () => {
    pulisci(); V(L[0], 3, 'non_regge'); const s = { id: 'lz', tipo: 'lezione', data: todayStr(), inizio: todayStr() + 'T09:00:00.000Z', brani: ['op111'], circuiti: [], log: [{ brano: 'lezione-pratica', secondi: 3600 }] }; D.sessioni.push(s);
    applicaLezione('lz', todayStr(), passaggiLezione('op111', todayStr())); const a = [D.rinvii.length, infoVoto(L[0]).rit]; nelCestino('eliminata', s); const c = [D.rinvii.length, infoVoto(L[0]).rit]; dalCestino('lz'); return { a, c, d: [D.rinvii.length, infoVoto(L[0]).rit, D.sessioni.length] };
  });
  uguali(r, { a: [1, -1], c: [0, 2], d: [1, -1, 1] }, 'una lezione eliminata e recuperata riporta i suoi spostamenti'); await p.w();
  ok(await p.evaluate(() => { D.cestino = [{ il: 'x', data: dayAdd(todayStr(), -31), tipo: 'scartata', ses: { id: 'v', log: [] } }, { il: 'x', data: dayAdd(todayStr(), -29), tipo: 'eliminata', ses: { id: 'n', log: [] } }]; pulisciCestino(); return D.cestino.map(x => x.ses.id).join(); }) === 'n', 'dopo 30 giorni si svuota da solo');
  await p.evaluate(() => { D.cestino = []; save(); });

  /* ---------- 9. mappa dei brani, zone ferme, passaggi fermi ---------- */
  r = await p.evaluate(() => {
    pulisci(); const o = inOrdine('op111').map(f => f.id); window.O = o; const giu = ['lento', 'inciampa', 'lento'];
    o.slice(10, 13).forEach((id, i) => { V(id, 9, 'lento'); V(id, 5, giu[i]); V(id, 1, 'lento'); });   // tre attaccati sotto Quasi, tre voti di fila
    o.slice(14, 16).forEach(id => V(id, 2, 'lento'));                                                  // due: non bastano
    V(o[17], 2, 'lento'); V(o[19], 2, 'lento'); V(o[20], 2, 'lento');                                  // un mai votato in mezzo interrompe
    o.slice(22, 26).forEach(id => V(id, 2, 'quasi')); save();
    const z = zoneFerme(tuttiDi('op111').filter(f => !eNuovo(f.id)), mappaVoti()); return { z: z.map(x => x.map(f => o.indexOf(f.id))), f: passaggiFermi(mappaVoti(), studioPerFrammento()).map(f => o.indexOf(f.id)).sort((a, b) => a - b), n: tuttiDi('op111').filter(f => !eNuovo(f.id)).length };
  });
  uguali([r.z, r.f], [[[10, 11, 12]], [10, 11, 12]], 'zona ferma: tre attaccati sotto Quasi, senza buchi; fermi: tre voti di fila sotto Quasi');
  await p.vai('#tutti'); const carta = p.locator('.brm').first();
  ok(await carta.locator('.mappa button').count() === r.n && await carta.locator('.mappa button.zona').count() === 3 && (await carta.innerText()).includes('zona ferma: 3 passaggi attaccati sotto Quasi'), 'mappa: una casella per ogni consolidato, la zona è segnata');
  ok((await carta.innerText()).includes('4 su 12 almeno Quasi') && await carta.locator('.mappa button.mai').count() === r.n - 12, 'quanti almeno Quasi, quanti mai votati'); await p.foto('v500-brani.png');
  const mef = await p.evaluate(() => { const i = C.braniVis.filter(x => !x.solo_tempo && C.frammenti.some(f => f.brano === x.id)).findIndex(x => x.id === 'mephisto'); return document.querySelectorAll('.brm')[i].innerText; });
  ok(!/buc|manc|scopert/i.test(mef), 'le battute fuori dai passaggi non vengono segnalate');
  await carta.locator('.mappa button.zona').first().click(); await p.w(); ok((await p.hash()).startsWith('#frag/'), 'una casella apre il passaggio');

  /* ---------- 10. unioni suggerite, annullate, divise ---------- */
  r = await p.evaluate(() => {
    pulisci(); const o = O; window.X = null;
    inOrdine('op111').forEach((f, i, l) => { if (!X && i && l[i + 1] && eIntervallo(f) && eIntervallo(l[i + 1]) && primaBattuta(l[i + 1]) === ultimaBattuta(f) + 1 && seguente(f.id) === l[i + 1] && ultimaBattuta(l[i + 1]) - primaBattuta(f) < 12) window.X = [f.id, l[i + 1].id]; });
    const [a, q] = X; V(a, 20, 'quasi'); V(a, 5, 'quasi'); V(q, 19, 'quasi'); const uno = coppieDaUnire(mappaVoti()).length; V(q, 8, 'pronto'); save();
    return { uno, due: coppieDaUnire(mappaVoti()).map(x => [x.f.id, x.n.id]), X, bb: [fr(a).battute, fr(q).battute], rit: [scadenza(a).rit, scadenza(q).rit], n: C.frammenti.length };
  });
  const [ua, uq] = r.X, prima = r;
  uguali([r.uno, r.due], [0, [[ua, uq]]], 'si propone di unire solo quando tutti e due sono almeno Quasi da due voti');
  await p.vai('#frammenti'); await p.tocca('[data-pass="unire"] summary'); await p.foto('v500-passaggi.png'); await p.tocca('[data-act="unisci"]');
  r = await p.evaluate(X => ({ bb: fr(X[0]).battute, n: C.frammenti.length, nasc: C.fnasc.has(X[1]), rit: scadenza(X[0]).rit, u: D.storia_frammenti.slice(-1)[0] }), prima.X);
  ok(r.n === prima.n - 1 && r.nasc && r.rit === Math.max(...prima.rit) && r.u.tipo === 'unione' && r.u.parti.length === 2 && r.bb.endsWith(prima.bb[1].split('-').pop()), 'uniti con un tocco: bb. ' + r.bb + ', torna quando toccava al primo dei due (' + r.rit + ')');
  await p.tocca('#toast button');
  uguali(await p.evaluate(X => [[fr(X[0]).battute, fr(X[1]).battute], [scadenza(X[0]).rit, scadenza(X[1]).rit], C.frammenti.length, D.storia_frammenti.length, C.fnasc.has(X[1])], prima.X), [prima.bb, prima.rit, prima.n, 0, false], '«Annulla» rimette tutto com\'era');
  await p.tocca('[data-act="unionino"]'); ok(await p.evaluate(() => coppieDaUnire(mappaVoti()).length) === 0, '«No»: non la propone più'); await p.tocca('#toast button'); ok(await p.evaluate(() => coppieDaUnire(mappaVoti()).length) === 1, 'anche il «No» si annulla');
  /* unito da 12 giorni: primo voto Quasi (linea nuova), poi Sufficiente */
  await p.evaluate(X => { D.riascolti.forEach(x => { x.data = dayAdd(x.data, -15); x.t = x.data + 'T06:00:00.000Z'; }); PIANO = null; unisciFrammento(X[0], true); const u = unioneDi(X[0]); u.data = dayAdd(todayStr(), -12); u.ora = u.data + 'T12:00:00.000Z'; u.torna = dayAdd(todayStr(), -10); V(X[0], 9, 'quasi'); save(); render(); }, prima.X); await p.w();
  uguali(await p.evaluate(X => [linea(X[0]).slice(-1)[0], pausa(X[0])], prima.X), [['unione', 14], 14], 'il primo voto da unito comincia una linea nuova: pausa di partenza');
  await p.evaluate(X => { V(X[0], 0, 'inciampa'); save(); render(); }, prima.X); await p.vai('#frammenti');
  ok(await p.evaluate(() => unioniScese(mappaVoti()).length) === 1 && (await p.locator('[data-act="dividi"]').count()) === 1, 'sceso sotto Quasi: propone di dividerlo');
  await p.tocca('[data-act="lasciaunito"]'); ok(!(await p.locator('[data-act="dividi"]').count()), '«Lascia unito»: tace fino al prossimo voto');
  await p.vai('#frag/' + encodeURIComponent(ua)); await p.tocca('[data-act="dividi"]');
  r = await p.evaluate(X => { const M = mappaVoti(), f = id => M.get(id).storia.map(e => [e.s, e.esito, !!e.uniti]); return { bb: [fr(X[0]).battute, fr(X[1]).battute], a: f(X[0]), q: f(X[1]), rit: [scadenza(X[0]).rit, scadenza(X[1]).rit], fermi: X.every(id => { const l = M.get(id).storia, k = l.findIndex(e => e.uniti); return l.slice(k).every(e => e.m === l[k - 1].m); }), no: coppieDaUnire(M).length }; }, prima.X);
  uguali([r.bb, r.a.slice(2), r.q.slice(2)], [prima.bb, [['quasi', 'uniti', true], ['inciampa', 'uniti', true]], [['quasi', 'uniti', true], ['inciampa', 'uniti', true]]], 'dalla pagina si divide sempre: tornano i due, e i voti dati da uniti valgono per tutti e due');
  ok(r.fermi && r.rit[0] === -3 && r.rit[1] === -3 && r.no === 0, 'i voti da uniti danno lo stato ma non muovono le loro linee; la coppia non viene riproposta');
  await p.evaluate(X => { D.sessione_aperta = null; D.bozza.circuiti = [{ andate: 2, slot: [X[1]] }]; startSession('scritti'); unisciFrammento(X[0], true); }, prima.X); await p.w();
  ok(await p.evaluate(X => fr(X[1]) && !C.fnasc.has(X[1]), prima.X) && (await p.txt('#toast')).includes('sessione in corso'), 'non si unisce un passaggio che è nella sessione in corso');
  await p.evaluate(() => { D.sessione_aperta = null; save(); });

  /* ---------- 11. disposizione ---------- */
  await p.evaluate(() => { pulisci(); L.slice(0, 40).forEach((id, i) => { D.stato_frammenti[id] = 'consolidato'; }); for (let i = 0; i < 6; i++) ses('d' + i, i + 1, L.slice(i * 6, i * 6 + 6).map(id => S(id, i + 1, 'quasi'))); analisiTab = 'carico'; save(); }); await p.vai('#home');
  uguali(await p.locator('.tabs button').allInnerTexts(), ['Oggi', 'Storico', 'Gira pagine', 'Analisi', 'Impostazioni'], 'barra in basso: Analisi al posto di Sigle e regole');
  await p.tocca('.tabs button >> nth=3'); ok(await p.hash() === '#carico', 'Analisi si apre sul Carico');
  uguali(await p.locator('.seg.wide button').allInnerTexts(), ['Carico', 'Brani', 'Passaggi'], 'Analisi: Carico, Brani, Passaggi'); await p.foto('v500-carico.png');
  await p.tocca('.seg.wide button >> nth=2'); await p.tocca('.tabs button >> nth=1');
  ok(await p.hash() === '#history' && !(await p.locator('.seg.wide').count()) && await p.locator('.dayrow').count() === 6, 'Storico: solo le sessioni'); await p.tocca('.tabs button >> nth=3'); ok(await p.hash() === '#frammenti', 'Analisi riapre l\'ultima scheda');
  const y = await p.evaluate(() => { document.querySelectorAll('.dayrow')[8].scrollIntoView({ block: 'center' }); return window.scrollY; }); await p.locator('.dayrow').nth(8).click(); await p.w(); ok((await p.hash()).startsWith('#frag/') && await p.evaluate(() => window.scrollY) === 0, 'un passaggio si apre dall\'alto');
  await p.tocca('[data-act="back"]'); ok(await p.hash() === '#frammenti' && Math.abs(await p.evaluate(() => window.scrollY) - y) < 3 && y > 200, 'tornando indietro l\'elenco è dov\'era');
  await p.locator('.dayrow').nth(8).click(); await p.w(); await p.goBack(); await p.w(); ok(Math.abs(await p.evaluate(() => window.scrollY) - y) < 3, 'anche col tasto Indietro del telefono');
  await p.tocca('.tabs button >> nth=4');
  r = await p.evaluate(() => [...document.querySelectorAll('main > *')].map(x => x.id || x.dataset.h || x.dataset.act || '').filter(Boolean)); ok(r[0] === 'imp-backup' && r.includes('imp-aspetto') && r.includes('#rules'), 'Impostazioni: il backup è il primo, l\'aspetto è una sezione da aprire: ' + r.join(' '));
  ok(await p.locator('main details[open]').count() === 0 && !(await p.locator('[data-act="tema"]').first().isVisible()), 'le sezioni partono chiuse'); await p.foto('v500-impostazioni.png');
  await p.tocca('#imp-sessione summary'); await p.tocca('[data-act="slotmodo"][data-v="rep"]'); ok(await p.evaluate(() => D.impostazioni.rep_per_rep === true) && await p.locator('#imp-sessione[open]').count() === 1, 'Sessione: un tocco o Rep per Rep'); await p.tocca('[data-act="slotmodo"][data-v="uno"]'); ok(!(await p.evaluate(() => D.impostazioni.rep_per_rep)), 'e si torna al tocco unico');
  await p.tocca('.accrow[data-h="#rules"]'); ok(await p.hash() === '#rules' && await p.locator('.tabs').count() === 0, 'Sigle e regole si apre da qui'); await p.foto('v500-regole.png');
  t = await p.evaluate(() => document.querySelector('main').textContent); ok(!/0,25|soglia 7|da 0 a 10|Mai due famiglie/.test(await p.evaluate(() => [...document.querySelectorAll('#metodo, #slot')].map(x => x.textContent).join(' '))) && t.includes('La pausa di ogni passaggio') && t.includes('Un tocco per slot'), 'regole aggiornate, senza i testi superati');
  await p.tocca('[data-act="back"]'); ok(await p.hash() === '#settings', 'e si torna a Impostazioni');

  /* ---------- 12. dati della 4.9.4: migrazione e backup ---------- */
  const vecchi = await p.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.impostazioni.visto_versione = '4.9.4'; d.bilancio = { giorno: todayStr(), voci: { [L[0]]: { d: dayAdd(todayStr(), -1), dn: dayAdd(todayStr(), 13), fino: dayAdd(todayStr(), 16) } }, limiti: {} }; ['cestino', 'rimasti', 'unioni_no'].forEach(k => delete d[k]); d.sessioni[0].log.forEach(l => { l.secondi = 5; }); d.sessioni[0].log.push(...d.sessioni[1].log.map(l => Object.assign({}, l, { secondi: 5, test: { g: d.sessioni[0].data } }))); return d; });
  p = await nuova(); const q = await (async () => { const c = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true }); const x = await c.newPage(); x.on('pageerror', e => errs.push(String(e))); await x.clock.install({ time: new Date('2026-12-22T09:00:00') }); await x.addInitScript(r => { if (!localStorage.getItem('circuiti_studio_v2')) localStorage.setItem('circuiti_studio_v2', r); }, JSON.stringify(vecchi)); await x.goto(U); await x.clock.runFor(900); await x.waitForTimeout(100); return x; })();
  ok((await q.locator('.sheet.on h2').innerText()).includes('versione 5') && (await q.locator('.sheet.on .news').innerText()).length < 1500, 'chi arriva dalla 4.9.4 vede poche righe di novità'); if (shots) await q.screenshot({ path: path.join(shots, 'v500-novita.png') });
  r = await q.evaluate(() => { const L0 = [...inOrdine('op111')][0].id, B = D.bilancio, x = B.voci[L0]; return { ses: D.sessioni.length, n: D.sessioni.reduce((a, s) => a + s.log.length, 0), m: D.sessioni.map(s => s.memoria || null), arr: [Array.isArray(D.cestino), D.rimasti, Array.isArray(D.unioni_no)], promessa: !x || x.fino !== dayAdd(todayStr(), 16), v: D.impostazioni.visto_versione }; });
  uguali(r, { ses: 6, n: 42, m: ['auto', null, null, null, null, null], arr: [true, null, true], promessa: true, v: '5.2.1' }, 'dati della 4.9.4 intatti; date promesse ricalcolate; la sessione da 5 secondi a voto è riconosciuta');
  r = await q.evaluate(() => { D.cestino = [{ il: 'x', data: todayStr(), tipo: 'eliminata', ses: { id: 'zz', log: [] } }]; D.unioni_no = [{ a: 'x', b: 'y', il: todayStr() }]; D.rimasti = { sid: 's', data: todayStr(), ora: 'x', circuiti: [{ andate: 3, slot: ['op111-6-10'] }] }; const x = JSON.parse(JSON.stringify(datiBackup())), y = normalize(JSON.parse(JSON.stringify(x))); return { e: Object.keys(x.esportato), l: x.esportato.memoria && Object.keys(x.esportato.memoria), y: [y.cestino.length, y.unioni_no.length, y.rimasti.circuiti.length, 'esportato' in y] }; });
  ok(r.e.includes('memoria') && r.y.join() === '1,1,1,false', 'nel backup ci sono cestino, rimasti, unioni e le pause di oggi (' + (r.l || []).join(', ') + ')');
  ok(await q.evaluate(() => { const x = normalize({ cestino: [null, { ses: null }, { ses: { id: 'a', log: [] } }], rimasti: 'x', unioni_no: [null, { a: 1 }] }); return x.cestino.length === 1 && x.rimasti === null && x.unioni_no.length === 0; }), 'voci rovinate scartate senza bloccare l\'avvio');

  ok(errs.length === 0, 'nessun errore: ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FALLITI' : 'TUTTO OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
