/* 5.2.0: sincronizzazione tra telefono e tablet e backup su Google Drive (66-sync.js, 12-unione.js, SPEC § 27).
   Due pagine (un «telefono» e un «tablet») con un involucro Android finto: AndroidApp.drive passa le richieste a un
   Drive finto tenuto qui in Node, condiviso dalle due pagine. Uso: node tests/v520.js [cartella schermate] */
const { chromium } = require('playwright');
const path = require('path');
const U = 'file://' + path.resolve(__dirname, '../docs/index.html');
const shots = process.argv[2] || null;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const uguali = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a) + ' invece di ' + JSON.stringify(b)));

/* ---------- Drive finto: file con id, nome, genitori, versione, contenuto, cestino ---------- */
const DRIVE = { files: new Map(), n: 0, giu: false, log: [], permesso: true };
function rispondi(metodo, url, intest, corpo) {
  DRIVE.log.push(metodo + ' ' + url.replace('https://www.googleapis.com/', ''));
  if (DRIVE.giu) return { stato: 0, testo: 'rete assente' };
  if (!DRIVE.permesso) return { stato: 401, testo: 'serve_accesso' };
  const u = new URL(url), p = u.pathname, q = u.searchParams, J = x => ({ stato: 200, testo: JSON.stringify(x) });
  const nuovo = (meta, contenuto) => { const id = 'f' + (++DRIVE.n); const f = { id, name: meta.name, mimeType: meta.mimeType, parents: meta.parents || [], version: 1, trashed: false, contenuto, creato: DRIVE.n }; DRIVE.files.set(id, f); return f; };
  if (p === '/drive/v3/about') return J({ user: { emailAddress: 'prova@example.com' } });
  if (p === '/drive/v3/files' && metodo === 'GET') {
    const filtro = q.get('q'); let l = [...DRIVE.files.values()];
    const nome = /name='([^']*)'/.exec(filtro), contiene = /name contains '([^']*)'/.exec(filtro), padre = /'([^']*)' in parents/.exec(filtro), mime = /mimeType='([^']*)'/.exec(filtro);
    if (/trashed=false/.test(filtro)) l = l.filter(f => !f.trashed);
    if (nome) l = l.filter(f => f.name === nome[1]);
    if (contiene) l = l.filter(f => f.name.includes(contiene[1]));
    if (padre) l = l.filter(f => f.parents.includes(padre[1]));
    if (mime) l = l.filter(f => f.mimeType === mime[1]);
    return J({ files: l.sort((a, b) => a.creato - b.creato).map(f => ({ id: f.id, name: f.name, version: String(f.version) })) });
  }
  if (p === '/drive/v3/files' && metodo === 'POST') { const f = nuovo(JSON.parse(corpo), null); return J({ id: f.id }); }
  if (p === '/upload/drive/v3/files' && metodo === 'POST') {
    const conf = /boundary=(.*)$/.exec(intest['Content-Type'])[1], parti = corpo.split('--' + conf).slice(1, 3).map(s => s.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
    const f = nuovo(JSON.parse(parti[0]), parti[1]); return J({ id: f.id, version: String(f.version) });
  }
  const m = /^\/(upload\/)?drive\/v3\/files\/([^/]+)$/.exec(p);
  if (m) {
    const f = DRIVE.files.get(m[2]); if (!f) return { stato: 404, testo: 'not found' };
    if (metodo === 'GET' && q.get('alt') === 'media') return { stato: 200, testo: f.contenuto };
    if (metodo === 'GET') return J({ id: f.id, version: String(f.version), trashed: f.trashed });
    if (metodo === 'PATCH' && m[1]) { f.contenuto = corpo; f.version++; return J({ id: f.id, version: String(f.version) }); }
    if (metodo === 'PATCH') { Object.assign(f, JSON.parse(corpo)); f.version++; return J({ id: f.id }); }
  }
  return { stato: 400, testo: 'richiesta non prevista ' + metodo + ' ' + url };
}
const fileSync = () => [...DRIVE.files.values()].find(f => f.name === 'sincronizzazione (non toccare).json' && !f.trashed);
const datiSuDrive = () => JSON.parse(fileSync().contenuto);

(async () => {
  const b = await chromium.launch(), errs = [];
  /* un dispositivo: tipo 'telefono' o 'tablet'; android=false = browser senza involucro */
  const dispositivo = async (tipo, raw, android = true) => {
    const ctx = await b.newContext({ viewport: tipo === 'tablet' ? { width: 800, height: 1100 } : { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 });
    if (android) {
      await ctx.exposeFunction('__drive', (metodo, url, intest, corpo) => rispondi(metodo, url, JSON.parse(intest || '{}'), corpo));
      await ctx.addInitScript(tipo => {
        window.__accesso = { ok: true, errore: null, chiamate: 0 };
        window.AndroidApp = {
          googleDisponibile: () => true, version: () => '2.1.0', hasMic: () => true, keepScreenOn() { }, copy() { }, saveFile() { },
          dispositivo: () => tipo + '|samsung SM-' + (tipo === 'tablet' ? 'X710' : 'S921B'),
          googleAccedi(id, inter) { __accesso.chiamate++; setTimeout(() => window.onGoogle(id, __accesso.ok, __accesso.errore), 5); },
          googleDimentica() { },
          drive(id, metodo, url, intest, corpo) { window.__drive(metodo, url, intest, corpo).then(r => window.onDrive(id, r.stato, r.testo)); }
        };
      }, tipo);
    }
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(tipo + ': ' + String(e))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.clock.install({ time: new Date('2026-12-24T09:00:00') });
    if (raw) await p.addInitScript(r => { if (!localStorage.getItem('circuiti_studio_v2')) localStorage.setItem('circuiti_studio_v2', r); }, JSON.stringify(raw));
    await p.goto(U); await p.waitForTimeout(150);
    p.w = async (ms = 900) => { await p.clock.runFor(ms); await p.waitForTimeout(60); };
    p.vai = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.w(300); };
    p.tocca = async sel => { await p.click(sel); await p.w(400); };
    p.foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n), fullPage: true }); };
    /* aspetta che la sincronizzazione sia ferma (anche quella programmata dopo un salvataggio) */
    p.fermo = async () => { await p.w(1200); for (let i = 0; i < 80; i++) { await p.w(500); if (await p.evaluate(() => !syncInCorso && !SM.cambiato && attese.size === 0)) { await p.w(300); return true; } } return false; };
    p.sessione = (id, giorno, frammenti) => p.evaluate(([id, g, fs]) => { D.sessioni.push({ id, tipo: 'manuale', modo: null, data: g, inizio: g + 'T10:00:00.000Z', fine: g + 'T10:30:00.000Z', secondi_cronometro: 0, circuiti: [], log: fs.map(f => ({ frammento: f, brano: fr(f).brano, secondi: 300, voto: 8, stato: 'quasi', cieco: true })) }); save(); }, [id, giorno, frammenti]);
    p.sync = () => p.evaluate(() => JSON.stringify(datiSync(D)));
    return p;
  };

  /* dati di partenza del telefono: tre sessioni, stati, un ciclo */
  let tel = await dispositivo('telefono');
  const F = await tel.evaluate(() => inOrdine('op111').map(f => f.id).slice(0, 8));
  await tel.evaluate(F => { D.impostazioni.visto_versione = APP_VERSION; F.forEach(id => { D.stato_frammenti[id] = 'consolidato'; }); D.cicli[F[0]] = { n: 3, m: 6, dal: '2026-12-20', ora: '2026-12-20T09:00:00Z', app: APP_VERSION }; save(); }, F);
  for (const [i, g] of ['2026-12-20', '2026-12-21', '2026-12-22'].entries()) await tel.sessione('m' + i, g, F.slice(i, i + 3));

  /* ---------- 1. la scheda nelle Impostazioni ---------- */
  ok(await tel.evaluate(() => APP_VERSION) === '5.2.4', 'versione 5.2.4');
  await tel.vai('#settings');
  ok(/Collega Google Drive/.test(await tel.locator('#imp-drive').innerText()), 'Impostazioni: «Collega Google Drive» se l\'involucro lo sa fare');
  await tel.foto('v520-1-da-collegare.png');
  const web = await dispositivo('telefono', null, false); await web.vai('#settings');
  ok(/solo nell'app Android/.test(await web.locator('#imp-drive').innerText()) && !(await web.locator('[data-act=drivecollega]').count()), 'nel browser niente pulsante, solo la spiegazione');
  await web.close();

  /* ---------- 2. primo dispositivo: crea cartella, file di sincronizzazione e backup del giorno ---------- */
  await tel.tocca('[data-act=drivecollega]'); await tel.fermo();
  const cartella = [...DRIVE.files.values()].find(f => f.mimeType === 'application/vnd.google-apps.folder');
  ok(cartella && cartella.name === 'Summum Studium', 'cartella «Summum Studium» creata');
  ok(fileSync() && fileSync().parents[0] === cartella.id, 'file di sincronizzazione nella cartella');
  let su = datiSuDrive();
  ok(su.formato === 'summum-studium-sync' && su.app === '5.2.4' && su.dati.sessioni.length === 3 && /^Telefono/.test(su.nome), 'sul file: busta con versione, nome del dispositivo e le 3 sessioni');
  ok(!('sessione_aperta' in su.dati) && !('bozza' in su.dati) && !('tema' in su.dati.impostazioni), 'sessione aperta, bozza e aspetto non vanno su Drive');
  const bk = [...DRIVE.files.values()].find(f => f.name === 'summum-studium-backup-2026-12-24.json');
  ok(bk && JSON.parse(bk.contenuto).esportato && JSON.parse(bk.contenuto).sessioni.length === 3, 'backup del giorno nel formato del backup a mano (con «esportato»)');
  let t = await tel.locator('#imp-drive').innerText();
  ok(/Ultima sincronizzazione/.test(t) && /prova@example.com/.test(t) && /Sincronizza ora/.test(t), 'scheda: stato, account e «Sincronizza ora»');
  await tel.foto('v520-2-collegato.png');

  /* ---------- 3. il tablet vuoto prende i dati da Drive senza domande ---------- */
  let tab = await dispositivo('tablet');
  await tab.evaluate(() => { D.impostazioni.visto_versione = APP_VERSION; D.impostazioni.tema = 'chiaro'; save(); });
  await tab.vai('#settings'); await tab.tocca('[data-act=drivecollega]'); await tab.fermo();
  ok(await tab.evaluate(() => D.sessioni.length) === 3 && await tab.evaluate(() => D.impostazioni.tema) === 'chiaro', 'tablet: 3 sessioni da Drive, il suo tema resta chiaro');
  ok(await tab.evaluate(F => D.cicli[F[0]] && D.cicli[F[0]].n === 3 && D.stato_frammenti[F[5]] === 'consolidato', F), 'tablet: stati e cicli arrivati');
  ok(await tab.sync() === await tel.sync(), 'telefono e tablet hanno gli stessi dati');

  /* ---------- 4. ciascuno lavora per conto suo, poi si ritrovano ---------- */
  await tab.sessione('tab1', '2026-12-24', [F[6]]);                 // sessione sul tablet: parte da sola dopo il salvataggio
  await tab.fermo();
  ok(datiSuDrive().dati.sessioni.some(s => s.id === 'tab1'), 'la sessione del tablet arriva su Drive pochi secondi dopo il salvataggio');
  await tel.evaluate(F => { D.stato_frammenti[F[7]] = 'nuovo'; D.rinvii.push({ frammento: F[2], il: '2026-12-24', ora: '2026-12-24T09:30:00.000Z', giorni: 3, fino: '2026-12-27', app: APP_VERSION }); delete D.cicli[F[0]]; save(); }, F);
  await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  let r = await tel.evaluate(F => [D.sessioni.map(s => s.id), D.stato_frammenti[F[7]], D.rinvii.length, !!D.cicli[F[0]]], F);
  uguali(r, [['m0', 'm1', 'm2', 'tab1'], 'nuovo', 1, false], 'telefono: arriva la sessione del tablet, restano le sue modifiche (stato, rinvio, ciclo tolto)');
  await tab.evaluate(() => onAndroidRitorno()); await tab.fermo();
  ok(await tab.sync() === await tel.sync(), 'tablet: dopo il ritorno nell\'app ha tutto, identico al telefono');
  ok(/Dati aggiornati/.test(await tab.locator('#toast').innerText()), 'avviso «Dati aggiornati da …»');

  /* ---------- 5. vero conflitto: vince chi ha salvato per ultimo ---------- */
  await tel.evaluate(() => { D.impostazioni.retention = 0.8; save(); });
  await tel.w(2000);
  await tab.evaluate(() => { D.impostazioni.retention = 0.9; save(); });
  await tel.fermo(); await tab.fermo(); await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  uguali([await tel.evaluate(() => D.impostazioni.retention), await tab.evaluate(() => D.impostazioni.retention)], [0.9, 0.9], 'stessa impostazione cambiata sui due: resta quella salvata per ultima, su entrambi');

  /* ---------- 6. sessione aperta: resta sul dispositivo, la sincronizzazione non la tocca ---------- */
  await tel.evaluate(() => { D.sessione_aperta = { tipo: 'libera', id: 'sX', data: todayStr(), inizio: new Date().toISOString(), brani: ['op111'], corrente: 'op111', log: [], timer: { sess: 0, since: Date.now() } }; save(); });
  await tel.fermo(); await tab.evaluate(() => onAndroidRitorno()); await tab.fermo();
  ok(await tel.evaluate(() => D.sessione_aperta && D.sessione_aperta.id === 'sX') && await tab.evaluate(() => !D.sessione_aperta), 'la sessione aperta sul telefono non compare sul tablet');
  await tel.evaluate(() => { D.sessione_aperta = null; save(); }); await tel.fermo();

  /* ---------- 7. rete assente: nessun dato toccato, errore spiegato, poi riprende ---------- */
  DRIVE.giu = true;
  const prima = await tab.sync();
  await tab.sessione('tab2', '2026-12-24', [F[1]]); await tab.w(16000); await tab.w(1000);
  ok(/Nessuna connessione/.test(await tab.evaluate(() => SM.errore || '')) && await tab.evaluate(() => SM.cambiato), 'senza rete: errore chiaro, la modifica resta da inviare');
  ok(JSON.parse(await tab.sync()).sessioni.length === JSON.parse(prima).sessioni.length + 1, 'e i dati del tablet sono intatti');
  DRIVE.giu = false; await tab.evaluate(() => onAndroidRitorno()); await tab.fermo();
  ok(datiSuDrive().dati.sessioni.some(s => s.id === 'tab2') && await tab.evaluate(() => SM.errore === null), 'tornata la rete: invio riuscito, errore sparito');

  /* ---------- 8. versione più nuova sull'altro dispositivo: non si unisce ---------- */
  const fs = fileSync(), busta = JSON.parse(fs.contenuto); busta.app = '5.3.0'; busta.dati.sessioni.push({ id: 'futuro', tipo: 'manuale', data: '2026-12-24', inizio: '2026-12-24T12:00:00.000Z', log: [], circuiti: [] }); fs.contenuto = JSON.stringify(busta); fs.version++;
  await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  ok(/5\.3\.0/.test(await tel.evaluate(() => SM.errore || '')) && !(await tel.evaluate(() => D.sessioni.some(s => s.id === 'futuro'))), 'Drive con dati di una versione più nuova: avviso «aggiorna l\'app», nessuna unione');
  busta.app = '5.2.0'; busta.dati.sessioni = busta.dati.sessioni.filter(s => s.id !== 'futuro'); fs.contenuto = JSON.stringify(busta); fs.version++;
  await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  ok(await tel.evaluate(() => SM.errore === null), 'riallineata la versione, si riprende');

  /* ---------- 9. permesso scaduto: «Ricollega» ---------- */
  DRIVE.permesso = false; await tel.evaluate(() => onAndroidRitorno()); await tel.fermo(); await tel.vai('#settings');
  ok(/permesso/.test(await tel.locator('#imp-drive').innerText()) && await tel.locator('[data-act=drivericollega]').count() === 1, 'permesso scaduto: messaggio e pulsante «Ricollega»');
  DRIVE.permesso = true; await tel.tocca('[data-act=drivericollega]'); await tel.fermo();
  ok(await tel.evaluate(() => SM.errore === null), 'ricollegato');

  /* ---------- 10. backup: uno per giorno, potatura dopo 30 giorni tranne il primo del mese ---------- */
  for (const g of ['2026-10-01', '2026-11-02', '2026-11-20', '2026-11-25', '2026-12-01']) rispondi('POST', 'https://www.googleapis.com/drive/v3/files', {}, JSON.stringify({ name: 'summum-studium-backup-' + g + '.json', parents: [cartella.id] }));
  await tel.clock.setSystemTime(new Date('2026-12-26T08:00:00')); await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  const nomi = [...DRIVE.files.values()].filter(f => /backup/.test(f.name) && !f.trashed).map(f => f.name.slice(22, 32)).sort();
  uguali(nomi, ['2026-10-01', '2026-12-01', '2026-12-24', '2026-12-26'], 'nuovo giorno: backup del 26; nel cestino quelli di più di 30 giorni prima (2, 20 e 25/11), restano i primi del mese');
  const nBk = nomi.length; await tel.sessione('tel26', '2026-12-26', [F[3]]); await tel.fermo();
  const bk26 = [...DRIVE.files.values()].find(f => f.name.endsWith('2026-12-26.json'));
  ok([...DRIVE.files.values()].filter(f => /backup/.test(f.name) && !f.trashed).length === nBk && JSON.parse(bk26.contenuto).sessioni.some(s => s.id === 'tel26'), 'a fine sessione il backup del giorno si aggiorna (nessun file in più)');

  /* ---------- 11. un terzo dispositivo con dati suoi: domanda, poi unione senza perdite ---------- */
  let altro = await dispositivo('tablet');
  await altro.evaluate(() => { D.impostazioni.visto_versione = APP_VERSION; save(); });
  await altro.sessione('solo-qui', '2026-12-10', [F[4]]);
  await altro.vai('#settings'); await altro.tocca('[data-act=drivecollega]'); await altro.w(1500);
  ok(/Su Drive ci sono già dei dati/.test(await altro.locator('#sheet').innerText()), 'dispositivo con dati propri: chiede se unire o tenere quelli di Drive');
  await altro.foto('v520-3-unisci.png');
  await altro.tocca('#ask-ok'); await altro.fermo();
  r = await altro.evaluate(() => D.sessioni.map(s => s.id));
  ok(r.includes('solo-qui') && r.includes('tab1') && r.includes('tel26'), 'unione: le sessioni di qui e quelle di Drive insieme');
  await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  ok(await tel.evaluate(() => D.sessioni.some(s => s.id === 'solo-qui')), 'e arrivano anche sul telefono');
  ok(await altro.locator('[data-act=driveannulla]').count() === 1 || (await altro.vai('#settings'), await altro.locator('[data-act=driveannulla]').count() === 1), '«Annulla l\'ultima unione» disponibile');

  /* ---------- 12. file cancellato a mano da Drive: si ricrea dai dati del dispositivo ---------- */
  fileSync().trashed = true;
  await tel.evaluate(() => onAndroidRitorno()); await tel.fermo();
  ok(fileSync() && datiSuDrive().dati.sessioni.length === (await tel.evaluate(() => D.sessioni.length)), 'file di sincronizzazione cestinato: ricreato con i dati del telefono');

  /* ---------- 13. scollegare ---------- */
  await tab.vai('#settings'); await tab.tocca('[data-act=drivescollega]'); await tab.tocca('#ask-ok');
  ok(await tab.evaluate(() => !SM.attiva) && /Collega Google Drive/.test(await tab.locator('#imp-drive').innerText()), 'scollegato: torna il pulsante «Collega»');
  const nRich = DRIVE.log.length; await tab.sessione('dopo', '2026-12-24', [F[5]]); await tab.w(20000);
  ok(DRIVE.log.length === nRich, 'scollegato: nessuna richiesta a Drive dopo i salvataggi');

  /* ---------- 14. home: niente promemoria del backup a mano se c'è un backup recente su Drive ---------- */
  await tel.evaluate(() => { D.impostazioni.ultimo_export = null; save(); }); await tel.fermo(); await tel.vai('#home');
  ok(!/Non hai ancora fatto un backup/.test(await tel.locator('main').innerText()), 'home: nessun «Non hai ancora fatto un backup» con il backup su Drive');

  ok(!errs.length, 'nessun errore: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FALLITI` : '\nTUTTO OK'); process.exit(fails ? 1 : 0);
})();
