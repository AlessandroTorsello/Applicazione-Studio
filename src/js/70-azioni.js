
/* ================= AZIONI ================= */
const ACT = {
  go: el => go(el.dataset.h),
  back: el => goBack(el.dataset.h || '#home'),
  tab: el => { navDepth = 0; replaceTo(el.dataset.h); },
  closesheet: () => closeSheet(),
  closepanel: () => closePanel(),
  install: async () => { if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { } installEvt = null; render(); } },
  nuova: () => go('#new'),
  repeat: el => { const s = D.sessioni.find(x => x.id === el.dataset.id); if (s) repeatSession(s); },
  manual: el => manualSheet({ date: el.dataset.date }),
  lezione: el => lezioneSheet({ date: el.dataset.date }),
  cfgnum: el => { const k = el.dataset.k; cfgNumSheet(k, D.bozza.cfg[k], v => { D.bozza.cfg[k] = v; }); },
  andatenum: el => { const c = D.bozza.circuiti[+el.dataset.ci]; cfgNumSheet('andate', c.andate, v => { c.andate = v; }); },
  libandatenum: el => { const c = D.bozza.circuiti_lib[+el.dataset.ci]; cfgNumSheet('andate', c.andate, v => { c.andate = v; }); },
  addandata: () => addAndata(),
  newbrano: el => {
    const then = el.dataset.then;
    newBranoSheet(id => {
      if (then === 'libera') { D.bozza.brani_liberi.push(id); save(); render(); }
      else if (then === 'settings' || then === 'brano') go('#brano/' + encodeURIComponent(id));   // subito alla scheda, per dividerlo in frammenti
      else if (then === 'free') freeSwitch(id);
      else render();
      toast('Brano aggiunto');
    });
  },
  brano: el => branoSheet(el.dataset.id),
  preview: el => openPreview(el.dataset.id),
  presel: el => { const id = el.dataset.id; toggleSel(id, !D.bozza.selezionati.includes(id)); openPreview(id); },
  deselall: async () => {
    if (!D.bozza.selezionati.length) return;
    if (await ask({ title: 'Togliere tutte le spunte?', text: `Hai ${D.bozza.selezionati.length} passaggi scelti.`, ok: 'Togli tutte le spunte' })) { D.bozza.selezionati = []; D.bozza.circuiti = []; save(); render(); }
  },
  delfrag: el => delFrag(el.dataset.id),
  frrestore: el => ripristinaFrammento(el.dataset.id),
  frsplit: el => dividiFrammento(el.dataset.id),
  frmerge: el => unisciFrammento(el.dataset.id),
  /* 5.0: unioni suggerite, voti a memoria, elenco dei passaggi */
  unisci: el => unisciFrammento(el.dataset.id, true),
  unionino: el => { const x = { a: el.dataset.a, b: el.dataset.b, il: todayStr() }; D.unioni_no.push(x); save(); renderFermo(); toastAzione('Non la propongo più', 'Annulla', () => { D.unioni_no = D.unioni_no.filter(y => y !== x); save(); renderFermo(); }); },
  dividi: el => dividiUnione(el.dataset.id),
  lasciaunito: el => { const x = unioneDi(el.dataset.id); if (x) { x.lascia = el.dataset.d; save(); renderFermo(); toast('Resta unito'); } },
  memoria: el => { const s = D.sessioni.find(x => x.id === el.dataset.id); if (s) { s.memoria = el.dataset.v === '1'; D.bilancio = { giorno: null, voci: {} }; save(); renderFermo(); } },
  fragord: el => { fragOrd = el.dataset.v; renderFermo(); },
  fragtutti: () => { fragTutti = true; renderFermo(); },
  dvmodo: el => { if (DV) { DV.modo = el.dataset.v; render(); } },
  ctrlpiu: () => ctrlPiu(),
  usasugg: el => { const S = D.sessione_aperta; if (!S || !S.circuiti[S.pos.c]) return; const fid = S.circuiti[S.pos.c].slot[S.pos.s].frammento; vinc(S, fid)['r' + el.dataset.rep] = el.dataset.s; save(); render(); toast('Variante: ' + el.dataset.s); },
  consolida: el => { const y = window.scrollY; setStatoFr(el.dataset.id, 'consolidato'); render(); window.scrollTo(0, y); toast('Passato ai consolidati: bb. ' + frLabel(el.dataset.id)); },
  riportanuovi: el => { setStatoFr(el.dataset.id, 'nuovo'); render(); toast('Di nuovo tra i nuovi: bb. ' + frLabel(el.dataset.id)); },
  regge: el => { esitoNuovo(el.dataset.id, true); render(); const p = primoCircuito(el.dataset.id); toast(`Regge: bb. ${frLabel(el.dataset.id)} è consolidato${p ? ' · primo circuito ' + fmtDateShort(p.fissato) : ''}`, 3500); },
  nonregge: el => { esitoNuovo(el.dataset.id, false); render(); toast('Non regge: resta nuovo'); },
  studiati: el => { const ses = el.dataset.id ? D.sessioni.find(s => s.id === el.dataset.id) : D.sessione_aperta; if (ses) studiatiSheet(ses); },
  savefrag: el => saveFrag(el.dataset.brano, el.dataset.id || null),
  andate: el => { D.bozza.circuiti[+el.dataset.ci].andate = +el.dataset.n; save(); render(); },
  mescola: () => { D.bozza.circuiti = mescolaCircuiti(D.bozza.circuiti); save(); render(); toast('Mescolati'); },
  mv: el => { const c = D.bozza.circuiti[+el.dataset.ci].slot, i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= c.length) return; [c[i], c[j]] = [c[j], c[i]]; save(); render(); },
  slotmenu: el => slotMenu(+el.dataset.ci, +el.dataset.i),
  moveto: el => {
    const B = D.bozza, ci = +el.dataset.ci, i = +el.dataset.i, id = B.circuiti[ci].slot.splice(i, 1)[0];
    if (el.dataset.to === 'new') B.circuiti.push({ andate: B.cfg.andate || 3, slot: [id] }); else B.circuiti[+el.dataset.to].slot.push(id);
    B.circuiti = B.circuiti.filter((c, k) => c.slot.length || k === 0); save(); render();
  },
  rmslot: el => { const B = D.bozza; B.circuiti[+el.dataset.ci].slot.splice(+el.dataset.i, 1); B.circuiti = B.circuiti.filter((c, k) => c.slot.length || k === 0); save(); render(); },
  place: el => { D.bozza.circuiti[+el.dataset.ci].slot.push(el.dataset.id); save(); render(); },
  addcirc: () => { D.bozza.circuiti.push({ andate: D.bozza.cfg.andate || 3, slot: [] }); save(); render(); },
  cfg: el => { const k = el.dataset.k, v = el.dataset.v, cfg = D.bozza.cfg; if (k === 'tipo' && cfg.tipo !== v) cfg.sda = cfg.sa = null; cfg[k] = /^\d+$/.test(v) ? Number(v) : v; save(); render(); },
  newgo: () => newGo(),
  libandate: el => { D.bozza.circuiti_lib[+el.dataset.ci].andate = +el.dataset.n; save(); render(); },
  librm: el => { const c = D.bozza.circuiti_lib[+el.dataset.ci]; if (c.slot.length <= 1) { toast('Serve almeno uno slot'); return; } c.slot.splice(+el.dataset.i, 1); save(); render(); },
  libadd: el => { const c = D.bozza.circuiti_lib[+el.dataset.ci]; const last = c.slot[c.slot.length - 1]; c.slot.push({ brano: last ? last.brano : (C.braniVis[0] || C.brani[0] || {}).id, battute: '' }); save(); render(); },
  libaddc: () => { const B = D.bozza; B.circuiti_lib.push({ andate: B.cfg.andate, slot: Array.from({ length: B.cfg.slot }, () => ({ brano: (C.braniVis[0] || C.brani[0] || {}).id, battute: '' })) }); save(); render(); },
  libdelc: async el => {
    const ci = +el.dataset.ci;
    if (await ask({ title: `Eliminare il circuito ${ci + 1}?`, text: 'Gli slot di questo circuito vengono tolti dalla composizione.', ok: 'Elimina il circuito', danger: true })) { D.bozza.circuiti_lib.splice(ci, 1); save(); render(); }
  },
  startlib: async () => { if (await closeOpenFirst()) startSession('libero'); },
  fswitch: el => freeSwitch(el.dataset.id),
  faddb: () => freeAddSheet(),
  start: async () => {
    if (!D.bozza.circuiti.some(c => c.slot.length)) { toast('Aggiungi almeno uno slot'); return; }
    if (await closeOpenFirst()) startSession();
  },
  fatto: () => onFatto(),
  spartito: () => go('#spartito'),
  registra: () => REG.ora ? regFerma() : regAvvia(),
  regmostra: el => { if (el.dataset.v === '1') delete D.impostazioni.no_registra; else D.impostazioni.no_registra = true; save(); renderFermo(); },
  regsalva: el => regSalva(el.dataset.id),
  regelimina: async el => { if (await ask({ title: 'Eliminare la registrazione?', text: el.dataset.s ? 'Il file che hai salvato resta.' : 'Non l\'hai ancora salvata in un file.', ok: 'Elimina', danger: true })) { await regElimina(el.dataset.id); regLista(); toast('Registrazione eliminata'); } },
  repback: () => repBack(),
  cucback: () => cucBack(),
  cucskip: () => cucSkip(),
  vincolo: el => { const S = D.sessione_aperta; if (!S || !S.circuiti[S.pos.c]) return; varianteSheet(S, fidOra(S), el.dataset.rep ? +el.dataset.rep : ctrlSlot(S) ? repCtrl(S.pos.r) : S.pos.r); },
  /* 5.0: un tocco per slot */
  votocambia: () => { const S = D.sessione_aperta; if (S && S.circuiti[S.pos.c]) votoTocco(S, true); },
  repfatte: el => { const S = D.sessione_aperta; if (!S) return; S.cur.rep = +el.dataset.n; save(); renderFermo(); },
  repperrep: () => {
    const I = D.impostazioni, S = D.sessione_aperta; if (I.rep_per_rep) delete I.rep_per_rep; else I.rep_per_rep = true;
    if (S && S.cur && S.cur.rep && I.rep_per_rep) { if (!S.pos || S.pos.r < S.cur.rep + 1) S.pos.r = Math.min(4, S.cur.rep + 1); delete S.cur.rep; }
    save(); render(); toast(I.rep_per_rep ? 'Guida Rep per Rep' : 'Un tocco per slot');
  },
  slotmodo: el => { if ((el.dataset.v === 'rep') !== !!D.impostazioni.rep_per_rep) ACT.repperrep(); },
  riprendi: () => riprendi(),
  rimastino: () => { const R = D.rimasti; D.rimasti = null; save(); render(); toastAzione('Circuiti rimasti tolti', 'Annulla', () => { D.rimasti = R; save(); render(); }); },
  dropnow: () => dropNow(),
  circedit: () => circEditSheet(),
  votomano: el => votoSheet(el.dataset.id),
  rinvia: el => rinviaSheet([el.dataset.id]),
  ciclo: el => cicloSheet(el.dataset.id),
  rinviadue: () => rinviaSheet(daRipassare().map(f => f.id)),
  ripasso: () => { const B = D.bozza; B.cfg.tipo = 'circuito'; B.cfg.modo = 'scritti'; B.circuiti = []; save(); go('#select'); },
  addsenzavoto: el => aggiungiSenzaVoto(el.dataset.brano),
  seldue: () => { const B = D.bozza, s = new Set(B.selezionati); daRipassare().forEach(f => s.add(f.id)); B.selezionati = [...s]; B.circuiti = []; save(); render(); },
  skipslot: async () => {
    const S = D.sessione_aperta; if (!S) return;
    if (!(await ask({ title: 'Saltare questo slot?', text: 'Passi subito allo slot successivo. Il tempo fatto finora su questo slot resta registrato.', ok: 'Salta lo slot' }))) return;
    if (D.sessione_aperta !== S) return;
    resumeIfPaused(S); finalizeSlot(S, repOra(S)); moveNext(S);
  },
  pause: () => { const S = D.sessione_aperta; if (!S) return; const T = S.timer; if (T.since) { fold(T); T.since = null; } else T.since = Date.now(); save(); render(); },
  runmenu: () => runMenu(),
  endsession: async () => {
    const S = D.sessione_aperta; if (!S) return;
    if (await ask({ title: 'Terminare la sessione?', text: 'Viene salvata nello storico con i minuti fatti finora e si apre il riepilogo.', ok: 'Termina e salva' }) && D.sessione_aperta === S) closeSession();
  },
  discard: () => scarta(),
  copysess: el => { const s = D.sessioni.find(x => x.id === el.dataset.id); if (s) copyText(sessionText(s)); },
  delsess: el => eliminaSessione(el.dataset.id),
  cestino: () => cestinoSheet(),
  recupera: el => dalCestino(el.dataset.id),
  svuota: el => svuotaUna(el.dataset.id),
  editlog: el => editLog(el.dataset.s, +el.dataset.i),
  cgiorno: el => { caricoSel = caricoSel === el.dataset.d ? null : el.dataset.d; renderFermo(); },
  cgiorni: el => { caricoN = +el.dataset.v; caricoSel = null; render(); },
  cbil: el => { if (el.dataset.v === '0') D.impostazioni.bilancia = false; else delete D.impostazioni.bilancia; azzeraBilancio(); render(); },
  ctetto: () => tettoSheet(),
  ccap: el => capacitaSheet(el.dataset.d),
  cret: () => retentionSheet(),
  cpausa: () => pausaMaxSheet(),
  ctara: () => { if (taraMemoria(true)) { save(); toast(`Pause tarate su ${D.memoria.n} ritest`); } render(); },
  cretbrano: el => retentionSheet(el.dataset.id),
  period: el => { histPeriod = el.dataset.v; render(); },
  histall: () => { histAll = true; render(); },
  tema: el => { D.impostazioni.tema = el.dataset.v; save(); applyPrefs(); renderFermo(); },
  testo: el => { D.impostazioni.testo = el.dataset.v; save(); applyPrefs(); renderFermo(); },
  stile: el => { const y = window.scrollY; D.impostazioni.stile = el.dataset.v; D.impostazioni.stile_scelto = true; save(); applyPrefs(); render(); window.scrollTo(0, y); },
  export: () => exportData(),
  drivecollega: () => collegaDrive(),
  drivesync: () => sincronizzaOra(),
  drivebackup: () => backupDriveOra(),
  drivericollega: () => ricollegaDrive(),
  driveannulla: () => annullaUnioneDrive(),
  drivescollega: () => scollegaDrive(),
  pickfile: el => $('#' + el.dataset.target).click(),
  undoimport: () => undoImport(),
  restorepre2: () => restorePre2(),
  news: () => newsSheet(),
  statotardi: () => statoTardiSheet(),
  salvako: () => salvaIlleggibile(),
  datiko: () => datiKoSheet(),
  reset: () => resetSheet()
};
document.addEventListener('click', e => {
  const sig = e.target.closest('.sig'); if (sig) { e.preventDefault(); openPanel(sig.dataset.sigla); return; }
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el); }
});
// 5.4: nello spartito «Fatto» è in alto, sotto il velo: un doppio tocco non deve richiudere il foglio del voto appena aperto
$('#ov').addEventListener('click', () => { if (location.hash === '#spartito' && performance.now() - foglioDa < 450) return; closeOverlays(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#ov').classList.contains('on')) closeOverlays(); });

/* ================= AVVIO ================= */
applyPrefs();
try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (D.impostazioni.tema === 'auto') { applyPrefs(); render(); } }); } catch (e) { }
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) { window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { })); }
const bootFrom = D.sessione_aperta ? (D.sessione_aperta.timer.hid || D.sessione_aperta.timer.seen || 0) : 0;
if (D.sessione_aperta) delete D.sessione_aperta.timer.hid;
if (!location.hash && D.sessione_aperta) location.replace('#run');
try { if (recuperaDaTestare()) save(); } catch (e) { }   // 4.1.2: rimette in «Nuovi da testare» i passaggi spariti
try {
  const v = parseInt(D.impostazioni.visto_versione, 10); let cambia = pulisciCestino();
  if (v < 5) { D.bilancio = { giorno: null, voci: {} }; cambia = true; }   // 5.0: le date spostate col criterio di prima si ricalcolano
  if (segnaMemoria(D.sessioni)) cambia = true;
  if (taraMemoria()) cambia = true;   // 5.1: la prima volta, o dopo due settimane con abbastanza ritest nuovi
  if (cambia) save();
} catch (e) { }
render();
avviaSync();   // 5.2: telefono e tablet su Google Drive
if (datiKO) setTimeout(datiKoSheet, 300);
else if (D.impostazioni.visto_versione !== APP_VERSION) {
  const prima = D.impostazioni.visto_versione;   // null alla prima installazione
  D.impostazioni.visto_versione = APP_VERSION; save();
  // le novità si mostrano a chi arriva da un'altra versione (non per le sole correzioni, es. 3.1.0 → 3.1.1)
  const mm = v => String(v).split('.').slice(0, 2).join('.');
  if (arrivaDaV1 || (prima && mm(prima) !== mm(APP_VERSION))) setTimeout(newsSheet, 350);
} else setTimeout(() => checkStale(bootFrom), 400);
