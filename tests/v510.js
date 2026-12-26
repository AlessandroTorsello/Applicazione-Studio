/* 5.1.0: memoria di ogni passaggio, come in FSRS (46-memoria.js, SPEC § 26): percorsi a confronto con un'implementazione indipendente
   (riferimento_memoria.py), taratura sui ritest, pagina del passaggio, carico previsto, backup.
   Uso: node tests/v510.js [cartella schermate] */
const { chromium } = require('playwright');
const path = require('path'), { execFileSync } = require('child_process');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
const shots = process.argv[2] || null;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const uguali = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a) + ' invece di ' + JSON.stringify(b)));
let seme = 5; const caso = () => (seme = seme * 48271 % 2147483647) / 2147483647, uno = l => l[Math.floor(caso() * l.length)];
(async () => {
  const b = await chromium.launch(), errs = [];
  const nuova = async (raw, ora) => {   // pagina nuova al 22 dicembre 2026 (martedì), ore 9; raw = dati già salvati
    const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 })).newPage();
    p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.clock.install({ time: new Date(ora || '2026-12-22T09:00:00') });
    if (raw) await p.addInitScript(r => { if (!localStorage.getItem('circuiti_studio_v2')) localStorage.setItem('circuiti_studio_v2', r); }, typeof raw === 'string' ? raw : JSON.stringify(raw));
    await p.goto(U); await p.waitForTimeout(150);
    p.w = async (ms = 900) => { await p.clock.runFor(ms); await p.waitForTimeout(70); };
    p.txt = async sel => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ');
    p.vai = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.w(300); };
    p.tocca = async sel => { await p.click(sel); await p.w(); };
    p.foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n), fullPage: true }); };
    /* L = passaggi di op. 111 I, M = di Mephisto; V(id, giorni fa, stato) = un voto a mano; pausa(id) = pausa di oggi */
    await p.evaluate(() => {
      D.impostazioni.visto_versione = APP_VERSION;
      window.L = inOrdine('op111').map(f => f.id); window.M = inOrdine('mephisto').map(f => f.id);
      window.V = (id, k, s) => { const d = dayAdd(todayStr(), -k); D.riascolti.push({ frammento: id, data: d, voto: STATO.get(s).valore, stato: s, scala: 10, fonte: 'mano', t: d + 'T06:00:00.000Z' }); PIANO = null; };
      window.ses = (id, k, ids, s, extra) => { const d = dayAdd(todayStr(), -k); D.sessioni.push(Object.assign({ id, tipo: 'circuito', modo: 'scritti', data: d, inizio: d + 'T10:00:00.000Z', fine: d + 'T11:00:00.000Z', circuiti: [], log: ids.map(f => ({ circuito: 1, andata: 1, etichetta: 'A1', frammento: f, brano: fr(f).brano, secondi: 200, rep_completate: 4, test: { g: d }, voto: STATO.get(s).valore, stato: s, cieco: true, app: APP_VERSION })) }, extra || {})); PIANO = null; };
      window.pausa = id => pausaDi(mappaVoti().get(id).ultimo, id);
      window.pulisci = () => { D.riascolti = []; D.sessioni = []; D.rinvii = []; D.cicli = {}; D.storia_frammenti = []; D.esiti_nuovi = []; D.sessione_aperta = null; D.memoria = null; ['retention', 'retention_brani', 'pausa_max', 'carico_max'].forEach(k => delete D.impostazioni[k]); D.impostazioni.capacita = {}; D.bilancio = { giorno: null, voci: {} }; PIANO = null; };
      [...L, ...M].forEach(id => { D.stato_frammenti[id] = 'consolidato'; }); save();
    });
    return p;
  };
  const NOME = { P: 'pronto', Q: 'quasi', L: 'lento', S: 'inciampa', N: 'non_regge' };

  /* ---------- 1. il modello ---------- */
  let p = await nuova();
  ok(await p.evaluate(() => APP_VERSION) === '5.5.0', 'versione 5.5.0');
  let r = await p.evaluate(() => {
    pulisci(); const [a, q, c, d, e, f, g] = L;
    V(a, 0, 'quasi');                                          // good
    V(q, 1, 'non_regge'); V(q, 0, 'quasi');                    // again, poi good
    V(c, 8, 'lento'); V(c, 0, 'quasi');                        // hard, poi good
    V(d, 14, 'quasi'); V(d, 0, 'quasi');                       // good, good
    V(e, 18, 'quasi'); V(e, 4, 'lento'); V(e, 0, 'quasi');     // tenuto, caduto, ripreso
    V(f, 3, 'quasi'); V(f, 0, 'quasi'); V(g, 28, 'quasi'); V(g, 0, 'quasi');   // conferma dopo 3 giorni, dopo 28
    return [a, q, c, d, e, f, g].map(pausa);
  });
  uguali(r, [14, 7, 11, 17, 6, 15, 21], 'sette «Quasi» di oggi, sette pause: primo voto 14, dopo Non regge 7, dopo Lento 11, dopo un Quasi 17, dopo Quasi e Lento 6; una conferma dopo 3 giorni conta poco (15), dopo 28 molto (21)');
  /* percorsi a caso: l'app e il riferimento devono dare le stesse pause, stabilità e tenute */
  const casi = Array.from({ length: 160 }, () => {
    let g = 0; const voti = Array.from({ length: 1 + Math.floor(caso() * 8) }, (_, k) => { g += k ? 1 + Math.floor(caso() * caso() * 45) : 0; return [g, uno(['P', 'Q', 'Q', 'Q', 'L', 'L', 'S', 'N'])]; });
    return { voti, s0: uno([14, 9, 5.5, 22]), r: uno([0.9, 0.85, 0.75, 0.95]), massimo: uno([30, 30, 60]), cala: uno([0.7, 0.5, 1]), tiene: uno([1, 0.6, 1.4]), pronto: uno([1.5, 1.2]) };
  });
  const rif = JSON.parse(execFileSync('python3', [path.join(__dirname, 'riferimento_memoria.py'), '--json'], { input: JSON.stringify(casi) }));
  r = await p.evaluate(([casi, NOME]) => casi.map(c => {
    pulisci(); D.memoria = { v: 1, d: todayStr(), n: 99, s: c.s0, cala: c.cala, tiene: c.tiene, pronto: c.pronto, brani: {}, prima: [] };
    D.impostazioni.retention = c.r; D.impostazioni.pausa_max = c.massimo; const u = c.voti[c.voti.length - 1][0]; c.voti.forEach(([g, s]) => V(L[0], u - g, NOME[s]));
    return mappaVoti().get(L[0]).storia.map(e => [pausaDi(e, L[0]), stabilita(e.m, statoVoto(e)), e.R]);
  }), [casi, NOME]);
  let voti = 0, diversi = 0; r.forEach((l, i) => l.forEach((x, k) => { voti++; const y = rif[i][k]; if (Math.abs(x[0] - y[0]) > 0 || Math.abs(x[1] - y[1]) > 2e-4 || (x[2] == null) !== (y[2] == null) || (y[2] != null && Math.abs(x[2] - y[2]) > 2e-6)) { if (!diversi++) console.log('   primo diverso', JSON.stringify(casi[i]), k, x, y); } }));
  ok(!diversi && voti > 500, `160 percorsi a caso (${voti} voti): stesse pause, stabilità e tenute di un'implementazione indipendente`);
  /* limiti */
  r = await p.evaluate(() => { const S = id => STATO.get(id), m = { a: 0.5, b: 400 }, x = {}; pulisci(); D.impostazioni.retention = 0.75; for (const s of STATI) x[s.id] = [false, true].map(prov => pausaMem(s, null, m, prov)); return x; });
  uguali(r, { non_regge: [1, 1], inciampa: [4, 4], lento: [10, 10], quasi: [21, 30], pronto: [21, 30] }, 'limiti: Non regge 1, Sufficiente 4, Lento 10; 21 finché non ha tenuto una volta, poi 30');
  r = await p.evaluate(() => { const l = STATO.get('lento'), m = { a: 2, b: 20 }, x = [0.7, 0.85, 0.9, 0.93, 0.95, 0.97].map(q => pausaMem(l, q, m, false)); return x; });
  uguali(r, [6, 6, 6, 4, 3, 2], 'Lento non torna prima di 6 giorni; con una retention oltre il 90% il minimo si accorcia');
  /* un voto in più non accorcia mai se tiene, non allunga mai se cade */
  r = await p.evaluate(() => { pulisci(); const Q = STATO.get('quasi'), l = STATO.get('lento'), pr = memPar('op111'); let peggio = 0;
    for (const a of [0.4, 0.5, 0.65, 0.8]) for (const x of [1, 1.3, 2]) for (const t of [1, 5, 14, 30]) { const m = { a, b: pr.b0 * x }, S = stabilita(m, Q); if (a >= 0.5 && stabilita(memPasso(m, Q, Q, t, pr), Q) < S * 0.99) peggio++; if (stabilita(memPasso(m, Q, l, t, pr), Q) >= S) peggio++; }
    return peggio; });
  ok(r === 0, 'chi tiene non perde stabilità (a parte il vantaggio di un Pronto che torna Quasi), chi cade la perde');

  /* ---------- 2. taratura ---------- */
  r = await p.evaluate(() => {
    pulisci(); const giro = (l, esiti) => l.forEach((id, i) => { V(id, 12, 'quasi'); V(id, 0, esiti(i) ? 'quasi' : 'lento'); });
    giro(L.slice(0, 19), () => true); const pochi = [taraMemoria(), D.memoria, ritestPerBrano().n];
    pulisci(); giro(L.slice(0, 24), i => i % 12); giro(M.slice(0, 24), i => i % 2); D.bilancio = { giorno: todayStr(), voci: { x: 1 } };
    const si = taraMemoria(), T = JSON.parse(JSON.stringify(D.memoria)), B = D.bilancio, di = [pausaPartenza(STATO.get('quasi'), null, 'op111'), pausaPartenza(STATO.get('quasi'), null, 'mephisto'), pausaPartenza(STATO.get('quasi'), null, 'nabucco')];
    const ancora = taraMemoria(), forza = taraMemoria(true), T2 = JSON.parse(JSON.stringify(D.memoria));
    pulisci(); giro(L.slice(0, 40), () => true); taraMemoria(); const bene = D.memoria.s; pulisci(); giro(L.slice(0, 40), i => i % 2); taraMemoria(); const male = D.memoria.s;
    return { pochi, si, T, B, di, ancora, forza, T2, bene, male };
  });
  uguali(r.pochi, [false, null, 19], 'con 19 ritest restano i valori di partenza');
  ok(r.si && r.T.n === 48 && r.T.d === '2026-12-22' && r.T.brani.op111 > 1.05 && r.T.brani.mephisto < 0.9 && r.di[0] > r.di[2] && r.di[2] > r.di[1], 'con 48 ritest si tara: op. 111 (22 su 24) pause più lunghe della media, Mephisto (12 su 24) più corte ' + JSON.stringify(r.T.brani) + ' ' + r.di);
  ok(r.B.giorno === null && !Object.keys(r.B.voci).length, 'le date spostate si ricalcolano');
  ok(!r.ancora && r.forza && r.T2.prima.length === 1 && r.T2.s === r.T.s, 'non si rifà da sola lo stesso giorno; «Ricalibra» sì, con gli stessi ritest dà gli stessi numeri e tiene la storia');
  ok(r.bene > 16 && r.male < 9, 'tiene sempre: stabilità di un primo Quasi più lunga di 14 giorni; tiene una volta su due: più corta (' + r.bene + ' e ' + r.male + ')');
  r = await p.evaluate(() => {   // quando si rifà da sola
    pulisci(); L.slice(0, 24).forEach(id => { V(id, 12, 'quasi'); V(id, 0, 'quasi'); }); taraMemoria(); const x = [], T = D.memoria;
    T.d = dayAdd(todayStr(), -13); T.n = 0; x.push(taraMemoria()); T.d = dayAdd(todayStr(), -14); x.push(taraMemoria()); T.n = -20; x.push(taraMemoria()); return { x, prima: D.memoria.prima.length };
  });
  uguali(r, { x: [false, false, true], prima: 1 }, 'si rifà da sola dopo 14 giorni e con almeno 40 ritest nuovi');
  r = await p.evaluate(() => {   // che cosa non entra
    pulisci(); const l = L.slice(0, 24); ses('a', 20, l, 'quasi'); ses('b', 10, l, 'lento', { memoria: true }); const mem = ritestPerBrano().n; D.sessioni[1].memoria = false; const no = ritestPerBrano().n;
    pulisci(); l.forEach(id => { V(id, 20, 'lento'); V(id, 10, 'quasi'); }); const sotto = ritestPerBrano().n;
    pulisci(); const eta = k => { pulisci(); l.forEach((id, i) => { V(id, k + 12, 'quasi'); V(id, k, i % 2 ? 'quasi' : 'lento'); }); taraMemoria(); return D.memoria.s; };
    return { mem, no, sotto, eta: [eta(0), eta(270)] };
  });
  uguali([r.mem, r.no, r.sotto], [0, 24, 0], 'voti a memoria e ritest partiti da sotto Quasi non entrano nella taratura');
  ok(r.eta[0] < r.eta[1] && r.eta[1] < 14, 'i ritest vecchi pesano meno (' + r.eta + ')');
  r = await p.evaluate(() => { const b = { v: 1, d: '2026-12-22', n: 50, s: 9, cala: 0.7, tiene: 1, pronto: 1.5, brani: { op111: 1.1, x: 'no' }, prima: null }, v = x => validaMemoria(x);
    return { ok: v(JSON.parse(JSON.stringify(b))), no: [null, {}, 'x', { ...b, s: 0 }, { ...b, s: 'NaN' }, { ...b, d: 'ieri' }, { ...b, pronto: 99 }].map(v), n: normalize({ memoria: { s: -1 } }).memoria, senza: normalize({}).memoria }; });
  ok(r.ok.s === 9 && r.ok.brani.op111 === 1.1 && !('x' in r.ok.brani) && Array.isArray(r.ok.prima) && r.no.every(x => x === null) && r.n === null && r.senza === null, 'una taratura rovinata si scarta e si rifà');

  /* ---------- 3. pagina del passaggio ---------- */
  await p.evaluate(() => { pulisci(); D.memoria = { v: 1, d: todayStr(), n: 150, s: 9, cala: 0.68, tiene: 0.93, pronto: 1.5, brani: { op111: 1, mephisto: 0.7 }, prima: [] }; D.impostazioni.retention = 0.85; V(L[0], 26, 'quasi'); V(L[0], 12, 'lento'); V(L[0], 7, 'quasi'); V(L[1], 1, 'lento'); V(L[2], 1, 'non_regge'); V(L[3], 2, 'quasi'); V(M[0], 2, 'quasi'); save(); });
  const vaiA = async (k, l) => { await p.vai('#frag/' + await p.evaluate(([k, l]) => encodeURIComponent(window[l || 'L'][k]), [k, l])); return p.txt('main'); };
  let t = await vaiA(0);
  ok(/STABILITÀ 4 giorni DIFFICOLTÀ 7 su 10 TENUTA OGGI 85%/i.test(t) && t.includes('Pausa di 7 giorni: torna quando la tenuta scende all\'85%.'), 'tre numeri e perché: ' + (t.match(/stabilità.{0,120}/i) || [''])[0]);
  ok(/Se oggi voti: Pronto 18 g, Quasi 10 g, Lento 6 g, Sufficiente 1 g, Non regge 1 g\./.test(t), 'la prossima pausa, stato per stato: ' + (t.match(/Se oggi voti.{0,90}/) || [''])[0]);
  ok(/7 g ▲/.test(t) && /6 g ▼/.test(t) && /15 g/.test(t), 'ogni voto con la pausa che ne è uscita: 15, 6 ▼ (il minimo per Lento), 7 ▲');
  await p.locator('main details.sub2 summary', { hasText: 'Come si calcola' }).click(); await p.w(200); t = await p.txt('main');
  ok(t.includes('Stabilità: dopo quanti giorni') && t.includes('Pronto 21, Quasi 15, Lento 9, Sufficiente 2, Non regge 1.') && !t.includes('della media'), 'spiegazione con le prime pause di questo brano'); await p.foto('v510-passaggio.png');
  t = await vaiA(1); ok(!/tenuta oggi/i.test(t) && t.includes('Pausa di 9 giorni.') && t.includes('Al prossimo test, se voti:'), 'sotto Quasi niente tenuta');
  await p.evaluate(() => { V(L[4], 16, 'quasi'); V(L[4], 1, 'lento'); save(); }); t = await vaiA(4); ok(t.includes('Pausa di 6 giorni, il minimo per Lento.'), 'Lento dopo una caduta: il minimo, e la pagina lo dice');
  t = await vaiA(2); ok(t.includes('Pausa di 1 giorno: Non regge torna sempre il giorno dopo.') && t.includes('Se oggi voti:'), 'Non regge');
  t = await vaiA(0, 'M'); await p.locator('main details.sub2 summary', { hasText: 'Come si calcola' }).click(); await p.w(200); t = await p.txt('main'); ok(t.includes('Pausa di 10 giorni') && t.includes('Qui i passaggi cadono più spesso della media: pause più corte del 30%.'), 'un brano che cade più spesso ha pause più corte, e la pagina lo dice');

  /* ---------- 4. carico ---------- */
  r = await p.evaluate(() => {
    pulisci(); const l = [...L, ...M].slice(0, 90), t = todayStr(), gg = []; for (let k = 1; k <= 28; k++) if (![0, 3].includes(dparse(dayAdd(t, -k)).getDay())) gg.push(k);
    gg.forEach((k, i) => ses('g' + k, k, Array.from({ length: 12 }, (_, j) => l[(i * 12 + j) % 90]), i % 3 ? 'quasi' : 'lento')); taraMemoria(); save();
    const P = pianoCarico(), W = P.studio, f = [flussoStimato(), flussoStimato()], a = ritestFuturi(P, 30), b = ritestFuturi(P, 30), s = x => x.reduce((q, m) => q + [...m.values()].reduce((u, v) => u + v, 0), 0);
    return { media: W.media, quota: W.quota, auto: P.auto, flusso: P.flusso, f, fut: [s(a), s(b)], ret: [0.9, 0.8, 0.7].map(x => flussoStimato(x)), n: P.voci.size };
  });
  ok(r.media === 12 && r.auto === Math.ceil(Math.min(r.flusso / r.quota, 12) * 1.25) && r.auto <= 15, 'massimo automatico: mai più di un quarto sopra i passaggi che voti di solito (12): ' + r.auto);
  ok(r.f[0] === r.f[1] && r.f[0] === r.flusso && r.fut[0] === r.fut[1] && r.fut[0] > 0, 'la previsione non balla: stessi numeri a ogni apertura');
  ok(r.ret[0] > r.ret[1] && r.ret[1] > r.ret[2], 'retention più bassa, meno passaggi al giorno: ' + r.ret.map(x => x.toFixed(1)).join(', '));
  await p.vai('#carico'); t = await p.txt('main');
  ok(/servono circa \d+ passaggi per giorno di circuiti, di solito ne voti 12/.test(t) && /Taratura sui tuoi ritest 22 dic, su \d+ ritest Ricalibra/.test(t) && t.includes('Ogni passaggio ha la sua, calcolata da tutti i suoi voti. Oggi:'), 'Carico: quanti ne servono e quanti ne voti, taratura');
  await p.tocca('[data-act="ctara"]'); ok((await p.txt('#toast')).startsWith('Pause tarate su ') && await p.evaluate(() => D.memoria.prima.length === 1), '«Ricalibra»');
  await p.locator('details.sub2 summary', { hasText: 'Brano per brano' }).click(); await p.w(200); t = await p.txt('main'); ok(/Da Quasi in su Tengono Pause/.test(t) && /\d+ su \d+ [+−]?\d+%/.test(t) && /Quasi \d+ su \d+ · \d+-\d+% \d/.test(t), 'retention misurata: con gli attesi, e brano per brano'); await p.foto('v510-carico.png');
  await p.tocca('[data-act="cret"]'); const s1 = await p.txt('#crf'); await p.fill('#crn', '80'); await p.w(100); const s2 = await p.txt('#crf');
  ok(/^Passaggi per ogni giorno di circuiti, nei prossimi 60 giorni: circa \d+ ora, \d+ con il 90%\. Di solito ne voti 12\.$/.test(s1) && s2.includes('con l\'80%') && s1 !== s2, 'foglio della retention: ' + s2); await p.tocca('.sheet.on [data-act="closesheet"]');
  await p.tocca('[data-act="cgiorni"][data-v="60"]'); ok((await p.txt('main')).includes('se ogni passaggio tiene quanto prevede la sua memoria') && await p.locator('.ccol i.fut').count() > 20, 'previsione a 60 giorni con i ritest futuri');

  /* ---------- 5. avvio, backup, novità ---------- */
  const dati = await p.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.impostazioni.visto_versione = '5.0.0'; delete d.memoria; return d; });
  const q = await nuova(dati);
  r = await q.evaluate(() => ({ T: D.memoria && [D.memoria.d, D.memoria.n > 100, D.memoria.prima.length], salvata: !!JSON.parse(localStorage.getItem('circuiti_studio_v2')).memoria }));
  uguali(r, { T: ['2026-12-22', true, 0], salvata: true }, 'chi arriva dalla 5.0: pause tarate al primo avvio');
  const a = await nuova({ ...dati, impostazioni: { ...dati.impostazioni, visto_versione: '5.5.0' }, memoria: { v: 1, d: '2026-12-01', n: 60, s: 13, cala: 0.7, tiene: 1, pronto: 1.5, brani: {}, prima: [] } });
  await a.w(700); ok((await a.txt('#toast')).startsWith('Pause ricalibrate su ') && await a.evaluate(() => D.memoria.d === '2026-12-22' && D.memoria.prima[0].s === 13), 'quando si ricalibra da sola lo dice');
  r = await a.evaluate(() => { const x = JSON.parse(JSON.stringify(datiBackup())), e = x.esportato.memoria, id = Object.keys(e.passaggi)[0], y = normalize(JSON.parse(JSON.stringify(x)));
    return { k: Object.keys(e), pass: Object.keys(e.passaggi[id]), stesso: JSON.stringify(y.memoria) === JSON.stringify(D.memoria), st: x.esportato.stati_voto.find(s => s.id === 'quasi').pausa === pausaPartenza(STATO.get('quasi')) }; });
  uguali(r, { k: ['parametri', 'taratura', 'pausa_max', 'passaggi'], pass: ['stabilita', 'difficolta', 'pausa', 'confermato'], stesso: true, st: true }, 'nel backup: parametri, taratura e i numeri di ogni passaggio; importandolo la taratura resta');
  r = await a.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.memoria = null; const prima = D.memoria.s; replaceAll(normalize(d), 'importato'); return [!!D.memoria, D.memoria && D.memoria.s === prima, D.memoria.prima.length]; });
  uguali(r, [true, true, 0], 'un backup senza taratura si tara appena importato');
  t = await a.evaluate(() => { newsSheet(); return document.querySelector('.sheet.on .news').innerText; }); ok(t.startsWith('Registra nel circuito (5.5).') && t.includes('Spartito nel circuito (5.4).') && t.includes('Telefono e tablet insieme (5.2).') && t.includes('Pause come in Anki (5.1).') && t.length < 1800, 'novità: prima la registrazione (5.5), poi lo spartito (5.4), la sincronizzazione (5.2) e le pause, in poche righe'); await a.w(300); if (shots) await a.screenshot({ path: path.join(shots, 'v510-novita.png') });

  ok(errs.length === 0, 'nessun errore: ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FALLITI' : 'TUTTO OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
