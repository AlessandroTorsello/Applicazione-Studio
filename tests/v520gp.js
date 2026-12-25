/* 5.2.0-5.2.1: gira pagine (64-girapagine.js, 62-girapagine-motore.js, SPEC § 28) nell'app vera, con un microfono finto
   che suona un pianoforte sintetico (tests/girapagine/genera_audio.py, versione «corto»: 12 battute, 3 pagine).
   Uso: python3 tests/girapagine/genera_audio.py /tmp/gp_audio && node tests/v520gp.js /tmp/gp_audio [cartella schermate] */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const AUD = path.resolve(process.argv[2] || '/tmp/gp_audio'), shots = process.argv[3] || null;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'v520gp-')).replace(/\\/g, '/'), ROOT = path.resolve(process.env.APP || path.join(__dirname, '..'));   // APP: prova un'altra versione dell'app
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- leggio di prova: tre pagine disegnate e le note del brano corto; un PDF da caricare con le stesse pagine ---
fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T + '/leggio/corto', { recursive: true });
execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
pp = []
for i in range(3):
    im = Image.new('L', (1240, 1754), 255); d = ImageDraw.Draw(im)
    for s in range(6):
        for l in range(5): d.line((100, 200 + s * 230 + l * 14, 1140, 200 + s * 230 + l * 14), fill=0, width=2)
    d.text((560, 80), 'Pagina %d' % (i + 1), fill=0)
    im.save('${T}/leggio/corto/p%03d.webp' % (i + 1), 'WEBP'); pp.append(im.convert('RGB'))
