/* 5.5.0: registra nel circuito. Un tasto registra il microfono e il report segna slot, Rep e frammento; il file .zip ha audio e report.json.
   Uso: node tests/v550.js [cartella schermate] (microfono finto di Chromium) */
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'v550-')).replace(/\\/g, '/'), shots = process.argv[2] || null;
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
/* leggio finto di due pagine bianche, per provare il tasto anche sullo spartito */
const X = 'scriabin9-1', MAPPA = JSON.parse(fs.readFileSync(ROOT + '/data/leggio_battute.json', 'utf8'))[X];
fs.mkdirSync(`${T}/leggio/${X}`, { recursive: true });
execFileSync('python3', ['-c', `
from PIL import Image
for i in range(${MAPPA.n}): Image.new('L', (${MAPPA.w}, ${MAPPA.h}), 250).save('${T}/leggio/${X}/p%03d.webp' % (i + 1), 'WEBP')
`]);
fs.writeFileSync(T + '/leggio/leggio.json', JSON.stringify({ [X]: { n: MAPPA.n, w: MAPPA.w, h: MAPPA.h, note: false, bat: MAPPA.bat } }));
const env = Object.assign({}, process.env); ['PARTITURE', 'LEGGIO', 'OMR'].forEach(k => delete env[k]);
execFileSync('python3', [ROOT + '/src/build.py', ROOT + '/data/catalogo.json', T + '/docs', '', T + '/leggio'], { env });
const U = pathToFileURL(T + '/docs/index.html').href, errs = [];
const apriZip = f => JSON.parse(execFileSync('python3', ['-c', `
import zipfile, sys, json
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
print(json.dumps({'nomi': z.namelist(), 'report': json.loads(z.read('report.json')), 'audio': len(z.read(z.namelist()[1])), 'magia': z.read(z.namelist()[1])[:4].hex()}))
`, f], { maxBuffer: 1 << 26 }).toString());
async function pagina(ctx) { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.stack || e))); await p.goto(U); await p.waitForTimeout(300); await p.evaluate(() => { D.impostazioni.visto_versione = APP_VERSION; save(); }); return p; }
const circuito = (p, ids) => p.evaluate(ids => { ids.forEach(i => setStatoFr(i, 'consolidato')); D.bozza.circuiti = [{ andate: 2, slot: ids }]; startSession(); }, ids);
const IDS = ['scriabin9-1-5-8', 'rach23-6-1-7'];
(async () => {
  const bw = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const ctx = await bw.newContext({ viewport: { width: 360, height: 760 }, hasTouch: true, acceptDownloads: true, deviceScaleFactor: 2 }), p = await pagina(ctx);
    const foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n) }); };
    await circuito(p, IDS); await p.waitForTimeout(400);
    ok(await p.locator('.runh .regb').count() === 1, 'nello slot c\'è il tasto che registra'); await foto('v550-slot.png');
    const larga = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.runh .l1 > *, .runh .timers > *, .lgslot > *')].every(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; }));
    ok(await larga(), 'su un telefono stretto (360 px) i comandi in alto ci stanno');
    await p.click('.runh .regb'); await p.waitForFunction(() => REG.ora, null, { timeout: 5000 }); await p.waitForTimeout(1300);
    ok(await p.locator('.runh .regb.on').count() === 1 && /\d:\d\d/.test(await p.textContent('.runh .regb span')), 'mentre registra il tasto è rosso e conta il tempo'); ok(await larga(), 'e i comandi ci stanno ancora'); await foto('v550-registra.png');
    const riga = await p.evaluate(() => { const T = D.sessione_aperta.timer, x = [T.slot, T.sess]; T.slot += 754; T.sess += 4354; render(); const y = [...document.querySelectorAll('.runh .timers > *')].map(e => e.getBoundingClientRect()), h = Math.max(...y.map(r => r.top)) < Math.min(...y.map(r => r.bottom)); [T.slot, T.sess] = x; return h; }); ok(riga, 'con i tempi lunghi (12:34 e 1:12:34) resta tutto su una riga');
    await p.waitForTimeout(2500); await p.click('.spb'); await p.waitForFunction(() => location.hash === '#spartito' && document.querySelector('.lgslot .regb.on'), null, { timeout: 8000 }); ok(await larga(), 'tasto anche sullo spartito, senza uscire dallo schermo'); await p.waitForTimeout(400); await foto('v550-spartito.png');
    await p.waitForTimeout(800); await p.click('.lsfatto'); await p.click('#sheet.on [data-sk="quasi"]'); await p.waitForTimeout(900); await p.click('.lsfatto'); await p.waitForTimeout(900);   // voto, poi slot chiuso
    ok(await p.evaluate(() => D.sessione_aperta.pos.s) === 1 && await p.evaluate(() => !!REG.ora), 'cambiando slot la registrazione continua');
    await p.waitForTimeout(7500);
    ok(await p.evaluate(async () => (await regTutte())[0].pezzi.length) >= 1, 'l\'audio si salva a pezzi mentre registra');
    await p.evaluate(() => { location.hash = '#run'; }); await p.waitForTimeout(500);
    const [dl] = await Promise.all([p.waitForEvent('download'), (async () => { await p.click('.runh .regb'); await p.click('#toast button'); })()]); const f1 = `${T}/uno.zip`; await dl.saveAs(f1);
    ok(/^summum-registrazione-\d{4}-\d\d-\d\d-\d{4}\.zip$/.test(dl.suggestedFilename()), 'fermata, «Salva il file»: ' + dl.suggestedFilename());
    const z = apriZip(f1), r = z.report, sl = r.eventi.filter(e => e.battute);
    ok(z.nomi.join() === 'report.json,audio.webm' && z.magia === '1a45dfa3' && z.audio === r.byte, `zip intero: report e audio (${z.audio} byte)`);
    ok(sl[0].frammento === IDS[0] && sl[0].t < 0.5 && sl[0].battute === '5-8' && sl[0].brano === X && sl[sl.length - 1].frammento === IDS[1], 'il report parte dal primo frammento e arriva al secondo');
    ok(sl.some(e => e.schermata === 'spartito') && sl.some(e => e.voto === 'quasi') && r.eventi.some(e => e.chiuso && e.chiuso.frammento === IDS[0] && e.chiuso.rep_completate === 4), 'segna anche spartito aperto, voto e slot chiuso');
    ok(r.eventi.every((e, i) => !i || e.t >= r.eventi[i - 1].t) && r.circuiti[0].slot.length === 2 && r.app === '5.5.0' && r.finita, 'tempi in ordine, circuito e versione');
    const dur = await p.evaluate(async b => { const x = Uint8Array.from(atob(b), c => c.charCodeAt(0)), a = new AudioContext(), d = await a.decodeAudioData(x.buffer); let m = 0; for (const v of d.getChannelData(0)) m = Math.max(m, Math.abs(v)); return [d.duration, m]; }, execFileSync('python3', ['-c', 'import zipfile,sys,base64;z=zipfile.ZipFile(sys.argv[1]);sys.stdout.write(base64.b64encode(z.read("audio.webm")).decode())', f1], { maxBuffer: 1 << 26 }).toString());
    ok(Math.abs(dur[0] - r.durata) < 0.6 && dur[1] > 0.01, `l'audio si riapre: ${dur[0].toFixed(1)} s, il report dice ${r.durata} s`);

    /* fine della sessione */
    await p.click('.runh .regb'); await p.waitForFunction(() => REG.ora); await p.waitForTimeout(1500); await p.evaluate(() => closeSession()); await p.waitForFunction(() => !REG.ora && document.querySelector('#toast button'), null, { timeout: 6000 });
    ok((await p.evaluate(async () => (await regTutte()).length)) === 2, 'chiusa la sessione, la registrazione si ferma da sola e resta');
    /* app chiusa a metà */
    await circuito(p, IDS); await p.waitForTimeout(300); await p.click('.runh .regb'); await p.waitForFunction(() => REG.ora); await p.waitForTimeout(11500); await p.reload(); await p.waitForTimeout(500);
    await p.evaluate(() => { openImp.add('registra'); location.hash = '#settings'; }); await p.waitForSelector('.regv'); ok(await p.locator('.regv').count() === 3 && (await p.textContent('.regv')).includes('interrotta'), 'app chiusa mentre registra: resta l\'audio fino all\'ultimo pezzo'); await p.locator('#imp-registra').scrollIntoViewIfNeeded(); await foto('v550-impostazioni.png');
    const [d2] = await Promise.all([p.waitForEvent('download'), p.click('.regv [data-act=regsalva]')]); await d2.saveAs(T + '/due.zip'); const z2 = apriZip(T + '/due.zip'); ok(z2.audio > 1000 && z2.report.eventi.length >= 1, 'e si salva in un file');
    await p.click('.regv [data-act=regelimina]'); await p.click('#ask-ok'); await p.waitForTimeout(600); ok(await p.locator('.regv').count() === 2 && await p.evaluate(async () => (await regOp('pezzi', 'readonly', s => s.getAllKeys())).every(k => !k.startsWith('undefined'))), 'si elimina, con conferma');
    await p.click('[data-act=regmostra][data-v="0"]'); await p.evaluate(() => { location.hash = '#run'; }); await p.waitForTimeout(400); ok(await p.locator('.regb').count() === 0, 'nascosto dalle Impostazioni, il tasto sparisce dal circuito');
    ok(await p.evaluate(() => !JSON.stringify(datiBackup()).includes('audio/webm')), 'le registrazioni non entrano nel backup');

    /* app Android: file scritto a pezzi dall'involucro */
    const c2 = await bw.newContext({ viewport: { width: 800, height: 1280 } });
    await c2.addInitScript(() => { const P = window.__pezzi = []; window.AndroidApp = { keepScreenOn() { }, captureKeys() { }, fullscreen() { }, copy() { }, version: () => '2.2.0', hasMic: () => true, dispositivo: () => 'tablet|Prova', googleDisponibile: () => false, fileApri: n => { window.__nome = n; setTimeout(() => window.onAndroidFile(true), 50); }, fileScrivi: b => { P.push(b); return !window.__pieno; }, fileChiudi: () => { window.__chiuso = true; return true; } }; });
    const q = await pagina(c2); await circuito(q, IDS); await q.waitForTimeout(300); await q.click('.runh .regb'); await q.waitForFunction(() => REG.ora); await q.waitForTimeout(2500); await q.click('.runh .regb'); await q.click('#toast button'); await q.waitForFunction(() => window.__chiuso, null, { timeout: 8000 });
    fs.writeFileSync(T + '/tre.zip', Buffer.concat((await q.evaluate(() => window.__pezzi)).map(b => Buffer.from(b, 'base64')))); const z3 = apriZip(T + '/tre.zip'); ok(z3.audio === z3.report.byte && z3.report.dispositivo === 'tablet|Prova', 'Android: stesso zip, scritto a pezzi');
    await q.waitForTimeout(300); await q.evaluate(async () => { window.__pieno = true; await regSalva((await regTutte())[0].id); }); ok((await q.textContent('#toast')).includes('non salvato'), 'Android: se la scrittura non riesce lo dice');
  } catch (e) { fails++; console.log('FAIL ' + (e.stack || e)); }
  ok(!errs.length, 'nessun errore JavaScript ' + errs.slice(0, 3).join(' | ')); await bw.close(); fs.rmSync(T, { recursive: true, force: true });
  console.log(fails ? fails + ' FALLITI' : 'TUTTO OK'); process.exitCode = fails ? 1 : 0;
})();
