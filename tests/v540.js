/* 5.4.0: spartito nei circuiti (65-spartito.js, SPEC § 29), con pagine disegnate e un microfono finto che suona e ripete un frammento.
   Uso: python3 tests/girapagine/genera_audio.py /tmp/gp_audio && node tests/v540.js /tmp/gp_audio [cartella schermate] */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const AUD = path.resolve(process.argv[2] || '/tmp/gp_audio'), shots = process.argv[3] || null, ROOT = path.resolve(__dirname, '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'v540-')).replace(/\\/g, '/');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

/* ---------- pagine finte: 3 pagine, 4 battute l'una, 2 per rigo, con le note del brano «corto» ---------- */
const ctx = {}; vm.createContext(ctx);
vm.runInContext(['61-girapagine-rete', '62-girapagine-motore'].map(f => fs.readFileSync(ROOT + '/src/js/' + f + '.js', 'utf8')).join('\n') + ';this.GPM = GPM;', ctx);
const P = ctx.GPM.leggiMusicXML(fs.readFileSync(AUD + '/corto.musicxml', 'utf8'));
const pagDi = i => { let p = 0; while (p + 1 < P.pagine.length && P.pagine[p + 1] <= i) p++; return p; };
const Y = r => [(500 + r * 600) / 1754, (800 + r * 600) / 1754];
P.geo = P.misure.map((_, i) => { const j = i - P.pagine[pagDi(i)], [a, b] = Y(j >> 1); return [pagDi(i), a, b, j % 2 ? 0.5 : 0.08, j % 2 ? 0.92 : 0.5]; });
const s = [], b = P.geo.map((g, i) => { if (!s.length || s[s.length - 1][0] !== g[0] || s[s.length - 1][1] !== g[1]) s.push([g[0], g[1], g[2]]); return [s.length - 1, g[3], g[4], P.misure[i]]; });
const BR = ['scriabin9-1', 'rach23-6'], L = {};
fs.mkdirSync(T + '/pag');
execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw
for i in range(3):
    im = Image.new('L', (1240, 1754), 255); d = ImageDraw.Draw(im)
    for s in range(2):
        for r in range(2):
            for l in range(5): d.line((100, 530 + s * 600 + r * 140 + l * 14, 1140, 530 + s * 600 + r * 140 + l * 14), fill=0, width=2)
    d.text((560, 80), 'Pagina %d' % (i + 1), fill=0)
    im.save('${T}/pag/p%03d.webp' % (i + 1), 'WEBP')
`]);
for (const x of BR) {
  fs.mkdirSync(`${T}/leggio/${x}`, { recursive: true }); fs.readdirSync(T + '/pag').forEach(f => fs.copyFileSync(`${T}/pag/${f}`, `${T}/leggio/${x}/${f}`));
  fs.writeFileSync(`${T}/leggio/${x}/note.js`, `window.LEGGIO_NOTE=window.LEGGIO_NOTE||{};window.LEGGIO_NOTE[${JSON.stringify(x)}]=${JSON.stringify(ctx.GPM.compatta(P))};`);
  L[x] = { n: 3, w: 1240, h: 1754, note: true, bat: { s, b } };
}
fs.writeFileSync(T + '/leggio/leggio.json', JSON.stringify(L));
execFileSync('python3', [ROOT + '/src/build.py', ROOT + '/data/catalogo.json', T + '/docs', '', T + '/leggio']);
const U = pathToFileURL(T + '/docs/index.html').href;

/* ---------- microfono: spezzoni di corto.wav con silenzi in mezzo (il file ricomincia da capo quando finisce) ---------- */
const BT = JSON.parse(fs.readFileSync(AUD + '/pagine.json', 'utf8')).corto.battute.map(x => x[1]);
function microfono(nome, pezzi) {   // pezzi: [battuta da, battuta a (compresa)] oppure secondi di silenzio
  const w = fs.readFileSync(AUD + '/corto.wav'), sr = w.readUInt32LE(24), i0 = w.indexOf('data') + 8, out = [];
  for (const p of pezzi) {
    if (typeof p === 'number') { out.push(Buffer.alloc(2 * Math.round(p * sr))); continue; }
    const t0 = BT[p[0] - 1] - 0.05, t1 = p[1] < BT.length ? BT[p[1]] - 0.05 : BT[BT.length - 1] + 2.2, x = Buffer.from(w.subarray(i0 + 2 * Math.round(t0 * sr), i0 + 2 * Math.round(t1 * sr))), n = x.length / 2, nf = Math.round(0.03 * sr);
    for (let i = 0; i < nf; i++) { x.writeInt16LE(Math.round(x.readInt16LE(2 * i) * i / nf), 2 * i); const k = 2 * (n - 1 - i); x.writeInt16LE(Math.round(x.readInt16LE(k) * i / nf), k); }
    out.push(x);
  }
  const d = Buffer.concat(out), h = Buffer.from(w.subarray(0, 44)); h.writeUInt32LE(36 + d.length, 4); h.writeUInt32LE(16, 16); h.write('data', 36); h.writeUInt32LE(d.length, 40);
  fs.writeFileSync(`${T}/${nome}.wav`, Buffer.concat([h, d])); return `${T}/${nome}.wav`;
}
const errs = [], aperti = [];
async function browser(wav) { const x = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'].concat(wav ? [`--use-file-for-fake-audio-capture=${wav}`] : []) }); aperti.push(x); return x; }
async function nuova(bw, vp, pref) {
  const p = await (await bw.newContext({ viewport: vp || { width: 800, height: 1280 }, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 })).newPage();
  p.on('pageerror', e => errs.push(String(e.stack || e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
  await p.goto(U); await p.waitForTimeout(250);
  await p.evaluate(x => { D.impostazioni.visto_versione = APP_VERSION; if (x) D.leggio = { tempi: {}, pref: x }; save(); }, pref || null);
  p.circuito = (ids, andate) => p.evaluate(([ids, n]) => { ids.forEach(i => setStatoFr(i, 'consolidato')); D.bozza.circuiti = [{ andate: n, slot: ids }]; startSession(); }, [ids, andate || 2]);
  p.apri = async () => { await p.click('.spb'); await p.waitForFunction(() => location.hash === '#spartito' && !!document.querySelector('.lgslot') && [...document.querySelectorAll('#lg-pag img')].every(i => i.complete), null, { timeout: 8000 }); await p.waitForTimeout(350); };
  p.stato = () => p.evaluate(() => ({ h: location.hash, id: LG && LG.id, p: LG && LG.p, sopra: LG && LG.sopra, seg: document.querySelectorAll('.lgseg:not(.ctx)').length, ctx: document.querySelectorAll('.lgseg.ctx').length, bb: (document.querySelector('.lsinfo b') || {}).textContent, log: D.sessione_aperta ? D.sessione_aperta.log.length : null, pos: D.sessione_aperta && D.sessione_aperta.pos, corre: !!(D.sessione_aperta && D.sessione_aperta.timer.since) }));
  p.fatto = async () => { await p.waitForTimeout(720); await p.click('.lsfatto'); await p.waitForTimeout(350); };   // il doppio tocco è ignorato per 0,7 s
  p.voto = async st => { await p.click(`#sheet.on [data-sk="${st}"]`); await p.waitForTimeout(350); };
  p.foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n) }); };
  return p;
}