pp[0].save('${T}/corto.pdf', save_all=True, append_images=pp[1:])
pp[0].save('${T}/due.pdf', save_all=True, append_images=pp[1:2])
`]);
const ctx = {}; vm.createContext(ctx);
vm.runInContext(['61-girapagine-rete', '62-girapagine-motore'].map(f => fs.readFileSync(ROOT + '/src/js/' + f + '.js', 'utf8')).join('\n') + ';this.GPM = GPM;', ctx);
const P = ctx.GPM.leggiMusicXML(fs.readFileSync(AUD + '/corto.musicxml', 'utf8'));
// 5.2.3: posizione delle battute sulle pagine disegnate (due righi per sistema, due battute per sistema), per il cursore
P.geo = P.misure.map((_, i) => { let pg = 0; while (pg + 1 < P.pagine.length && P.pagine[pg + 1] <= i) pg++; const j = i - P.pagine[pg], sy = Math.floor(j / 2) % 3;
  return [pg, (170 + sy * 460) / 1754, (200 + sy * 460 + 286 + 30) / 1754, j % 2 ? 0.46 : 0.08, j % 2 ? 0.92 : 0.46]; });
fs.writeFileSync(T + '/leggio/corto/note.js', `window.LEGGIO_NOTE=window.LEGGIO_NOTE||{};window.LEGGIO_NOTE.corto=${JSON.stringify(ctx.GPM.compatta(P))};`);
fs.writeFileSync(T + '/leggio/leggio.json', JSON.stringify({ corto: { n: 3, w: 1240, h: 1754, note: true } }));
execFileSync('python3', [ROOT + '/src/build.py', ROOT + '/data/catalogo.json', T + '/docs', '', T + '/leggio']);
const U = pathToFileURL(T + '/docs/index.html').href;

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${AUD}/corto.wav`, '--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const nuova = async (vp) => {
    const p = await (await b.newContext({ viewport: vp || { width: 800, height: 1100 }, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 })).newPage();
    p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.goto(U); await p.waitForTimeout(300);
    return p;
  };
  const p = await nuova();
  // la sezione è nella barra in basso
  ok(await p.locator('.tabs button', { hasText: 'Gira pagine' }).count() === 1, 'barra in basso: tasto «Gira pagine»');
  await p.locator('.tabs button', { hasText: 'Gira pagine' }).click(); await p.waitForTimeout(300);
  ok((await p.textContent('main')).includes('brani che stai studiando'), 'sezione: elenco dei brani del catalogo con le pagine');
  ok(await p.locator('[data-lg="b:corto"]').count() === 1 && (await p.textContent('[data-lg="b:corto"]')).includes('Gira da solo'), 'brano con le note: «Gira da solo dalla prima volta»');
  if (shots) await p.screenshot({ path: shots + '/v520-sezione.png' });

  // --- ascolto: il microfono finto suona il brano, il leggio deve girare da solo ---
  await p.click('[data-lg="b:corto"]'); await p.waitForTimeout(400);
  ok((await p.textContent('#lg-num')).trim() === '1 / 3', 'leggio aperto alla pagina 1 di 3');
  await p.click('#lg-ascolta');
  await p.evaluate(() => { window.__v = []; const f = () => { const A = LG && LG.A; if (A && A.vis != null) __v.push([performance.now(), A.vis / A.E.fps]); requestAnimationFrame(f); }; f(); });
  const t0 = Date.now(), storia = [], cursori = [], tagli = []; let meta = false, ultimo = '';
  while (Date.now() - t0 < 30000) {
    await sleep(150);
    const n = (await p.textContent('#lg-num')).trim(), m = await p.locator('.lgmeta').count() > 0;
    const stato = (await p.textContent('#lg-stato')).trim();
    if (n !== ultimo || m !== meta) { storia.push({ t: ((Date.now() - t0) / 1000).toFixed(1), n, meta: m, stato }); ultimo = n; meta = m; }
    const cur = await p.evaluate(() => { const c = document.getElementById('lg-cur'); return c && !c.hidden ? c.querySelector('.linea').getBoundingClientRect().left : null; });
    // 5.2.4: con la pagina che scorre, il rigo che stai suonando resta visibile sotto la linea
    tagli.push(await p.evaluate(() => { const d = LG && LG.A ? lgDove(LG.A) : null; return { meta: !!document.querySelector('.lgmeta'), t: LG && LG.taglio, p: LG && LG.p, g: d && d.g }; }));
    if (cur != null) cursori.push(cur);
    if (m && shots && !fs.existsSync(shots + '/v520-meta.png')) await p.screenshot({ path: shots + '/v520-meta.png' });
  }
  const scorre = await p.evaluate(() => { let indietro = 0, maxPasso = 0; for (let i = 1; i < __v.length; i++) { const d = __v[i][1] - __v[i - 1][1]; if (d < -1e-6) indietro++; if (__v[i][0] - __v[i - 1][0] < 60) maxPasso = Math.max(maxPasso, d); } return { n: __v.length, indietro, maxPasso }; });
  console.log('     ', JSON.stringify(storia));
  const pagine = storia.map(x => Number(x.n.split(' ')[0]));
  ok(pagine[pagine.length - 1] === 3, 'girato da solo fino alla pagina 3');
  ok(pagine.every((x, i) => i === 0 || x >= pagine[i - 1]), 'mai girato indietro');
  ok(storia.some(x => x.meta), 'pagina che scorre: prima del giro, sopra compare l\'inizio della pagina seguente');
  const conMeta = tagli.filter(x => x.meta && x.t != null && x.g && x.g[0] === x.p);
  ok(conMeta.length > 5 && conMeta.every(x => x.g[1] >= x.t - 0.001), `il rigo che stai suonando non è mai coperto dalla pagina seguente (${conMeta.length} letture)`);
  ok(new Set(conMeta.map(x => x.p + ':' + x.t.toFixed(3))).size >= 2, 'la linea scende con te: almeno due posizioni diverse sulla stessa pagina');
  ok(cursori.length > 20 && new Set(cursori.map(Math.round)).size > 10, `cursore visibile mentre suoni e si muove (${cursori.length} letture, ${new Set(cursori.map(Math.round)).size} posizioni)`);
  // 5.3.0: colore solo dentro il rigo; in «Riga in evidenza» sull'ultima battuta del rigo si vede già il seguente; linea che si può togliere
  const fermo = await p.evaluate(async () => {
    const A = LG.A, vecchio = A.ins, prima = { p: LG.p, sopra: LG.sopra, taglio: LG.taglio, muto: A.muto }, cur = () => { lgCursore(); const c = document.getElementById('lg-cur'), q = c.children; const r = e => e.getBoundingClientRect(); return { hidden: c.hidden, mez: r(q[1]).height, riga: r(q[3]), linea: getComputedStyle(q[5]).display, box: document.getElementById('lg-pag').getBoundingClientRect() }; };
    const mostra = async st => { Object.assign(LG, st); lgMostra(); await Promise.all([...document.querySelectorAll('#lg-pag img')].map(i => i.decode())); };
    // punto finto e fermo: l'ascolto continua ma non sposta niente (alimenta non fa nulla)
    A.muto = false; A.ins = new Proxy({ punto: 0, v: 0, tempo: 1, n: 1, modo: 'segue', fiducia: 1, get pos() { return this.punto; } }, { get: (o, k) => k in o ? o[k] : () => {} }); const vai = x => { A.ins = Object.assign(A.ins, { punto: x }); A.vis = x; };
    await mostra({ p: 0, sopra: false, taglio: null });
    const mf = A.mf, at = i => (mf[i] + (i + 1 < mf.length ? mf[i + 1] : A.nRif)) / 2;
    lgSalvaPref(Object.assign(lgPref(), { cursore: 'battuta', linea: true })); vai(at(0)); const b0 = cur();
    lgSalvaPref(Object.assign(lgPref(), { cursore: 'riga' })); vai(at(0)); const r0 = cur(); vai(at(1)); const r1 = cur();
    lgSalvaPref(Object.assign(lgPref(), { linea: false })); const r2 = cur();
    lgSalvaPref(Object.assign(lgPref(), { cursore: 'battuta', linea: true })); A.ins = vecchio; A.vis = null; A.muto = prima.muto; await mostra({ p: prima.p, sopra: prima.sopra, taglio: prima.taglio });
    return { b0, r0, r1, r2 };
  });
  const w = fermo.b0.box.width;
  ok(!fermo.b0.hidden && fermo.b0.riga.width < 0.95 * w && fermo.b0.riga.left > fermo.b0.box.left + 0.03 * w, `«Riga e battuta»: il colore resta dentro il rigo (largo ${Math.round(fermo.b0.riga.width)} su ${Math.round(w)} px)`);
  ok(fermo.r0.mez === 0 && fermo.r1.mez > 10, '«Riga in evidenza»: sull\'ultima battuta del rigo si vede già il rigo seguente');
  ok(fermo.r1.linea !== 'none' && fermo.r2.linea === 'none' && !fermo.r2.hidden, 'linea che avanza: si toglie e si rimette, il modo resta');
  // 5.3.1 aderenza: agganciato, il cursore va solo avanti e senza scatti (posizioni lette a ogni fotogramma dello schermo)
  ok(scorre.n > 200 && scorre.indietro === 0, `cursore: mai indietro (${scorre.n} fotogrammi)`);
  ok(scorre.maxPasso < 0.2, `cursore continuo: al massimo ${(1000 * scorre.maxPasso).toFixed(0)} ms di musica fra due fotogrammi`);
  ok(await p.locator('#lg-trova').isVisible() || await p.locator('#lg-bar.nascosta').count() === 1, 'mentre ascolta c\'è il tasto «Trova»');
  const t2 = storia.find(x => x.n.startsWith('2 '));
  ok(t2 && Number(t2.t) > 7 && Number(t2.t) < 16, `pagina 2 al momento giusto (vera a 9,7 s dall'inizio dell'audio, girata a ${t2 && t2.t} s dall'avvio)`);
  ok(storia.filter(x => /Segue/.test(x.stato)).length >= 2, 'stato: «Segue» con la battuta mentre suoni (a fine audio il microfono finto ricomincia da capo)');
  ok(await p.locator('#lg-bar.nascosta').count() === 1, 'mentre ascolta la barra si nasconde');
  await p.mouse.click(400, 500); await p.waitForTimeout(400);   // tocco al centro: torna la barra
  await p.click('#lg-trova'); ok(await p.evaluate(() => LG.A.ins.modo === 'cerca' && LG.ascolto), '«Trova»: cerca di nuovo dove sei');
  await p.click('#lg-ascolta'); await p.waitForTimeout(300);
  ok((await p.textContent('#lg-ascolta')).trim() === 'Ascolta' && !(await p.locator('#lg-trova').isVisible()), 'Ferma: l\'ascolto si spegne');
  // 5.3.1: girare a mano spegne l'ascolto e resta la lettura normale; «Ascolta» si aggancia di nuovo
  await p.click('#lg-ascolta'); await p.waitForFunction(() => LG.A && LG.A.ins.modo === 'segue', null, { timeout: 25000 });
  ok(true, '«Ascolta»: trova il punto e si aggancia');
  const pg = await p.evaluate(() => LG.p); await p.keyboard.press(pg ? 'ArrowLeft' : 'ArrowRight'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !LG.ascolto && !LG.A) && await p.locator('#lg-cur').isHidden() && (await p.textContent('#lg-ascolta')).trim() === 'Ascolta', 'girato a mano: ascolto spento, lettura normale');
  const pg2 = await p.evaluate(() => LG.p); await p.waitForTimeout(3000); ok(await p.evaluate(() => LG.p) === pg2, 'dopo il giro a mano la pagina resta dov\'è');
  await p.evaluate(() => lgVai(2, false));
  // a mano: tasti (pedale Bluetooth) e tasti del volume (ponte Android)
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(100);
  ok((await p.textContent('#lg-num')).trim() === '2 / 3', 'freccia sinistra (pedale): pagina indietro');
  await p.evaluate(() => window.onAndroidKey('volgiu')); await p.waitForTimeout(100);
  ok((await p.textContent('#lg-num')).trim() === '3 / 3', 'tasto volume giù: pagina avanti');
  await p.click('#lg-opz'); await p.waitForTimeout(300);
  ok((await p.textContent('#sheet')).includes('Segue le note dello spartito'), 'opzioni: dice che segue le note');
  await p.click('#lgo-meta'); await p.waitForTimeout(100);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('circuiti_studio_v2')).leggio.pref.meta === false), 'opzione «pagina che scorre» salvata');
  await p.click('#sheet [data-act="closesheet"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !((JSON.parse(localStorage.getItem('circuiti_studio_v2')).leggio || {}).tempi || {})['b:corto']), '5.3: il tempo suonato non si salva più (dopo un ascolto andato male era sbagliato)');

  // --- tablet in orizzontale: due pagine affiancate ---
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(300);
  ok(await p.locator('.lgdue img').count() >= 1 && (await p.textContent('#lg-num')).includes('/ 3'), 'in orizzontale: due pagine affiancate');
  if (shots) { await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(300); await p.screenshot({ path: shots + '/v520-orizzontale.png' }); }
  await p.setViewportSize({ width: 800, height: 1100 });
  await p.click('#lg-esci'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => location.hash) === '#leggio', 'Esci: torna alla sezione');

  // --- caricare un PDF: pagine salvate nel dispositivo, giro a mano, prova ---
  await p.setInputFiles('#lg-file', T + '/due.pdf');
  await p.waitForFunction(() => location.hash.startsWith('#suona/u'), null, { timeout: 20000 }); await p.waitForTimeout(600);
  ok((await p.textContent('#lg-num')).trim() === '1 / 2', 'PDF di due pagine caricato e aperto');
  ok(await p.evaluate(() => { const i = document.querySelector('#lg-pag img'); return i && i.naturalWidth > 1000; }), 'pagina del PDF disegnata (1600 px)');
  await p.keyboard.press('PageDown'); await p.waitForTimeout(100);
  ok((await p.textContent('#lg-num')).trim() === '2 / 2', 'PageDown: pagina avanti');
  await p.click('#lg-sx'); await p.waitForTimeout(100);
  ok((await p.textContent('#lg-num')).trim() === '1 / 2', 'tocco a sinistra: pagina indietro');
  ok((await p.textContent('#lg-stato')).includes('prova'), 'senza note: invita alla prova');
  await p.click('#lg-esci'); await p.waitForTimeout(500);
  ok((await p.textContent('#lg-miei')).includes('Caricati da te') && (await p.textContent('#lg-miei')).includes('due'), 'elenco «Caricati da te» con lo spartito');
  if (shots) await p.screenshot({ path: shots + '/v520-caricati.png' });
  // eliminare
  await p.click('[data-lgdel]'); await p.waitForTimeout(300); await p.click('#ask-ok'); await p.waitForTimeout(600);
  ok(!(await p.textContent('main')).includes('Caricati da te'), 'spartito eliminato');
  const resti = await p.evaluate(() => new Promise(r => { const q = indexedDB.open('summum_leggio'); q.onsuccess = () => { const t = q.result.transaction('pagine').objectStore('pagine').count(); t.onsuccess = () => r(t.result); }; }));
  ok(resti === 0, 'eliminate anche le pagine salvate');

  // --- prova: PDF senza note, giri tu mentre suona, poi «gira da solo (dalla tua prova)» ---
  const q = await nuova();
  await q.goto(U + '#leggio'); await q.waitForTimeout(300);
  await q.setInputFiles('#lg-file', T + '/corto.pdf');
  await q.waitForFunction(() => location.hash.startsWith('#suona/u'), null, { timeout: 20000 }); await q.waitForTimeout(500);
  await q.click('#lg-ascolta'); const s0 = Date.now(); await q.waitForTimeout(300);
  ok((await q.textContent('#lg-stato')).includes('Prova'), 'prova in corso');
  await sleep(9700); await q.keyboard.press('ArrowRight');
  await sleep(18500 - (Date.now() - s0)); await q.keyboard.press('ArrowRight');
  await sleep(26000 - (Date.now() - s0)); await q.mouse.click(400, 500); await q.waitForTimeout(400); await q.click('#lg-ascolta'); await q.waitForTimeout(800);
  const mieiId = await q.evaluate(() => decodeURIComponent(location.hash.split('/')[1]));
  const nota = await q.evaluate(id => new Promise(r => { const o = indexedDB.open('summum_leggio'); o.onsuccess = () => { const t = o.result.transaction('note').objectStore('note').get(id); t.onsuccess = () => r(t.result && { tipo: t.result.tipo, giri: t.result.giri.length, n: t.result.dati.length / 20 }); }; }), mieiId);
  ok(nota && nota.tipo === 'prova' && nota.giri === 3 && nota.n > 300, `prova salvata (${nota && nota.n} fotogrammi, ${nota && nota.giri} giri compreso l'inizio)`);
  await q.click('#lg-esci'); await q.waitForTimeout(500);
  ok((await q.textContent('#lg-miei')).includes('dalla tua prova'), 'elenco: «gira da solo (dalla tua prova)»');

  // --- 5.3.2: «Ascolto: Sempre». Si accende aprendo lo spartito, resta acceso dopo un giro a mano e cerca da solo dopo una pausa ---
  const z = await nuova();
  await z.goto(U + '#leggio'); await z.waitForTimeout(300); await z.click('[data-lg="b:corto"]'); await z.waitForTimeout(700);
  ok(await z.evaluate(() => !LG.ascolto), 'di partenza «Solo col tasto»: aprendo lo spartito non ascolta');
  await z.click('#lg-opz'); await z.waitForTimeout(300);
  ok((await z.textContent('#lgo-asc button.on')).trim() === 'Solo col tasto', 'opzioni: «Ascolto», ora «Solo col tasto»');
  await z.click('#lgo-asc [data-v="sempre"]'); await z.waitForFunction(() => LG.ascolto, null, { timeout: 5000 });
  ok((await z.textContent('#lgo-asct')).includes('Si accende quando apri'), 'scelto «Sempre»: comincia subito ad ascoltare e lo spiega');
  if (shots) await z.screenshot({ path: shots + '/v532-opzioni.png' });
  await z.click('#sheet [data-act="closesheet"]'); await z.waitForTimeout(400); await z.evaluate(() => goBack('#leggio')); await z.waitForTimeout(400);
  ok(await z.evaluate(() => !LG), 'uscito: l\'ascolto si spegne');
  await z.click('[data-lg="b:corto"]'); await z.waitForFunction(() => LG && LG.ascolto, null, { timeout: 5000 });
  ok(true, 'riaperto: ascolta senza premere niente');
  await z.waitForFunction(() => LG.A.ins.modo === 'segue', null, { timeout: 25000 });
  const zp = await z.evaluate(() => LG.p); await z.keyboard.press(zp ? 'ArrowLeft' : 'ArrowRight');
  ok(await z.evaluate(() => LG.ascolto && LG.A.ins.modo === 'cerca'), 'girato a mano: resta acceso e cerca nella pagina aperta');
  await z.waitForFunction(() => LG.A.ins.modo === 'segue', null, { timeout: 40000 });
  ok(await z.evaluate(() => new Promise(r => { const I = LG.A.ins, v = I.cerca; let n = 0; I.cerca = (...x) => { n++; v(...x); }; LG.A.muti = 1000; const t = Date.now(); const f = () => n ? r(n === 1 && LG.ascolto) : Date.now() - t > 5000 ? r(false) : setTimeout(f, 50); f(); })), 'dopo una pausa cerca da solo da dove riprendi, una volta');
  await z.evaluate(() => lgToggle()); await z.waitForTimeout(300);
  ok(await z.evaluate(() => !LG.ascolto), '«Ferma» lo spegne anche con «Sempre»');

  // --- 5.2.1: dalla sessione aperta al gira pagine e ritorno; la sessione continua, il leggio riprende dalla stessa pagina ---
  const r = await nuova();
  await r.evaluate(() => startFree([CATALOGO.brani[0].id])); await r.waitForTimeout(400);
  ok(await r.evaluate(() => location.hash) === '#run' && await r.locator('.runh .gpb').count() === 1, 'nella sessione c\'è il tasto del gira pagine');
  await r.click('.runh .gpb'); await r.waitForTimeout(400);
  ok(await r.evaluate(() => location.hash) === '#leggio' && await r.locator('.tabwrap .resume').count() === 1, 'gira pagine aperto, con «Sessione in corso · Riprendi» sotto');
  await r.click('[data-lg="b:corto"]'); await r.waitForTimeout(800); await r.keyboard.press('ArrowRight'); await r.waitForTimeout(300);
  ok(await r.locator('#lg-ses').count() === 1 && (await r.textContent('#lg-num')).trim().startsWith('2'), 'nel leggio: tasto per tornare alla sessione; pagina 2');
  await r.mouse.click(400, 500); await r.waitForTimeout(300); await r.click('#lg-ses'); await r.waitForTimeout(400);
  const ses = await r.evaluate(() => ({ h: location.hash, aperta: !!D.sessione_aperta, corre: !!D.sessione_aperta.timer.since }));
  ok(ses.h === '#run' && ses.aperta && ses.corre, 'di nuovo nella sessione, ancora aperta e col cronometro che va');
  await r.click('.runh .gpb'); await r.waitForTimeout(300); await r.click('[data-lg="b:corto"]'); await r.waitForTimeout(800);
  ok((await r.textContent('#lg-num')).trim().startsWith('2'), 'riaperto il brano, riparte dalla pagina a cui eri');

  ok(!errs.length, 'nessun errore: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? `${fails} prove fallite` : 'tutto ok');
  process.exitCode = fails ? 1 : 0;
})();