async function schermate() {
  const bw = await browser(), p = await nuova(bw);
  /* ---------- battute scritte in ogni forma, e tutti i frammenti del catalogo sulla mappa vera ---------- */
  const el = await p.evaluate(() => ['24-31', '57', '1, 3, 5', '1-3, 9', '12–14', '', 'coda', '9-7'].map(x => battuteElenco(x).join()));
  ok(JSON.stringify(el) === JSON.stringify(['24,25,26,27,28,29,30,31', '57', '1,3,5', '1,2,3,9', '12,13,14', '', '', '7,8,9']), 'battute: «24-31», «57», «1, 3, 5», miste, vuote');
  const mappa = await p.evaluate(vera => {
    const tengo = Object.assign({}, LEGGIO), out = { n: 0, senza: [], male: [], due: 0, sparsi: 0 };
    for (const k in vera) LEGGIO[k] = vera[k];
    C.frammenti.forEach(f => { if (!LEGGIO[f.brano]) return; out.n++; const F = lgFrammento({ brano: f.brano, battute: f.battute, titolo: f.titolo }); if (!F) { out.senza.push(f.id); return; }
      if (F.b.length !== battuteElenco(f.battute).length || F.ult < F.p || F.ult >= LEGGIO[f.brano].n || !F.q || !(F.q[1] > F.q[0])) out.male.push(f.id); if (F.ult > F.p) out.due++; });
    for (const k in LEGGIO) delete LEGGIO[k]; Object.assign(LEGGIO, tengo); return out;
  }, JSON.parse(fs.readFileSync(ROOT + '/data/leggio_battute.json', 'utf8')));
  ok(mappa.n > 300 && !mappa.senza.length && !mappa.male.length, `mappa vera: ${mappa.n} frammenti trovati sulle pagine, ${mappa.due} su più pagine ${[...mappa.senza, ...mappa.male].slice(0, 5)}`);

  /* ---------- dallo slot allo spartito e avanti senza uscire ---------- */
  await p.circuito(['scriabin9-1-5-8', 'rach23-6-1-7', await p.evaluate(() => inOrdine('op111')[3].id), 'scriabin9-1-9-12']); await p.waitForTimeout(300);
  ok(await p.locator('.runh .spb').count() === 1, 'nello slot c\'è il tasto «Spartito»');
  await p.waitForTimeout(1200); await p.apri(); let x = await p.stato();
  ok(x.id === 'b:scriabin9-1' && x.p === 1 && x.bb === 'bb. 5-8', 'si apre la pagina del frammento (bb. 5-8: pagina 2), non la prima');
  ok(x.seg === 2 && x.ctx === 0, 'battute del frammento segnate, un riquadro per rigo; alla Rep 1 del test niente contesto');
  const t0 = await p.textContent('#t-sess'); await p.waitForTimeout(2100); const t1 = await p.textContent('#t-sess');
  ok(t0 !== t1 && x.corre, `il cronometro continua (${t0} → ${t1})`); await p.foto('v540-slot.png');
  const g = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), i = r('#lg-pag img'); return { s: r('.lgslot').bottom, p: r('#lg-pag').top, f: r('#lg-pag').bottom, b: r('#lg-bar').top, i: [i.top, i.bottom] }; });
  ok(g.p >= g.s - 1 && g.f <= g.b + 1, `la striscia e la barra non coprono la pagina (${Math.round(g.f)} / ${Math.round(g.b)})`);
  await p.fatto(); ok(await p.locator('#sheet.on [data-sk]').count() === 5, '«Fatto» alla Rep 1: chiede il voto sopra lo spartito');
  await p.keyboard.press('ArrowRight'); ok((await p.stato()).p === 1, 'col foglio del voto aperto il pedale non gira la pagina');
  await p.voto('quasi'); x = await p.stato();
  ok(x.h === '#spartito' && x.p === 1 && x.pos.r === 2 && x.pos.s === 0, 'dato il voto resta sullo spartito, stesso slot'); ok((await p.textContent('.lsfatto')).startsWith('Fatto, 4 su 4'), 'il tasto dice «Fatto, 4 su 4»');
  await p.fatto(); await p.waitForTimeout(300); x = await p.stato();
  ok(x.h === '#spartito' && x.log === 1 && x.id === 'b:rach23-6' && x.p === 0 && x.bb === 'bb. 1-7', 'slot chiuso: compare il frammento dopo, di un altro brano, senza uscire');
  ok(x.sopra === false && x.seg === 2, 'frammento su due pagine che comincia dal primo rigo: si vede la prima pagina');
  await p.click('#lg-dx'); await p.waitForTimeout(250); x = await p.stato(); ok(x.p === 1 && x.seg === 2, 'un tocco a destra: la seconda pagina del frammento, con le sue battute segnate');
  await p.fatto(); await p.voto('lento'); ok((await p.stato()).p === 1, 'dopo il voto la pagina resta quella che stavi guardando');
  await p.fatto(); x = await p.stato();
  ok(x.h === '#spartito' && x.log === 2 && x.id === null && (await p.textContent('#lg')).includes('non ha le pagine'), 'frammento di un brano senza pagine: lo dice, e la striscia resta');
  await p.fatto(); await p.voto('quasi'); await p.fatto(); await p.waitForTimeout(300); x = await p.stato();
  ok(x.id === 'b:scriabin9-1' && x.p === 2 && x.log === 3, 'poi di nuovo un brano con le pagine: bb. 9-12, pagina 3');
  await p.click('.lstempo'); await p.waitForTimeout(300); ok(!(await p.stato()).corre && (await p.textContent('.lstempo')).includes('in pausa') && (await p.stato()).p === 2, 'tocco sul tempo: cronometro in pausa, la pagina non cambia');
  await p.click('.lstempo'); await p.waitForTimeout(300); ok((await p.stato()).corre, 'e riparte');
  await p.fatto(); await p.voto('quasi'); await p.fatto(); await p.waitForTimeout(300); x = await p.stato();
  ok(x.pos.a === 2 && x.pos.s === 0 && x.p === 1, 'andata 2: di nuovo il primo frammento, alla sua pagina');
  ok((await p.textContent('.lsinfo')).includes('in contesto'), 'dalla seconda volta: «in contesto»');
  /* opzioni: slot precedente, salta, drop-out */
  await p.click('#lg-opz'); await p.waitForTimeout(300); ok(await p.locator('#sheet [data-act="skipslot"]').count() === 1 && await p.locator('#sheet [data-act="dropnow"]').count() === 1 && await p.locator('#sheet [data-act="repback"]').count() === 1, 'nelle opzioni: slot precedente, salta, drop-out');
  await p.click('#sheet [data-act="skipslot"]'); await p.waitForTimeout(300); await p.click('#ask-ok'); await p.waitForTimeout(500); x = await p.stato(); ok(x.h === '#spartito' && x.pos.s === 1 && x.id === 'b:rach23-6', '«Salta slot»: va al frammento dopo, sempre sullo spartito');
  await p.click('#lg-dx'); await p.waitForTimeout(250); ok((await p.stato()).ctx === 1, 'Rep in contesto (bb. 1-7): segnata più chiara anche la battuta 8'); await p.foto('v540-contesto.png');
  await p.click('#lg-opz'); await p.waitForTimeout(300); await p.click('#sheet [data-act="repback"]'); await p.waitForTimeout(500); x = await p.stato(); ok(x.pos.s === 0 && x.id === 'b:scriabin9-1', '«Slot precedente»: torna indietro');
  /* tasto Indietro del telefono */
  await p.goBack(); await p.waitForTimeout(400); ok((await p.stato()).h === '#run' && await p.evaluate(() => !LG), 'Indietro: torna alla sessione, spartito chiuso');
  await p.apri(); await p.click('.lgslot [data-act="back"]'); await p.waitForTimeout(400); ok((await p.stato()).h === '#run', 'anche dal tasto ‹');
  /* il gira pagine normale non cambia */
  await p.evaluate(() => { location.hash = '#suona/' + encodeURIComponent('b:scriabin9-1'); }); await p.waitForTimeout(500);
  ok(await p.evaluate(() => LG.p === 0 && !LG.slot && !LG.fr && !document.querySelector('.lgslot,.lgseg') && !!document.querySelector('#lg-esci') && !!document.querySelector('#lg-ses')), 'il gira pagine aperto dalla sua sezione resta com\'era: prima pagina, niente striscia né battute segnate');
  /* fine della sessione dallo spartito */
  const q = await nuova(bw, { width: 390, height: 800 }); await q.circuito(['scriabin9-1-1-4'], 1); await q.waitForTimeout(200); await q.apri();
  await q.fatto(); await q.voto('pronto'); await q.fatto(); await q.waitForTimeout(500);
  ok((await q.evaluate(() => location.hash)).startsWith('#summary/') && await q.evaluate(() => !LG && !D.sessione_aperta && D.sessioni.length === 1), 'ultimo slot: sessione salvata e riepilogo');
  await q.goBack(); await q.waitForTimeout(400); ok(await q.evaluate(() => ['', '#home'].includes(location.hash)), 'da lì Indietro va alla home');
  /* circuito libero, guida Rep per Rep, frammento a cavallo di due pagine da metà pagina */
  await q.evaluate(() => { D.bozza.circuiti_lib = [{ andate: 1, slot: [{ brano: 'scriabin9-1', battute: '3-6' }, { brano: 'scriabin9-1', battute: '' }, { brano: 'scriabin9-1', battute: '1, 11' }] }]; startSession('libero'); }); await q.waitForTimeout(300); await q.apri(); let y = await q.stato();
  ok(y.p === 0 && y.sopra === true && y.seg === 2, 'circuito libero, bb. 3-6 (dall\'ultimo rigo di pagina 1): le due pagine si leggono insieme, tutte e due segnate'); await q.foto('v540-duepagine.png');
  await q.fatto(); y = await q.stato(); ok(y.h === '#spartito' && y.seg === 0 && y.log === 1, 'slot libero senza battute: lo spartito si apre, niente segnato');
  await q.fatto(); y = await q.stato(); ok(y.seg === 1, 'battute lontane («1, 11»): nessun errore'); ok(await q.evaluate(() => LG.fr.q === null), 'e il motore non le prende per un tratto di fila');
  const r = await nuova(bw, { width: 1280, height: 800 }); await r.evaluate(() => { D.impostazioni.rep_per_rep = true; }); await r.circuito(['rach23-6-1-7'], 1); await r.waitForTimeout(200); await r.apri(); y = await r.stato();
  ok(y.seg === 4 && await r.locator('.lgdue img').count() === 2, 'tablet in orizzontale: due pagine affiancate, tutto il frammento segnato'); await r.foto('v540-orizzontale.png');
  const o = await r.evaluate(() => { const i = [...document.querySelectorAll('.lgdue img')].map(e => e.getBoundingClientRect()), b = document.querySelector('#lg-bar').getBoundingClientRect(); return i.every(q => q.bottom <= innerHeight + 1 && q.top >= b.bottom - 1); });
  ok(o, 'in orizzontale la pagina è intera e nessun comando la copre');
  ok((await r.textContent('.lsfatto')).startsWith('Fatto Rep 1'), 'guida Rep per Rep: «Fatto Rep 1»'); await r.fatto(); await r.voto('quasi'); await r.click('#r1ok').catch(() => { }); await r.waitForTimeout(400);
  for (const k of [2, 3, 4]) { ok((await r.textContent('.lsfatto')).startsWith('Fatto Rep ' + k), 'Rep ' + k); await r.fatto(); if (await r.locator('#sheet.on').count()) { await r.locator('#sheet.on .btn.primary').first().click(); await r.waitForTimeout(300); } }
  ok((await r.evaluate(() => location.hash)).startsWith('#summary/'), 'Rep 4: fine');
}

/* ---------- ascolto: il frammento si ripete e il motore se ne accorge da solo ---------- */
async function ripete(nome, wav, fid, sec, controlli) {
  const p = await nuova(await browser(wav)); await p.circuito([fid, 'scriabin9-1-9-12'], 1); await p.waitForTimeout(200); await p.apri();
  await p.click('#lg-ascolta'); await p.waitForFunction(() => LG.A && LG.A.ins, null, { timeout: 8000 });
  ok(await p.evaluate(() => !!LG.A.ins.zona), nome + ': acceso l\'ascolto, il motore sa il frammento');
  const v = [], t0 = Date.now(); while (Date.now() - t0 < sec * 1000) { v.push(await p.evaluate(() => { const A = LG.A; return { m: A.ins.modo, p: LG.p, sopra: LG.sopra, rip: A.ins.riprese, b: A.ins.modo === 'segue' ? lgNumero(A) : null, vis: A.vis, muto: A.muto, cur: !document.getElementById('lg-cur').hidden }; })); await p.waitForTimeout(120); }
  await controlli(p, v); return p;
}
async function ascolto1() {
  const p = await ripete('bb. 5-8', microfono('a', [1.5, [5, 8], 2, [5, 6], 2, [5, 8], 2.5]), 'scriabin9-1-5-8', 34, async (p, v) => {
    const s = v.filter(x => x.b != null); ok(v.findIndex(x => x.m === 'segue') * 0.13 < 7, 'si aggancia nei primi secondi'); ok(s.length > 100 && s.every(x => x.b >= 3 && x.b <= 10), 'segue dentro il frammento (e al massimo due battute intorno)');
    ok(v[v.length - 1].rip >= 2, `si accorge da solo delle ripetizioni, senza toccare niente (${v[v.length - 1].rip})`); ok(v.every(x => x.p === 1), 'la pagina resta quella del frammento'); ok(s.filter(x => x.cur).length > 0.9 * s.length, 'cursore visibile');
  });
  await p.mouse.click(400, 600); await p.fatto(); ok(await p.evaluate(() => LG.ascolto && !!LG.A.ins.zona), 'voto: l\'ascolto resta acceso'); await p.voto('quasi'); const z = await p.evaluate(() => LG.A.ins.zona.join()); await p.fatto(); await p.waitForTimeout(400);
  ok(await p.evaluate(z => LG.ascolto && LG.A.ins.zona && LG.A.ins.zona.join() !== z && LG.p === 2 && LG.A.ins.modo === 'cerca', z), 'frammento dopo: ascolto ancora acceso, il motore cerca nel frammento nuovo');
}
async function ascolto2() {
  const p = await ripete('bb. 1-7 su due pagine', microfono('b', [1, [1, 7], 2.5, [1, 7], 2.5]), 'rach23-6-1-7', 31, async (p, v) => {
    const pg = v.map(x => x.p).filter((x, i, a) => !i || x !== a[i - 1]); console.log('      pagine:', pg.join(' → '), ' riprese:', v[v.length - 1].rip);
    ok(pg.join().startsWith('0,1,0'), 'gira alla seconda pagina e, quando ricominci, torna da sola alla prima'); ok(v[v.length - 1].rip >= 1, 'ripresa riconosciuta');
  });
  // passando a un frammento di un altro brano il microfono si riaccende da solo
  await p.mouse.click(400, 600); await p.fatto(); await p.voto('quasi'); await p.fatto(); await p.waitForFunction(() => LG && LG.id === 'b:scriabin9-1' && LG.ascolto && LG.A && LG.A.ins && LG.A.ins.zona, null, { timeout: 8000 }).then(() => ok(true, 'frammento di un altro brano: l\'ascolto si riaccende da solo'), () => ok(false, 'frammento di un altro brano: l\'ascolto si riaccende da solo'));
  await p.click('#lg-ascolta').catch(() => { }); await p.waitForTimeout(300);
  /* gira pagine normale con lo stesso microfono: nessun frammento */
  await p.goBack(); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = '#suona/' + encodeURIComponent('b:rach23-6'); }); await p.waitForTimeout(500); await p.click('#lg-ascolta'); await p.waitForFunction(() => LG.A && LG.A.ins, null, { timeout: 8000 });
  ok(await p.evaluate(() => !LG.A.ins.zona && LG.A.ins.riprese === 0), 'gira pagine normale: il motore non ha nessun frammento');
}
/* ---------- errori trovati dalle prove del 25/12: non devono tornare ---------- */
async function correzioni() {
  const bw = await browser(), p = await nuova(bw, null, { ascolto: 'sempre' });
  await p.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__mic = 0; navigator.mediaDevices.getUserMedia = c => { window.__mic++; return window.__nega ? Promise.reject(new Error('no')) : g(c); }; });
  const mic = () => p.evaluate(() => [window.__mic, !!LG.ascolto].join());
  await p.circuito(['scriabin9-1-5-8', 'rach23-6-1-7', 'scriabin9-1-9-12']); await p.waitForTimeout(200); await p.apri(); await p.waitForFunction(() => LG.ascolto, null, { timeout: 8000 });
  await p.click('#lg-ascolta'); await p.waitForTimeout(200); await p.click('.lstempo'); await p.waitForTimeout(400); await p.click('.lstempo'); await p.waitForTimeout(400); ok(await mic() === '1,false', '«Sempre»: dopo «Ferma», pausa e ripresa non riaccendono il microfono');
  await p.fatto(); await p.voto('quasi'); await p.fatto(); await p.waitForTimeout(500); ok(await mic() === '1,false' && (await p.stato()).id === 'b:rach23-6', 'e nemmeno il frammento dopo, di un altro brano');
  await p.click('.lgslot [data-act="back"]'); await p.waitForTimeout(400); await p.apri(); await p.waitForFunction(() => LG.ascolto, null, { timeout: 8000 }).catch(() => { }); ok(await mic() === '2,true', 'riaprendo lo spartito si riaccende');
  await p.click('.lgslot [data-act="back"]'); await p.waitForTimeout(400); await p.evaluate(() => { window.__nega = true; }); await p.apri(); for (let i = 0; i < 4; i++) { await p.click('.lstempo'); await p.waitForTimeout(250); } ok(await mic() === '3,false', 'permesso negato: lo chiede una volta sola');
  /* doppio tocco su «Fatto»: il foglio del voto resta aperto */
  await p.waitForTimeout(800); const f = await p.evaluate(() => { const r = document.querySelector('.lsfatto').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.touchscreen.tap(...f); await p.waitForTimeout(150); await p.touchscreen.tap(...f); await p.waitForTimeout(400); ok(await p.locator('#sheet.on [data-sk]').count() === 5, 'doppio tocco su «Fatto»: il foglio del voto resta aperto');
  await p.touchscreen.tap(...f); await p.waitForTimeout(400); ok(await p.locator('#sheet.on').count() === 0, 'un tocco fuori, dopo, lo chiude');
  /* schermo acceso tornando alla sessione */
  const seq = await p.evaluate(async () => { const v = [], a = requestWake, b = releaseWake; requestWake = () => { v.push(1); return a(); }; releaseWake = () => { v.push(0); return b(); }; if (!D.sessione_aperta.timer.since) ACT.pause(); v.length = 0; location.hash = '#run'; await new Promise(r => setTimeout(r, 400)); requestWake = a; releaseWake = b; return v; });
  ok(seq.length && seq[seq.length - 1] === 1, 'tornando alla sessione lo schermo resta acceso');
  /* Nabucco: numerazione della Sinfonia o del Concertato */
  const nab = await p.evaluate(vera => { const t = LEGGIO.nabucco; LEGGIO.nabucco = vera; const q = (id, battute, titolo) => { const F = lgFrammento({ brano: 'nabucco', id, battute, titolo }); return F ? F.p : null; }, r = [q('nabucco-concertato-13-23', '13-23', 'Abigaille'), q('', '13-23', 'Concertato'), q('nabucco-sinfonia-1-16', '1-16', ''), q('', '13-23', ''), q('', '204-215', '')]; if (t) LEGGIO.nabucco = t; else delete LEGGIO.nabucco; return r; }, JSON.parse(fs.readFileSync(ROOT + '/data/leggio_battute.json', 'utf8')).nabucco);
  ok(nab[0] === nab[1] && nab[0] > nab[4] && nab[2] === 0 && nab[3] === null && nab[4] > 0, 'Nabucco: Concertato anche con il titolo cambiato; se la sezione non si sa, niente battute segnate ' + nab.join());
  /* mappa corretta a mano: Chopin senza l'introduzione contata, cadenza dell'op. 9 n. 2 su due righi, un numero per ogni battuta del catalogo */
  const M = JSON.parse(fs.readFileSync(ROOT + '/data/leggio_battute.json', 'utf8')), c7 = M['chopin25-7'].bat, s2 = M['scriabin9-2'].bat, primo = (m, k) => m.b.findIndex(v => v[0] === k) + 1;
  ok(c7.b.length === 68 && [1, 5, 10, 15, 19].map(k => primo(c7, k)).join() === '3,17,29,50,64', 'Chopin op. 25 n. 7: ogni rigo comincia col numero stampato (3, 17, 29, 50, 64)');
  ok(s2.b.length === 57 && s2.b[26][0] === 8 && s2.b[26][4] === 9 && c7.s[c7.b[28][0]][0] === 2 && s2.s[s2.b[27][0]][0] === 2, 'Scriabin op. 9 n. 2: la b. 27 occupa due righi, la 28 apre pagina 3');
  ok(Object.values(M).every(m => [m.bat.b, m.bat.c || []].every(V => V.every((v, i) => !v || v[1] < v[2] && (!i || !V[i - 1] || v[3] >= V[i - 1][3] && v[0] >= V[i - 1][0])))), 'mappa: battute sempre in ordine');
  /* doppio tocco sul voto: la pagina non gira; frammento a cavallo: girando e tornando le due pagine si rivedono insieme */
  const d = await nuova(bw, { width: 390, height: 800 }); await d.circuito(['scriabin9-1-5-8']); await d.waitForTimeout(200); await d.apri(); await d.fatto();
  const w = await d.evaluate(() => { const r = document.querySelector('#sheet.on [data-sk="pronto"]').getBoundingClientRect(); return [Math.min(r.right - 6, 380), r.y + r.height / 2]; });
  await d.touchscreen.tap(...w); await d.waitForTimeout(150); await d.touchscreen.tap(...w); await d.waitForTimeout(400); ok((await d.stato()).p === 1 && await d.evaluate(() => D.sessione_aperta.pos.r) === 2, 'doppio tocco sul voto: la pagina non gira');
  const tb = await d.evaluate(() => { toast('x'); const t = document.querySelector('#toast').getBoundingClientRect(), g = document.querySelector('#lg-pag').getBoundingClientRect(); return t.top >= g.bottom; }); ok(tb, 'i messaggi non coprono la pagina');
  await d.evaluate(() => { D.sessione_aperta = null; D.bozza.circuiti_lib = [{ andate: 1, slot: [{ brano: 'scriabin9-1', battute: '3-6' }] }]; startSession('libero'); }); await d.waitForTimeout(400); await d.apri(); await d.waitForTimeout(500);
  await d.click('#lg-dx'); await d.waitForTimeout(500); const d1 = await d.stato(); await d.click('#lg-sx'); await d.waitForTimeout(300); const d2 = await d.stato(); ok(d1.p === 1 && !d1.sopra && d2.p === 0 && d2.sopra === true, 'frammento a cavallo: avanti e indietro, le due pagine tornano insieme');
  /* tablet in orizzontale: non gira a metà di un frammento che si vede già tutto */
  const o = await nuova(bw, { width: 1280, height: 800 }); await o.circuito(['rach23-6-1-7'], 1); await o.waitForTimeout(200); await o.apri();
  const giri = await o.evaluate(() => { const X = GPM.rifDaNote(LG.rif.P, 23.4, {}), nRif = X.frames.length, zona = [X.fDi(LG.fr.q[0]), X.fDi(LG.fr.q[1])], ins = { modo: 'segue', pos: 0, tempo: 1, riprese: 0, zona, punto: 0 }, A = { ins, E: { fps: 23.4 }, giri: X.giri, nRif, muti: 0, fDi: X.fDi }; LG.A = A; LG.modo = 'segue'; let g = null;
    for (let k = Math.round(zona[0]); k < nRif; k++) { ins.pos = ins.punto = k; lgAuto(A); if (LG.p !== 0) { g = k; break; } } LG.A = null; return { g, fine: zona[1], due: lgDue(), n: nRif }; });
  ok(giri.due && (giri.g === null || giri.g >= giri.fine), `due pagine affiancate: durante il frammento la pagina non gira (${giri.g} / fine ${Math.round(giri.fine)})`);
}
(async () => {
  try { await Promise.all([schermate(), ascolto1(), ascolto2(), correzioni()]); } catch (e) { ok(false, 'interrotto: ' + (e.stack || e)); }
  ok(!errs.length, 'nessun errore JavaScript ' + errs.join(' | '));
  await Promise.all(aperti.map(x => x.close())); fs.rmSync(T, { recursive: true, force: true });
  console.log(fails ? `${fails} prove fallite` : 'TUTTO OK'); process.exitCode = fails ? 1 : 0;
})();
