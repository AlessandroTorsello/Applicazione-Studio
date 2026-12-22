
/* ================= METODO, VERSIONE 3 =================
   Regole in data/metodo_v3.json (CATALOGO.metodo). Qui: vincolo unico per sessione, livelli tra i giorni,
   condizioni reali, cucitura, prova. Le regole di composizione dei circuiti non cambiano. */
const M3 = CATALOGO.metodo || {};
const AVV = M3.avvisi || {};
/* Testi fissi dello slot riscritti dalla 3.5 in poi: si mostrano al posto di quelli del catalogo, che restano nei dati. */
const SUP = M3.superate || {};
const slotTesto = k => SUP[k] || CATALOGO.regole_slot[k] || '';
/* 3.6: meno testo a vista. Le istruzioni delle Rep stanno chiuse: si aprono con un tocco e restano aperte
   (anche nelle Rep successive) finché non le richiudi. Gli avvisi mostrano una riga, il resto con un tocco. */
function istruzioni(titolo, body) {
  return `<details class="sub2 instrd" ${D.impostazioni.istruzioni_aperte ? 'open' : ''}><summary>${esc(titolo)}</summary><div class="instr">${body}</div></details>`;
}
function bindIstruzioni() { $$('details.instrd').forEach(d => d.addEventListener('toggle', () => { if (!!D.impostazioni.istruzioni_aperte !== d.open) { D.impostazioni.istruzioni_aperte = d.open; save(); } })); }
const avviso = (breve, testo) => `<details class="sub2 avv"><summary>${esc(breve)}</summary><div>${fmtText(testo)}</div></details>`;
const titoloIstr = (rep, x) => x && x !== LIBERO ? 'Come si fa: ' + varianteNome(x) : 'Istruzioni di ' + rep;
const giorniTra = (a, b) => Math.round((dparse(b).getTime() - dparse(a).getTime()) / 864e5);

/* ---- metrica del brano e frammenti di resistenza ---- */
const metricaDi = bid => D.metrica[bid] || (C.B.get(bid) || {}).metrica || 'tempo';
/* Nome breve che distingue due brani dello stesso autore (i due movimenti dell'op. 111). */
const branoBreve = id => { const c = branoCorto(id); return C.brani.filter(b => branoCorto(b.id) === c).length > 1 ? (branoNome(id).split(',').slice(1).join(',').trim() || c) : c; };
const isResistenza = f => { const b = f && C.B.get(f.brano); return !!(b && Array.isArray(b.resistenza) && b.resistenza.includes(f.priorita)); };

/* ---- battute: ordine dei frammenti di un brano e giunture ---- */
const numeri = f => (String((f && f.battute) || '').match(/\d+/g) || []).map(Number);
const primaBattuta = f => { const n = numeri(f); return n.length ? n[0] : 1e9; };
const ultimaBattuta = f => { const n = numeri(f); return n.length ? n[n.length - 1] : 1e9; };
const eIntervallo = f => /^\s*\d+\s*([-–]\s*\d+\s*)?$/.test(String(f.battute));   // «24-28» oppure «57»; non «1, 3, 5»
/* Per la cucitura servono tratti continui: i frammenti fatti di battute sparse («1, 3, 5») restano fuori. */
const listaSezione = (tipo, bid, sez) => inOrdine(bid).filter(f => (tipo !== 'cucitura' || eIntervallo(f)) && (!sez || sezioneDi(f) === sez));
/* Sezioni di un brano: servono quando un brano riunisce più estratti e le battute ripartono da 1 (Nabucco:
   «Sinfonia · …», «Concertato · …»). Valgono solo se tutti i titoli hanno il prefisso «Nome · », i nomi sono
   almeno due e ognuno occupa un tratto continuo nell'ordine del catalogo. */
function sezioniDi(bid) {
  if (!C._sez) C._sez = new Map();
  if (C._sez.has(bid)) return C._sez.get(bid);
  const pre = C.frammenti.filter(f => f.brano === bid).map(f => { const m = String(f.titolo || '').match(/^([^·]{1,40}?) · /); return m ? m[1] : null; });
  const nomi = []; let ok = pre.length > 1 && pre.every(Boolean);
  if (ok) pre.forEach((p, i) => { if (i && p === pre[i - 1]) return; if (nomi.includes(p)) ok = false; else nomi.push(p); });
  const out = ok && nomi.length > 1 ? nomi : [];
  C._sez.set(bid, out); return out;
}
const sezioneDi = f => { const s = f ? sezioniDi(f.brano) : []; return s.length ? String(f.titolo).split(' · ')[0] : ''; };
function inOrdine(bid) {
  const s = sezioniDi(bid), k = f => s.indexOf(sezioneDi(f));
  return C.frammenti.filter(f => f.brano === bid && numeri(f).length).sort((a, b) => k(a) - k(b) || primaBattuta(a) - primaBattuta(b) || ultimaBattuta(a) - ultimaBattuta(b));
}
function giunturaTesto(a, b) {
  if (!eIntervallo(a) || !eIntervallo(b)) return `le ultime 2 battute di bb. ${a.battute} + le prime 2 di bb. ${b.battute}`;
  const x1 = ultimaBattuta(a), x0 = Math.max(primaBattuta(a), x1 - 1), y0 = primaBattuta(b), y1 = Math.min(ultimaBattuta(b), y0 + 1);
  const r = (p, q) => p === q ? 'b. ' + p : `bb. ${p}-${q}`;
  // frammenti attaccati: «bb. 18-19 + bb. 20-21»; se si sovrappongono o c'è un buco tra i due, un tratto solo
  return y0 === x1 + 1 ? r(x0, x1) + ' + ' + r(y0, y1) : r(Math.min(x0, y0), Math.max(x1, y1));
}

/* ---- voto (4.2: cinque stati al posto del voto in decimi e del calo) ----
   Dopo la prima Rep 1 del giorno scegli uno stato: Pronto, Quasi, Pulito lento, Sufficiente, Non regge (VOTO.stati in
   metodo_v3.json). Il voto non cala più: dopo il voto parte una pausa in giorni prima del ritest, e «Da ripassare»
   elenca i frammenti con la pausa finita, dal ritardo più grande. Dalla 5.0 la pausa dello stato è solo quella di
   partenza: poi ogni passaggio segue la sua linea (46-linea.js). I voti in decimi dati fino alla 4.1 restano nei dati
   e valgono lo stato della loro fascia (campo «da»). Il voto si ricava ogni volta dal registro (voci con «test» e
   «voto») e da D.riascolti (voto a mano, prova; «riascolto» solo nei dati della 3.2): eliminare una voce o una
   sessione toglie anche il suo voto, senza altri conti. */
const VOTO = Object.assign({ massimo: 10, soglia: 7, pausa_famiglia: 2, passo: 0.5, prova_sporco: 5, rep3_reale_da: 'lento', verifica_sotto_stato: 'quasi', prova_sporco_stato: 'inciampa' }, M3.voto || {});
const STATI_DEF = [
  { id: 'pronto', nome: 'Pronto', breve: 'Pronto', desc: 'al tempo, pulito, suono giusto e con brio', valore: 10, da: 9.5, pausa: 21 },
  { id: 'quasi', nome: 'Quasi', breve: 'Quasi', desc: 'un piccolo difetto o manca un po\' di brio', valore: 8.5, da: 8, pausa: 14 },
  { id: 'lento', nome: 'Pulito lento', breve: 'Lento', desc: 'pulito ma sotto tempo, o suono non ancora giusto', valore: 7, da: 7, pausa: 6 },
  { id: 'inciampa', nome: 'Sufficiente', breve: 'Sufficiente', desc: 'un errore o un\'esitazione in un punto', valore: 6, da: 4.5, pausa: 2 },   // 4.2.1: era Inciampa, 3 giorni; l'id resta per i voti salvati
  { id: 'non_regge', nome: 'Non regge', breve: 'Non regge', desc: 'errori in più punti o fermate', valore: 3, da: 0, pausa: 1 }];
/* STATI: dal più indietro (liv 0) al migliore. */
const STATI = (Array.isArray(VOTO.stati) && VOTO.stati.length ? VOTO.stati : STATI_DEF).slice().sort((a, b) => a.da - b.da).map((s, i) => Object.assign({}, s, { liv: i }));
const STATO = new Map(STATI.map(s => [s.id, s]));
const LIV = id => (STATO.get(id) || STATI[0]).liv;
const statoDaVoto = v => { let s = STATI[0]; STATI.forEach(x => { if (v >= x.da - 1e-9) s = x; }); return s; };
/* Stato di una voce di voto ({ v, s }): quello scelto (4.2) oppure la fascia del voto in decimi. */
const statoVoto = u => !u ? null : (u.s && STATO.get(u.s)) || statoDaVoto(u.v);
const ORD_FONTE = { test: 1, prova: 2, riascolto: 3, mano: 4 };   // nello stesso giorno: il voto a mano, poi il riascolto (dati della 3.2), poi la prova, poi il test
const fmtV = v => v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('it-IT', { maximumFractionDigits: 1 });
const leggiVoto = s => { const v = Number(String(s ?? '').replace(',', '.')); return String(s ?? '').trim() === '' || !isFinite(v) ? null : Math.min(VOTO.massimo, Math.max(0, Math.round(v * 2) / 2)); };
const fmtGiorni = n => n === 1 ? '1 giorno' : n + ' giorni';
/* Nome di una voce di voto; per i voti in decimi della 4.1 o prima anche il numero dato allora. */
const nomeVoto = u => !u ? '' : statoVoto(u).nome + (u.s ? '' : ` (${fmtV(u.v)})`);
/* Per ogni frammento: voto di ogni giorno (storia) e ultimo voto. */
function mappaVoti() {
  const m = new Map(), add = (fid, data, v, fonte, t, st, mem) => {
    if (!fid || typeof v !== 'number' || !data) return;
    const x = m.get(fid) || new Map(), cur = x.get(data), o = ORD_FONTE[fonte] || 0;
    if (!cur || o > cur.o || (o === cur.o && (t || '') >= (cur.t || ''))) x.set(data, { d: data, v, fonte, o, t, s: STATO.has(st) ? st : undefined, mem: !!mem });
    m.set(fid, x);
  };
  const ses = [...D.sessioni]; if (D.sessione_aperta) ses.push(D.sessione_aperta);
  ses.forEach(s => (s.log || []).forEach(l => { if (l.test && l.frammento) add(l.frammento, (l.test && l.test.g) || s.data, l.voto, 'test', s.inizio, l.stato, aMemoria(s)); }));
  const A = D.sessione_aperta, sl = A && A.cur && A.cur.test && A.circuiti && A.circuiti[A.pos.c] && A.circuiti[A.pos.c].slot[A.pos.s];
  if (sl) add(sl.frammento, A.cur.test.g || A.data, A.cur.voto, 'test', new Date().toISOString(), A.cur.stato);   // voto appena dato, slot non ancora chiuso
  D.riascolti.forEach(r => add(r.frammento, r.data, r.voto, r.fonte || 'riascolto', r.t, r.stato));
  /* 5.0: unioni che si possono annullare (47-editor.js). Il primo voto dopo l'unione comincia una linea nuova (capo). Se poi dividi di
     nuovo, i voti dati nel frattempo valgono come stato per tutte e due le parti, senza muovere le loro linee (uniti). */
  D.storia_frammenti.forEach(u => {
    const A = u.tipo === 'unione' && u.parti && m.get(u.in.id); if (!A) return;
    const v = [...A.values()].filter(e => dopoDi(e, u) && !(u.fine && dopoDi(e, u.fine))).sort((a, b) => a.d.localeCompare(b.d)); if (!v.length) return;
    if (!u.fine) { v[0].capo = true; return; }
    const id = u.da[1].id, B = m.get(id) || new Map(); m.set(id, B);
    v.forEach(e => { e.uniti = true; if (!B.has(e.d)) B.set(e.d, Object.assign({}, e)); });
  });
  const out = new Map();
  m.forEach((x, fid) => {
    const storia = [...x.values()].sort((a, b) => a.d.localeCompare(b.d));
    lineaDi(storia, fattoreRet(retDi(fid))).forEach((l, k) => Object.assign(storia[k], l));   // 5.0: g, esito, F, prov (46-linea.js)
    out.set(fid, { storia, ultimo: storia[storia.length - 1] });
  });
  return out;
}
/* 5.0: la pausa dipende dal passaggio (pausaDi, in 46-linea.js); quella dello stato è solo la pausa di partenza. */
const giorniDa = u => Math.max(0, giorniTra(u.d, todayStr()));
/* Ritardo in giorni: negativo finché dura la pausa, 0 il giorno in cui finisce. */
const ritardo = (u, fid) => giorniDa(u) - pausaDi(u, fid);
/* 4.2.1: rinvio scelto da te. Il frammento non torna in «Da ripassare» prima di «fino» (solo più tardi della pausa, mai prima).
   Vale l'ultimo rinvio del frammento, se non è stato tolto e non c'è un voto più recente: un voto nuovo lo chiude. */
function rinvioDi(fid, u) {
  for (let k = D.rinvii.length - 1; k >= 0; k--) { const r = D.rinvii[k]; if (r.frammento !== fid) continue;
    const chiuso = r.tolto === 'voto' ? !!u && u.d >= (r.tolto_il || r.il) : !!r.tolto;   // 4.9.4: se il voto che l'aveva chiuso è stato tolto, il rinvio vale di nuovo
    return !chiuso && (!u || r.il >= u.d) ? r : null; }
  return null;
}
function infoVoto(fid, M) {
  const x = (M || mappaVoti()).get(fid); if (!x) return null;
  const u = x.ultimo, s = statoVoto(u), r = rinvioDi(fid, u), un = unioneDi(fid);
  const rit0 = Math.max(ritardo(u, fid), un && un.torna && !dopoDi(u, un) ? giorniTra(un.torna, todayStr()) : -Infinity), ritR = r ? giorniTra(r.fino, todayStr()) : rit0;
  return { u, s, liv: s.liv, g: giorniDa(u), rit: Math.min(rit0, ritR), rinvio: r && ritR < 0 && ritR < rit0 ? r : null, storia: x.storia };
}
function rinvia(ids, giorni) {
  const t = todayStr(), ora = new Date().toISOString();
  ids.forEach(fid => D.rinvii.push({ frammento: fid, il: t, ora, giorni, fino: dayAdd(t, giorni), app: APP_VERSION }));
  save();
}
/* Toglie il rinvio attivo: a mano, oppure perché è arrivato un voto nuovo. */
function chiudiRinvio(fid, perche) {
  const r = [...D.rinvii].reverse().find(x => x.frammento === fid);
  if (r && (!r.tolto || (r.tolto === 'voto' && perche !== 'voto'))) { r.tolto = perche || 'mano'; r.tolto_il = todayStr(); save(); }
}
/* 4.3: ciclo di studio per frammento. Studi il passaggio n giorni (giorni di studio contati dalle sessioni, anche non
   di fila), poi pausa di m giorni interi senza studiarlo; poi un nuovo blocco. Finché il ciclo è attivo decide lui
   quando il frammento è da ripassare: la pausa dello stato non conta (il voto resta e si vede). Un rinvio sposta
   anche il ciclo; un giorno di studio durante la pausa non la cambia; un giorno saltato trasla tutto (il blocco
   riprende il giorno in cui torni a studiarlo, la pausa parte dall'ultimo giorno del blocco). Nome nell'app: «Ciclo intensivo». D.cicli[fid] = { n, m, dal, ora, app }. */
const CICLO_DEF = { n: 3, m: 6 };
const cicloDef = () => Object.assign({}, CICLO_DEF, D.impostazioni.ciclo_default || {});
/* Giorni di studio per frammento (sessioni chiuse e aperta, slot in corso compreso), in ordine. */
function giorniStudio() {
  const m = new Map(), add = (fid, d) => { if (!fid || !d) return; const x = m.get(fid) || new Set(); x.add(d); m.set(fid, x); };
  allSessions().forEach(s => { (s.log || []).forEach(l => add(l.frammento, s.data)); (s.studiati || []).forEach(fid => add(fid, s.data)); });
  const out = new Map(); m.forEach((x, fid) => out.set(fid, [...x].sort())); return out;
}
function statoCiclo(fid, G) {
  const c = D.cicli[fid]; if (!c) return null;
  const t = todayStr(), giorni = ((G || giorniStudio()).get(fid) || []).filter(d => d >= c.dal && d <= t);
  let k = 0, ultimo = null, fine = null;
  giorni.forEach(d => {
    if (k >= c.n) { if (giorniTra(fine, d) <= c.m) return; k = 0; }   // 4.3: un giorno saltato a metà blocco trasla tutto, non azzera
    k++; ultimo = d; if (k >= c.n) fine = d;
  });
  if (k >= c.n) { const torna = dayAdd(fine, c.m + 1); return { c, k, fase: 'pausa', torna, oggi: ultimo === t, rit: giorniTra(torna, t) }; }
  return { c, k, fase: 'studio', oggi: ultimo === t, rit: ultimo === t ? -1 : ultimo ? giorniTra(ultimo, t) - 1 : Math.max(0, giorniTra(c.dal, t)) };   // 4.9.4: mai iniziato = in ritardo dal giorno di attivazione
}
/* Scadenza di un frammento: dal ciclo se attivo, altrimenti dalla pausa dopo l'ultimo voto; un rinvio vale per entrambi.
   5.0: un passaggio appena passato con «Regge» ha il primo circuito fissato dopo pochi giorni (primoCircuito, 47-editor.js).
   null se non ha né voto né ciclo né primo circuito: i consolidati mai votati restano fuori dalle scadenze (deciso da Alessandro). */
function scadenzaGrezza(fid, M, G) {   // 4.8: senza il bilanciamento del carico; scadenza() è in 48-carico.js
  const i = infoVoto(fid, M), z = statoCiclo(fid, G);
  if (!z && !i) {
    const p = primoCircuito(fid); if (!p) return null;
    const r = rinvioDi(fid, null), rit0 = giorniTra(p.fissato, todayStr()), ritR = r ? giorniTra(r.fino, todayStr()) : rit0;
    return { rit: Math.min(rit0, ritR), i: null, rinvio: r && ritR < 0 && ritR < rit0 ? r : null, z: null, primo: p };
  }
  if (!z) return { rit: i.rit, i, rinvio: i.rinvio, z: null };
  const r = rinvioDi(fid, i && i.u), ritR = r ? giorniTra(r.fino, todayStr()) : z.rit;
  return { rit: Math.min(z.rit, ritR), i, rinvio: r && ritR < z.rit ? r : null, z };
}
function cicloTesto(x) {
  const z = x.z, c = z.c, cc = `ciclo intensivo ${c.n}+${c.m}`;
  if (x.rinvio) return `${cc} · rinviato, torna fra ${fmtGiorni(-x.rit)}`;
  if (z.fase === 'pausa') return x.rit < 0 ? `${cc} · pausa, torna fra ${fmtGiorni(-x.rit)}` : `${cc} · pausa finita${x.rit ? `, ${fmtGiorni(x.rit)} di ritardo` : ''}`;
  return `${cc} · giorno ${z.oggi ? z.k : z.k + 1} di ${c.n}${z.oggi ? ' fatto' : ''}`;
}
function setCiclo(fid, n, m) {
  const prima = D.cicli[fid];
  if (n == null) { if (prima) { delete D.cicli[fid]; segnaStoria('ciclo_tolto', { id: fid, n: prima.n, m: prima.m, dal: prima.dal }); } }
  else {
    D.cicli[fid] = Object.assign({}, prima || { dal: todayStr(), ora: new Date().toISOString() }, { n, m, app: APP_VERSION });
    D.impostazioni.ciclo_default = { n, m };
    segnaStoria(prima ? 'ciclo_cambiato' : 'ciclo_attivato', { id: fid, n, m });
  }
  save();
}
/* 4.4: ridisegna senza tornare in cima (elenco dei brani, circuito in corso). */
function renderFermo() { const y = window.scrollY; render(); window.scrollTo(0, y); }
function cicloSheet(fid) {
  const f = fr(fid), c = D.cicli[fid], d = c || cicloDef();
  openSheet(`<h2>Ciclo intensivo · bb. ${esc(f ? f.battute : fid)}</h2>
    <p class="small muted" style="margin:-6px 0 4px">${c ? esc(cicloTesto(scadenza(fid))) : 'Giorni di studio, poi pausa. La pausa del passaggio non conta.'}</p>
    <div class="row"><div class="field"><label for="cyn">Giorni di studio</label><input type="number" id="cyn" inputmode="numeric" min="1" max="14" value="${d.n}"></div>
    <div class="field"><label for="cym">Giorni di pausa</label><input type="number" id="cym" inputmode="numeric" min="1" max="60" value="${d.m}"></div></div>
    <button class="btn primary xl" id="cyok">${c ? 'Salva' : 'Attiva'}</button>
    ${c ? '<button class="btn" id="cyno">Togli dal ciclo intensivo</button>' : ''}<button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    $('#cyok', sh).addEventListener('click', () => {
      const n = Math.round(Number($('#cyn', sh).value)), m = Math.round(Number($('#cym', sh).value));
      if (!(n >= 1 && n <= 14 && m >= 1 && m <= 60)) { toast('Studio 1-14 giorni, pausa 1-60'); return; }
      setCiclo(fid, n, m); closeSheet(); toast(`Ciclo intensivo ${n}+${m}`); renderFermo();
    });
    const no = $('#cyno', sh); if (no) no.addEventListener('click', () => { setCiclo(fid, null); closeSheet(); toast('Tolto dal ciclo intensivo'); renderFermo(); });
  });
}
function quandoTesto(i, bil) {
  const q = i.g === 0 ? 'oggi' : i.g === 1 ? 'ieri' : i.g + ' giorni fa';
  const p = bil && i.rit < 0 ? `spostato per il carico, tocca fra ${fmtGiorni(-i.rit)}` : i.rinvio ? `${i.rinvio.lezione ? 'suonato a lezione' : 'rinviato'}, torna fra ${fmtGiorni(-i.rit)}` : i.rit < 0 ? `tocca fra ${fmtGiorni(-i.rit)}` : i.rit === 0 ? 'da ripassare' : `da ripassare, ${fmtGiorni(i.rit)} di ritardo`;
  return `${q} · ${p}`;
}
function votoTesto(fid, M, G) {
  const x = scadenza(fid, M, G); if (!x) return '';
  if (x.z) return (x.i ? nomeVoto(x.i.u) + ' · ' : '') + cicloTesto(x);
  if (x.primo) return `regge dal ${fmtDayMonth(x.primo.data)} · ` + (x.rit < 0 ? `${x.rinvio ? 'rinviato, ' : ''}primo circuito fra ${fmtGiorni(-x.rit)}` : `primo circuito da fare${x.rit ? `, ${fmtGiorni(x.rit)} di ritardo` : ''}`);
  return `${nomeVoto(x.i.u)} · ${quandoTesto(Object.assign({}, x.i, { rit: x.rit }), x.bil)}`;
}
/* Il frammento ha già fatto il test oggi (in questa sessione o in un'altra)? */
/* Conta solo un test con il voto: fino alla 3.4 un test lasciato senza voto «consumava» il test del giorno e nei
   ripassi successivi della giornata il voto non veniva più chiesto (bug segnalato il 12/11/2026). */
function testatoOggi(S, fid) {
  const t = todayStr();
  if (S && S.cur && S.cur.test && S.cur.voto != null && S.circuiti && S.circuiti[S.pos.c] && (S.circuiti[S.pos.c].slot[S.pos.s] || {}).frammento === fid) return true;
  return [...D.sessioni, ...(D.sessione_aperta ? [D.sessione_aperta] : [])].some(s => (s.log || []).some(l => l.frammento === fid && l.test && typeof l.voto === 'number' && ((l.test.g || s.data) === t)));
}
/* Stato di oggi per un frammento: quello appena scelto nello slot in corso, altrimenti quello registrato oggi. */
function statoOggi(S, fid) {
  if (S && S.cur && S.cur.test && S.cur.voto != null) return statoVoto({ v: S.cur.voto, s: S.cur.stato });
  const i = infoVoto(fid); return i && i.u.d === todayStr() ? i.s : null;
}
/* L'ultimo voto prima di oggi (per mostrarlo dopo il voto alla cieca). */
function votoPrima(fid) {
  const x = mappaVoti().get(fid), t = todayStr();
  const st = x ? x.storia.filter(e => e.d < t) : [];
  return st.length ? st[st.length - 1] : null;
}
/* Da ripassare oggi: frammenti consolidati già votati con la pausa finita.
   Ordine (4.2): dal ritardo più grande, poi dallo stato più indietro, poi brano e battuta; in fondo quelli la cui
   famiglia è stata studiata da poco (tolto nella 4.4: le famiglie non si usano più). Fino alla 4.1 l'ordine era per voto calato, che equivale al ritardo in giorni. */
let RIP = new Map();
function daRipassare() {
  const M = mappaVoti(), G = giorniStudio(), ord = new Map(C.brani.map((b, i) => [b.id, i]));
  RIP = new Map();
  C.frammenti.forEach(f => {
    if (C.hidden.has(f.brano) || eNuovo(f.id)) return;   // 3.7: i nuovi stanno in «Nuovi da testare»
    const x = scadenza(f.id, M, G); if (!x || x.rit < 0) return;   // 4.2.1: rit tiene conto dei rinvii; 4.3: e del ciclo
    RIP.set(f.id, { liv: x.i ? x.i.liv : -1, rit: x.rit, s: x.i && x.i.s, rec: false, ciclo: !!x.z });   // 4.4: niente più pausa di famiglia (rec resta false)
  });
  const R = id => RIP.get(id);
  return C.frammenti.filter(f => RIP.has(f.id)).sort((a, b) => R(b.id).rit - R(a.id).rit || R(a.id).liv - R(b.id).liv || ord.get(a.brano) - ord.get(b.brano) || primaBattuta(a) - primaBattuta(b));
}
function setVoto(fid, voto, fonte, extra) {
  const t = todayStr(); fonte = fonte || 'riascolto';
  D.riascolti = D.riascolti.filter(v => !(v.frammento === fid && v.data === t && (v.fonte || 'riascolto') === fonte));
  if (voto != null) { D.riascolti.push(Object.assign({ frammento: fid, data: t, voto, scala: 10, fonte, t: new Date().toISOString() }, extra || {})); chiudiRinvio(fid, 'voto'); }
  save();
}
/* 4.2: un voto a mano o di prova è uno stato; «voto» tiene il valore in decimi dello stato, per i dati e i backup. */
function setVotoStato(fid, sid, fonte, extra) {
  const s = STATO.get(sid);
  setVoto(fid, s ? s.valore : null, fonte, s ? Object.assign({ stato: s.id, app: APP_VERSION }, extra || {}) : extra);
}
const votoDiOggi = (fid, fonte) => D.riascolti.find(v => v.frammento === fid && v.data === todayStr() && (v.fonte || 'riascolto') === fonte) || null;
/* 4.2: tinta di ogni stato, dal rosso di Non regge al verde di Pronto. */
const TINTE = [0, 28, 50, 95, 130];
const tintaLiv = liv => TINTE[Math.round(liv / Math.max(1, STATI.length - 1) * (TINTE.length - 1))];
/* Tasti degli stati, dal migliore al più indietro; un secondo tocco sullo stato scelto lo toglie. */
function statiKeys(sel) {
  return `<div class="skeys" role="group" aria-label="Voto">${[...STATI].reverse().map(s => { const h = tintaLiv(s.liv);
    return `<button type="button" data-sk="${esc(s.id)}" class="${sel === s.id ? 'on' : ''}" style="--vc:hsl(${h} 72% 48%);--vcb:hsla(${h},72%,48%,.16)"><b>${esc(s.nome)}</b><span>${esc(s.desc)}</span></button>`; }).join('')}</div>`;
}
function bindStatiKeys(sh, cb) {
  $$('[data-sk]', sh).forEach(b => b.addEventListener('click', () => {
    const on = !b.classList.contains('on');
    $$('[data-sk]', sh).forEach(x => x.classList.remove('on'));
    if (on) b.classList.add('on');
    cb(on ? b.dataset.sk : null);
  }));
}
function testTesto(l) { return !l.test ? '' : typeof l.voto === 'number' ? 'test del giorno: ' + nomeVoto({ v: l.voto, s: l.stato }) + (l.cieco ? ' (alla cieca)' : '') : 'test del giorno senza voto'; }
/* 4.2.1: rinvia uno o più passaggi di un numero di giorni scelto da te, anche se sono in ritardo.
   Con un solo frammento (pagina del frammento) si può anche togliere il rinvio; con più frammenti (Da ripassare) si spuntano. */
function rinviaSheet(ids) {
  const uno = ids.length === 1, f1 = uno ? fr(ids[0]) : null, i1 = uno ? scadenza(ids[0]) : null;
  const riga = f => `<label class="rvrow"><input type="checkbox" data-rv="${esc(f.id)}"><b class="bat">${esc(f.battute)}</b><span class="grow muted">${esc(branoBreve(f.brano))}</span>${votoChip(f.id)}</label>`;
  openSheet(`<h2>${uno ? `Rinvia bb. ${esc(f1.battute)}` : 'Rinvia passaggi'}</h2>
    ${uno ? `<p class="small muted" style="margin:-6px 0 4px">${esc(votoTesto(ids[0]))}</p>` : `<div class="rvlist">${ids.map(id => fr(id)).filter(Boolean).map(riga).join('')}</div>`}
    <div class="field"><label for="rvg">Torna fra quanti giorni</label><input type="number" id="rvg" inputmode="numeric" min="1" max="120" value="3"></div>
    <p class="small muted" id="rvp"></p>
    <button class="btn primary xl" id="rvok">Rinvia</button>
    ${uno && i1 && i1.rinvio ? '<button class="btn" id="rvno">Togli il rinvio</button>' : ''}<button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    const inp = $('#rvg', sh), scelti = () => uno ? ids : $$('[data-rv]:checked', sh).map(x => x.dataset.rv);
    const prev = () => {
      const n = Math.round(Number(inp.value)), k = scelti().length, ok = n >= 1 && n <= 120 && k > 0;
      $('#rvp', sh).textContent = !(n >= 1 && n <= 120) ? 'Scrivi un numero di giorni tra 1 e 120.' : !k ? 'Spunta i passaggi da rinviare.'
        : `${uno ? 'Torna' : k === 1 ? '1 passaggio torna' : k + ' passaggi tornano'} in «Da ripassare» ${dparse(dayAdd(todayStr(), n)).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}.`;
      $('#rvok', sh).disabled = !ok; return ok ? n : 0;
    };
    inp.addEventListener('input', prev); $$('[data-rv]', sh).forEach(x => x.addEventListener('change', prev)); prev();
    $('#rvok', sh).addEventListener('click', () => {
      const n = prev(), l = scelti(); if (!n) return;
      rinvia(l, n); closeSheet(); toast(l.length === 1 ? `Rinviato di ${fmtGiorni(n)}` : `${l.length} passaggi rinviati di ${fmtGiorni(n)}`); render();
    });
    const no = $('#rvno', sh); if (no) no.addEventListener('click', () => { chiudiRinvio(ids[0], 'mano'); closeSheet(); toast('Rinvio tolto'); render(); });
  });
}
/* 4.6: brani suonati a lezione. Suonarli non è un test, ma conta: ogni passaggio consolidato già votato (senza ciclo
   intensivo attivo) torna dopo metà della sua pausa (arrotondata in su), contata dal giorno della lezione.
   Mai prima della scadenza che aveva, mai oltre il doppio della pausa dal suo ultimo voto (ma almeno fino al giorno dopo la lezione). È un rinvio (campo lezione =
   id della sessione): un voto nuovo lo chiude, «Togli il rinvio» lo toglie, eliminare la lezione lo cancella. */
const LEZ = Object.assign({ frazione: 0.5, tetto: 2 }, M3.lezione || {});
function spostaLezione(fid, data, M, G) {
  const f = fr(fid); if (!f || eNuovo(fid) || D.cicli[fid]) return null;
  const x = scadenza(fid, M, G); if (!x || !x.i) return null;
  const u = x.i.u; if (data < u.d) return null;
  const p = pausaDi(u, fid), ora = dayAdd(todayStr(), -x.rit), t2 = dayAdd(u.d, Math.round(p * LEZ.tetto)), tetto = t2 > dayAdd(data, 1) ? t2 : dayAdd(data, 1);
  let fino = dayAdd(data, Math.max(1, Math.ceil(p * LEZ.frazione))); if (fino > tetto) fino = tetto;
  return fino > ora ? { fid, fino, prima: ora } : null;
}
/* Passaggi di un brano che la lezione sposterebbe. */
function passaggiLezione(bid, data, M, G) {
  return tuttiDi(bid).filter(f => !C.hidden.has(f.brano)).map(f => spostaLezione(f.id, data, M, G)).filter(Boolean);
}
function applicaLezione(sid, data, items) {
  const ora = new Date().toISOString();
  items.forEach(x => D.rinvii.push({ frammento: x.fid, il: data, ora, giorni: giorniTra(data, x.fino), fino: x.fino, app: APP_VERSION, lezione: sid }));
}
function votoSheet(fid) {
  const f = fr(fid), i = infoVoto(fid), m = votoDiOggi(fid, 'mano');
  let scelto = m ? statoVoto({ v: m.voto, s: m.stato }).id : null;
  openSheet(`<h2>Voto a mano</h2><p class="muted small" style="margin-top:-6px">${f ? 'bb. ' + esc(f.battute) + (f.titolo ? ' · ' + esc(f.titolo) : '') : ''}</p>
    <p class="small">${i ? esc(votoTesto(fid)) + '.' : 'Ancora nessun voto.'} Di norma il voto viene dal test del giorno. Un voto dato qui vale come voto di oggi e prevale sugli altri della giornata.</p>
    ${statiKeys(scelto)}
    <button class="btn primary xl" id="vmok">Salva il voto</button>
    ${m ? '<button class="btn danger" id="vmdel">Togli il voto a mano di oggi</button>' : ''}
    <button class="btn" data-act="closesheet">Annulla</button>`, sh => {
    bindStatiKeys(sh, id => { scelto = id; });
    $('#vmok', sh).addEventListener('click', () => { if (!scelto) { toast('Scegli uno stato'); return; } setVotoStato(fid, scelto, 'mano', { cieco: false }); closeSheet(); render(); toast(`${STATO.get(scelto).nome} · ${tornaTesto(fid)}`, 3000); });
    const d = $('#vmdel', sh); if (d) d.addEventListener('click', () => { setVoto(fid, null, 'mano'); closeSheet(); render(); });
  });
}

/* ---- varianti di Rep 2 e Rep 3 (dalla 3.5) ----
   Le sceglie chi studia, una per Rep, dall'indice delle sigle (con la tabella errore-sigle come suggerimento),
   oppure nessuna, oppure una tecnica scritta a mano. I testi Rep 2/Rep 3 delle andate del catalogo non sono più
   istruzioni: restano nei dati e si leggono solo come «suggerimenti del catalogo». In S.vincoli[fid] = { r2, r3 }
   c'è la sigla, LIBERO o il testo scritto; la scelta resta per le andate successive finché non la cambi. */
const coppie = f => Object.keys((f && f.andate) || {}).sort();
const sigleIn = t => [...new Set(String(t || '').match(C.sigRe) || [])];
const LIBERO = 'libero';
const tecnicaTipo = x => !x ? null : x === LIBERO ? 'libero' : C.S.has(x) ? 'sigla' : 'mia';
const usaMetronomo = x => x === 'MET' || x === 'CLIC';
function vinc(S, fid) {
  if (!S.vincoli) S.vincoli = {};
  if (!S.vincoli[fid]) S.vincoli[fid] = {};
  return S.vincoli[fid];
}
const varianteDi = (S, fid, rep) => vinc(S, fid)['r' + rep] || LIBERO;
const varianteNome = x => !x || x === LIBERO ? 'nessuna' : x;
/* Tecniche scritte a mano già usate, per proporle di nuovo. */
function tecnicheMie() {
  const s = new Set(); [...D.sessioni, ...(D.sessione_aperta ? [D.sessione_aperta] : [])].forEach(x => (x.log || []).forEach(l => [l.vincolo_rep2, l.vincolo_rep3].forEach(t => { if (tecnicaTipo(t) === 'mia') s.add(t); })));
  Object.values((D.sessione_aperta && D.sessione_aperta.vincoli) || {}).forEach(v => [v.r2, v.r3].forEach(t => { if (tecnicaTipo(t) === 'mia') s.add(t); }));
  return [...s].sort((a, b) => a.localeCompare(b, 'it'));
}
/* Istruzione di Rep 2 o Rep 3 per la variante scelta. */
function varianteBody(f, x, rep) {
  const sugg = f && f.andate && coppie(f).some(k => (f.andate[k] || {})['rep' + rep])
    ? `<details class="sub2"><summary>Suggerimenti del catalogo per questo frammento</summary><div>${coppie(f).map(k => (f.andate[k] || {})['rep' + rep] ? `<span class="vlabel">Andata ${esc(k)}</span>` + fmtText(f.andate[k]['rep' + rep]) : '').join('')}<p class="small muted">Solo una guida: la variante la scegli tu.</p></div></details>` : '';
  if (!x || x === LIBERO) return `<span class="vlabel">Nessuna variante</span><p>Suoni il passaggio senza una tecnica particolare. Puoi sceglierne una con «Scegli variante».</p>` + sugg;
  if (tecnicaTipo(x) === 'mia') return `<span class="vlabel">Tecnica tua</span><p><b>${esc(x)}</b></p>` + sugg;
  const s = C.S.get(x) || {};
  return `<span class="vlabel">Variante</span><span class="txt"><span class="line"><button type="button" class="sig" data-sigla="${esc(x)}">${esc(x)}</button> · ${esc(s.nome || '')}</span></span>${fmtText(s.come_si_fa)}`
    + (usaMetronomo(x) ? `<p class="small muted">Alla fine puoi segnare i bpm del metronomo; non è obbligatorio.</p>` : '') + sugg;
}
/* Nome corto di un vincolo del catalogo (serve solo per leggere le voci registrate fino alla 3.4). */
function vincNome(f, k, rep, giro) {
  const t = String((((f && f.andate) || {})[k] || {})[rep] || '').trim(); if (!t) return '—';
  const s = sigleIn(t); if (s.length) return s.join(' + ');
  const m = t.match(/^come in andata\s*(\d)/i);
  if (m && m[1] !== k && !giro) return vincNome(f, m[1], rep, true);
  const riga = t.split('\n')[0].replace(/^bb?\.\s*\d[^:]{0,30}:\s*/, '');
  return riga.length <= 34 ? riga.replace(/[.:;,]$/, '') : riga.slice(0, 32).replace(/\s+\S*$/, '') + '…';
}
/* Che cosa scrivere nel registro: la variante di ogni Rep fatta. */
function vincLog(e, S, fid, fatte) {
  const v = vinc(S, fid);
  if (fatte >= 2) e.vincolo_rep2 = v.r2 || LIBERO;
  if (fatte >= 3) e.vincolo_rep3 = v.r3 || LIBERO;
}
function vincLogTesto(l) {
  if (!l.coppia && !l.vincolo_rep2 && !l.vincolo_rep3) return '';
  if (l.coppia || l.errore) {   // voci fino alla 3.4: coppia del catalogo o vincolo scelto dopo la diagnosi
    const f = fr(l.frammento), n = (rep, x) => x || (l.coppia ? vincNome(f, l.coppia, rep) : '—');
    const e = l.errore && (M3.errori || []).find(x => x.id === l.errore);
    return (l.vincolo_rep2 || l.vincolo_rep3 ? 'scelto dopo la diagnosi' : 'coppia ' + l.coppia) + `: ${n('rep2', l.vincolo_rep2)} / ${n('rep3', l.vincolo_rep3)}` + (e ? ` (${e.errore.toLowerCase()})` : '');
  }
  const a = l.vincolo_rep2, b = l.vincolo_rep3;
  if ((!a || a === LIBERO) && (!b || b === LIBERO)) return 'nessuna variante';
  return `Rep 2: ${varianteNome(a)}` + (b ? ` · Rep 3: ${varianteNome(b)}` : '');
}
/* 3.7.1: il suggerimento del catalogo per l'andata in corso torna in vista nella Rep 2 e nella Rep 3, con le sue sigle
   da toccare per usarle. Resta un suggerimento: la variante la scegli tu (regola della 3.5). */
function suggAndata(f, a, rep) {
  const ks = coppie(f).filter(k => ((f.andate || {})[k] || {})['rep' + rep]); if (!ks.length) return null;
  const k = ks.includes(String(a)) ? String(a) : ks[(a - 1) % ks.length], t = f.andate[k]['rep' + rep];
  return { k, t, sigle: sigleIn(t) };
}
function suggRiga(S, f, rep) {
  const g = suggAndata(f, S.pos.a, rep); if (!g) return '';
  const cur = varianteDi(S, f.id, rep);
  return `<div class="sugg"><span class="vlabel">Suggerito · andata ${esc(g.k)}</span><p>${fmtText(g.t)}</p>${g.sigle.length ? `<div class="sigrow">${g.sigle.map(x => `<button class="sigpick ${x === cur ? 'on' : ''}" data-act="usasugg" data-rep="${rep}" data-s="${esc(x)}"><b>${esc(x)}</b><span>${x === cur ? 'in uso' : 'usa'}</span></button>`).join('')}</div>` : ''}</div>`;
}
/* Scelta della variante di una Rep: nessuna, una sigla (anche partendo dall'errore trovato) o una tecnica tua. */
function varianteSheet(S, fid, rep, after) {
  const f = fr(fid); if (!f) return;
  const v = vinc(S, fid), cur = v['r' + rep] || LIBERO, errs = M3.errori || [];
  const done = x => { v['r' + rep] = x; save(); if (after) after(); else { closeSheet(); render(); } };
  const sigBtn = s => `<button class="sigpick ${s === cur ? 'on' : ''}" data-pick="${esc(s)}"><b>${esc(s)}</b><span>${esc((C.S.get(s) || {}).nome || '')}</span></button>`;
  openSheet(`<h2>Variante di Rep ${rep}</h2>
    <p class="small muted" style="margin-top:-6px">bb. ${esc(f.battute)} · vale anche per le andate dopo</p>
    <button class="btn two ${cur === LIBERO ? 'on' : ''}" data-pick="${LIBERO}"><b>Nessuna variante${cur === LIBERO ? ' (in uso)' : ''}</b><span>Rep ${rep} senza una tecnica particolare</span></button>
    ${(g => g && g.sigle.length ? `<div class="label" style="margin-top:12px">Suggerite dal catalogo · andata ${esc(g.k)}</div><div class="sigrow">${g.sigle.map(sigBtn).join('')}</div>` : '')(S.pos ? suggAndata(f, S.pos.a, rep) : null)}
    <details class="sub2"><summary>Suggerimenti dall'errore trovato</summary><div>${errs.map(e => `<div class="errsug"><span>${esc(e.errore)}</span><div class="sigrow">${e.sigle.map(sigBtn).join('')}</div></div>`).join('')}</div></details>
    <div class="label" style="margin-top:12px">Tutte le sigle</div>
    <div class="sigrow">${C.sigle.map(s => sigBtn(s.sigla)).join('')}</div>
    <div class="field" style="margin-top:12px"><label for="vtx">Oppure una tecnica tua</label><input type="text" id="vtx" list="vtl" value="${esc(tecnicaTipo(cur) === 'mia' ? cur : '')}" placeholder="es. ritmi puntati" enterkeyhint="done"></div>
    <datalist id="vtl">${tecnicheMie().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <button class="btn" id="vtok">Usa la mia tecnica</button>
    <button class="btn" id="vno">Annulla</button>`, sh => {
    $$('[data-pick]', sh).forEach(b => b.addEventListener('click', () => done(b.dataset.pick)));
    const usa = () => { const t = $('#vtx', sh).value.trim(); if (!t) { toast('Scrivi la tecnica, oppure scegli una sigla'); $('#vtx', sh).focus(); return; } done(C.S.has(t.toUpperCase()) ? t.toUpperCase() : t); };
    $('#vtok', sh).addEventListener('click', usa);
    $('#vtx', sh).addEventListener('keydown', e => { if (e.key === 'Enter') usa(); });
    $('#vno', sh).addEventListener('click', () => { if (after) after(); else closeSheet(); });
  });
}
/* Per ogni variante usata: in quanti giorni, e di quanto è cambiato in media lo stato del test
   dal giorno in cui l'hai usata al giorno di studio successivo (4.2: in stati; prima in punti di voto). */
function vincoliStats(h) {
  const giorni = new Map();
  h.forEach(l => {
    const g = giorni.get(l.data) || { labs: new Set(), voto: null };
    if (l.coppia || l.errore) { const t = vincLogTesto(l); if (t) g.labs.add(t); }
    else [l.vincolo_rep2, l.vincolo_rep3].forEach(x => { if (x && x !== LIBERO) g.labs.add(x); });
    if (l.test && typeof l.voto === 'number') g.voto = statoVoto({ v: l.voto, s: l.stato }).liv;
    giorni.set(l.data, g);
  });
  const ds = [...giorni.keys()].sort(), m = new Map();
  ds.forEach((d, i) => {
    const g = giorni.get(d), next = i + 1 < ds.length ? giorni.get(ds[i + 1]) : null;
    g.labs.forEach(lab => {
      const x = m.get(lab) || { n: 0, tot: 0, delta: 0 }; x.n++;
      if (g.voto != null && next && next.voto != null) { x.tot++; x.delta += next.voto - g.voto; }
      m.set(lab, x);
    });
  });
  return [...m.entries()];
}
/* Ultimi bpm segnati con MET o CLIC (e, per le voci fino alla 3.4, il tempo di Rep 4). */
const bpmDi = l => l.bpm_rep3 != null ? l.bpm_rep3 : l.bpm_rep2 != null ? l.bpm_rep2 : null;
function lastBpm(fid) {
  const all = [...D.sessioni, ...(D.sessione_aperta ? [D.sessione_aperta] : [])];
  for (let j = all.length - 1; j >= 0; j--) { const L = all[j].log || []; for (let i = L.length - 1; i >= 0; i--) if (L[i].frammento === fid && bpmDi(L[i]) != null) return bpmDi(L[i]); }
  return null;
}
/* Bpm facoltativi dopo una Rep con MET o CLIC: si può sempre andare avanti senza. */
function bpmSheet(S, rep, next) {
  const fid = S.circuiti[S.pos.c].slot[S.pos.s].frammento, prev = lastBpm(fid), pre = S.cur.bpm && S.cur.bpm[rep] != null ? S.cur.bpm[rep] : prev;
  const x = varianteDi(S, fid, rep);
  openSheet(`<h2>Metronomo (${esc(x)})</h2>
    <div class="field"><label for="bpm">A quanti bpm? Facoltativo, serve solo a seguire la velocità del passaggio.</label>
      <div class="row" style="align-items:center"><button class="ib stepb" data-step="-2" aria-label="Meno 2">−</button>
      <input type="number" id="bpm" inputmode="numeric" min="1" max="400" value="${pre != null ? esc(pre) : ''}" class="bignum">
      <button class="ib stepb" data-step="2" aria-label="Più 2">+</button></div>
      <p class="small muted" style="margin:6px 0 0">${prev != null ? `Ultimo valore: ${esc(prev)} bpm (già inserito qui sopra).` : 'Nessun valore precedente per questo frammento.'}</p></div>
    <button class="btn primary xl" id="bpok">Salva e vai avanti</button>
    <button class="btn" id="bpno">Avanti senza bpm</button>`, sh => {
    const inp = $('#bpm', sh);
    $$('[data-step]', sh).forEach(b => b.addEventListener('click', () => { inp.value = Math.max(1, (Number(inp.value) || 60) + Number(b.dataset.step)); }));
    const fine = val => { S.cur.bpm = Object.assign({}, S.cur.bpm || {}); if (val == null) delete S.cur.bpm[rep]; else S.cur.bpm[rep] = val; save(); next(); };
    $('#bpok', sh).addEventListener('click', () => { const v = Number(inp.value); fine(inp.value !== '' && v > 0 ? Math.round(v) : null); });
    $('#bpno', sh).addEventListener('click', () => fine(null));
  });
}

/* ================= CUCITURA E PROVA ================= */
/* Scelta di brano e tratto (dal frammento… al frammento…) per la cucitura e la prova. */
function sezioneCfg(cfg) {
  const min = cfg.tipo === 'cucitura' ? 2 : 1;
  // un brano con più estratti compare una volta per estratto: cucitura e prova restano dentro un estratto
  const brani = C.braniVis.flatMap(b => (sezioniDi(b.id).length ? sezioniDi(b.id) : ['']).map(z => ({ id: b.id, sez: z, nome: b.nome + (z ? ' · ' + z : '') }))).filter(x => listaSezione(cfg.tipo, x.id, x.sez).length >= min);
  if (!brani.length) return null;
  if (!brani.some(x => x.id === cfg.sb && x.sez === (cfg.ssez || ''))) { cfg.sb = brani[0].id; cfg.ssez = brani[0].sez; cfg.sda = cfg.sa = null; }
  const list = listaSezione(cfg.tipo, cfg.sb, cfg.ssez);
  let i0 = list.findIndex(f => f.id === cfg.sda), i1 = list.findIndex(f => f.id === cfg.sa);
  if (i0 < 0) i0 = 0;
  if (i1 < 0) i1 = cfg.tipo === 'cucitura' ? Math.min(list.length - 1, i0 + 2) : list.length - 1;
  if (i1 < i0) i1 = i0;
  if (cfg.tipo === 'cucitura' && i1 === i0) { if (i0 < list.length - 1) i1 = i0 + 1; else i0 = i1 - 1; }
  cfg.sda = list[i0].id; cfg.sa = list[i1].id;
  return { brani, list, i0, i1 };
}
function sezioneHtml(cfg) {
  const z = sezioneCfg(cfg);
  if (!z) return `<div class="empty"><b>Nessun brano adatto</b><span>Servono frammenti del catalogo con le battute.</span></div>`;
  const opt = (f, cur) => `<option value="${esc(f.id)}" ${f.id === cur ? 'selected' : ''}>bb. ${esc(f.battute)}${f.titolo ? ' · ' + esc(f.titolo) : ''}</option>`;
  const n = z.i1 - z.i0 + 1, tutto = z.i0 === 0 && z.i1 === z.list.length - 1;
  return `<section class="card">
    <div class="field"><label for="sb">Brano</label><select class="sel" id="sb" style="width:100%">${z.brani.map((b, i) => `<option value="${i}" ${b.id === cfg.sb && b.sez === (cfg.ssez || '') ? 'selected' : ''}>${esc(b.nome)}</option>`).join('')}</select></div>
    <div class="field"><label for="sda">Dal frammento</label><select class="sel" id="sda" style="width:100%">${z.list.map(f => opt(f, cfg.sda)).join('')}</select></div>
    <div class="field"><label for="sa">Al frammento</label><select class="sel" id="sa" style="width:100%">${z.list.map(f => opt(f, cfg.sa)).join('')}</select></div>
    ${cfg.tipo === 'prova' && !tutto ? `<button class="link" id="stutto">${cfg.ssez ? 'Tutto l\'estratto' : 'Tutto il brano'}</button>` : ''}
    <p class="small muted" style="margin:6px 0 0">${cfg.tipo === 'cucitura' ? `${n} frammenti consecutivi · ${n - 1} ${n - 1 === 1 ? 'giuntura' : 'giunture'}` : `bb. ${primaBattuta(z.list[z.i0])}–${ultimaBattuta(z.list[z.i1])} · ${n} ${n === 1 ? 'frammento' : 'frammenti'}${tutto ? (cfg.ssez ? ' (tutto l\'estratto)' : ' (tutto il brano)') : ''}`}</p>
  </section>`;
}
function sezioneBind() {
  const cfg = D.bozza.cfg, z = sezioneCfg(cfg), set = (k, v) => { cfg[k] = v; save(); render(); };
  ['sda', 'sa'].forEach(id => { const el = $('#' + id); if (el) el.addEventListener('change', () => set(id, el.value)); });
  const sb = $('#sb'); if (sb && z) sb.addEventListener('change', () => { const x = z.brani[Number(sb.value)]; if (!x) return; cfg.sb = x.id; cfg.ssez = x.sez; cfg.sda = cfg.sa = null; save(); render(); });
  const t = $('#stutto'); if (t) t.addEventListener('click', () => { const l = listaSezione(cfg.tipo, cfg.sb, cfg.ssez); cfg.sda = l[0].id; cfg.sa = l[l.length - 1].id; save(); render(); });
}
function startSezione(tipo, ids, brano) {
  if (ids.length < (tipo === 'cucitura' ? 2 : 1)) { toast('Scegli almeno due frammenti consecutivi'); return; }
  const now = Date.now(); navDepth = 0;
  D.sessione_aperta = { tipo, id: 's' + now.toString(36), data: todayStr(), inizio: new Date(now).toISOString(), brano, frammenti: ids, circuiti: [],
    pos: { g: 0, r: 1 }, cur: newCur(), log: [], timer: { sess: 0, slot: 0, since: now, seen: now } };
  save(); replaceTo('#run');
}
const voceVuota = () => ({ circuito: null, andata: null, etichetta: null, frammento: null, rep_completate: null, rep1_pulita: null, diagnosi: '', tempo_rep4: null, arresto: false, drop_out: false });
function tratto(ids) {
  const a = fr(ids[0]), b = fr(ids[ids.length - 1]); if (!a || !b) return '';
  const sa = sezioneDi(a), sb = sezioneDi(b);
  return sa !== sb ? `${sa} b. ${primaBattuta(a)} – ${sb} b. ${ultimaBattuta(b)}` : `${sa ? sa + ' · ' : ''}bb. ${primaBattuta(a)}–${ultimaBattuta(b)}`;
}

/* ---- cucitura ---- */
function cucFinalize(S, passi) {
  fold(S.timer);
  const g = S.pos.g, e = Object.assign(voceVuota(), { cucitura: true, etichetta: 'G' + (g + 1), da: S.frammenti[g], a: S.frammenti[g + 1], brano: S.brano,
    secondi: Math.round(S.timer.slot), passi, giuntura_pulita: S.cur.giuntura == null ? null : S.cur.giuntura, note: S.cur.note });
  if (passi || e.secondi >= 5) S.log.push(e);
  S.timer.slot = 0; S.cur = newCur();
}
function cucNext(S) {
  if (S.pos.g + 1 >= S.frammenti.length - 1) { S.pos.r = 1; S.timer.slot = 0; closeSession(); return; }
  S.pos = { g: S.pos.g + 1, r: 1 }; save(); render();
}
function renderCuc(S) {
  const T = S.timer, running = !!T.since, n = S.frammenti.length - 1, g = S.pos.g, r = S.pos.r, a = fr(S.frammenti[g]), b = fr(S.frammenti[g + 1]);
  if (!a || !b) { closeSession(); return; }
  app.innerHTML = `<div class="runh ${running ? '' : 'paused'}">
    <div class="l1"><span class="grow">Cucitura · giuntura ${g + 1} di ${n}</span><button class="ib" data-act="runmenu" aria-label="Menu della sessione">⋯</button></div>
    <div class="l2">${esc(branoNome(S.brano))}</div>
    <div class="l3"><b class="bat">${esc(a.battute)}</b>→ <b class="bat">${esc(b.battute)}</b></div>
    <div class="progrow"><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${g}" aria-label="Avanzamento della sessione"><span style="width:${(g / n * 100).toFixed(1)}%"></span></div><span>giuntura ${g + 1} di ${n}</span></div>
    <div class="timers"><span>Giuntura <b id="t-slot">${fmtClock(T.slot + tRun(T))}</b></span><span>Sessione <b id="t-sess">${fmtClock(T.sess + tRun(T))}</b></span>
      <button class="ib pausebtn" data-act="pause">${running ? 'Pausa' : 'Riprendi'}</button></div></div>
  <main class="wrap" style="padding-bottom:calc(200px + env(safe-area-inset-bottom))">
    ${pausedBanner(S)}
    <div class="repnum">${r === 1 ? 'Giuntura' : 'Di fila'}<small>passo ${r} di 2</small></div>
    <div class="instr">${r === 1 ? `<span class="txt"><span class="line"><span class="bb">${esc(giunturaTesto(a, b))}</span></span></span>${fmtText(AVV.cucitura_giuntura)}`
      : `<span class="txt"><span class="line"><span class="bb">bb. ${esc(a.battute)} e bb. ${esc(b.battute)}</span></span></span>${fmtText(AVV.cucitura_fila)}`}</div>
    <details class="sub2" ${S.cur.note ? 'open' : ''}><summary>Note${S.cur.note ? ' ✎' : ''}</summary><div><textarea id="note" placeholder="Annotazioni su questa giuntura">${esc(S.cur.note)}</textarea></div></details>
    <details class="sub2"><summary>I due frammenti</summary><div><p><b class="bat">${esc(a.battute)}</b>${esc(a.titolo)}</p><p style="margin-bottom:0"><b class="bat">${esc(b.battute)}</b>${esc(b.titolo)}</p></div></details>
  </main>
  <div class="bar"><div class="inner">
    <div class="sec"><button class="btn" data-act="cucback" ${r > 1 || g > 0 ? '' : 'disabled'}>${r > 1 ? '‹ Torna alla giuntura' : '‹ Giuntura precedente'}</button><button class="btn" data-act="cucskip">Salta ›</button></div>
    <button class="btn primary fatto" data-act="fatto">Fatto<small>${r === 1 ? 'poi: i due frammenti di fila' : 'poi: giuntura pulita?' + (g + 1 < n ? '' : ' · fine della sessione')}</small></button>
  </div></div>`;
  $('#note').addEventListener('input', e => { S.cur.note = e.target.value; save(); });
  runTicker(S);
}
function cucFatto(S) {
  if (S.pos.r === 1) { S.pos.r = 2; save(); render(); return; }
  openSheet(`<h2>Giuntura pulita?</h2>
    <div class="yn"><button class="si ${S.cur.giuntura === true ? 'on' : ''}" data-yn="1">Sì</button><button class="no ${S.cur.giuntura === false ? 'on' : ''}" data-yn="0">No</button></div>
    <button class="btn primary xl" id="gok">Avanti</button>
    <p class="small muted" style="margin:0;text-align:center">La risposta è facoltativa.</p>`, sh => {
    $$('[data-yn]', sh).forEach(b => b.addEventListener('click', () => {
      const v = b.dataset.yn === '1'; S.cur.giuntura = S.cur.giuntura === v ? null : v; save();
      $$('[data-yn]', sh).forEach(x => x.classList.toggle('on', S.cur.giuntura === (x.dataset.yn === '1')));
    }));
    $('#gok', sh).addEventListener('click', () => { cucFinalize(S, 2); cucNext(S); });
  });
}
function cucBack() {
  const S = D.sessione_aperta; if (!S || S.tipo !== 'cucitura') return;
  if (S.pos.r > 1) { S.pos.r = 1; save(); render(); return; }
  if (S.pos.g === 0) return;
  fold(S.timer);
  const last = S.log[S.log.length - 1], g = S.pos.g - 1, cur = S.timer.slot;
  if (last && last.cucitura && last.etichetta === 'G' + (g + 1)) { S.log.pop(); S.cur = Object.assign(newCur(), { giuntura: last.giuntura_pulita, note: last.note || '' }); S.timer.slot = (last.secondi || 0) + cur; }
  else S.cur = newCur();
  S.pos = { g, r: 2 }; save(); render();
}
async function cucSkip() {
  const S = D.sessione_aperta; if (!S || S.tipo !== 'cucitura') return;
  if (!(await ask({ title: 'Saltare questa giuntura?', text: 'Passi subito alla successiva. Il tempo fatto finora resta registrato.', ok: 'Salta la giuntura' }))) return;
  if (D.sessione_aperta !== S) return;
  resumeIfPaused(S); cucFinalize(S, S.pos.r - 1); cucNext(S);
}

/* ---- prova ---- */
function provaFinalize(S) {
  fold(S.timer);
  const sec = Math.round(S.timer.slot);
  if (sec >= 1) S.log.push(Object.assign(voceVuota(), { prova: true, brano: S.brano, da: S.frammenti[0], a: S.frammenti[S.frammenti.length - 1], frammenti: [...S.frammenti], secondi: sec, sporchi: null, note: S.cur.note }));
  S.timer.slot = 0; S.cur = newCur();
}
function renderProva(S) {
  const T = S.timer, running = !!T.since, n = S.frammenti.length;
  app.innerHTML = `<div class="runh ${running ? '' : 'paused'}"><div class="l1"><span class="grow">Prova</span><button class="ib" data-act="runmenu" aria-label="Menu della sessione">⋯</button></div>
    <div class="timers"><span>Sessione <b id="t-sess">${fmtClock(T.sess + tRun(T))}</b></span><button class="ib pausebtn" data-act="pause">${running ? 'Pausa' : 'Riprendi'}</button></div></div>
  <main class="wrap" style="padding-bottom:calc(110px + env(safe-area-inset-bottom))">
    ${pausedBanner(S)}
    <div class="label" style="margin-top:14px">Prova · una sola volta</div>
    <div class="cur-b">${esc(branoNome(S.brano))}</div>
    <div style="font-size:var(--t-lg);font-weight:700" class="bat">${esc(tratto(S.frammenti))}</div>
    <div class="small muted">${n} ${n === 1 ? 'frammento' : 'frammenti'}</div>
    <div class="bigclock" id="t-big" style="margin-top:10px">${fmtClock(T.slot + tRun(T))}</div>
    <div class="hint" style="margin-top:14px">${fmtText(AVV.prova)}</div>
    <details class="sub2" ${S.cur.note ? 'open' : ''}><summary>Note${S.cur.note ? ' ✎' : ''}</summary><div><textarea id="note" placeholder="Annotazioni sulla prova">${esc(S.cur.note)}</textarea></div></details>
  </main>
  <div class="bar"><div class="inner"><button class="btn primary fatto" data-act="fatto">Fine della prova<small>poi: riepilogo e riascolto</small></button></div></div>`;
  $('#note').addEventListener('input', e => { S.cur.note = e.target.value; save(); });
  runTicker(S, T2 => { const b = $('#t-big'); if (b) b.textContent = fmtClock(T2.slot + tRun(T2)); });
}
/* Riascolto di una prova: i frammenti con punti sporchi passano a Sufficiente e tornano dopo la sua pausa. */
function provaVoce(ses) { return ses && (ses.log || []).find(l => l.prova); }
function provaCard(ses) {
  const e = provaVoce(ses); if (!e) return '';
  const fatto = Array.isArray(e.sporchi);
  return `<section class="card"><div class="label">Riascolto della prova</div>
    <p class="small" style="margin:6px 0 10px">${fatto ? (e.sporchi.length ? `Punti sporchi in ${e.sporchi.length} ${e.sporchi.length === 1 ? 'frammento' : 'frammenti'}: ${e.sporchi.map(id => 'bb. ' + esc(frLabel(id))).join(', ')}. Sono da ripassare.` : 'Riascolto fatto: nessun punto sporco.')
      : 'Riascolta la registrazione e segna i frammenti con punti sporchi: compaiono in «Da ripassare oggi».'}</p>
    <button class="btn ${fatto ? '' : 'primary'}" style="margin:0" data-act="go" data-h="#prova/${esc(ses.id)}">${fatto ? 'Modifica il riascolto' : 'Segna i punti sporchi'}</button></section>`;
}
SCREENS.prova = sid => {
  const ses = D.sessioni.find(s => s.id === sid), e = provaVoce(ses); if (!e) { replaceTo('#history'); return; }
  const cur = new Set(e.sporchi || []), nN = (e.frammenti || []).filter(id => eNuovo(id)).length;   // 3.7: i nuovi non ricevono voti
  app.innerHTML = header('Riascolto della prova', `${branoNome(e.brano)} · ${tratto(e.frammenti || [])}`, '#summary/' + sid) + `<main class="wrap" style="padding-bottom:calc(120px + env(safe-area-inset-bottom))">
    <p class="lead">Riascoltando la registrazione, spunta i frammenti in cui senti un punto sporco. Passano a «${esc((STATO.get(VOTO.prova_sporco_stato) || STATI[0]).nome)}» (se erano più avanti) e tornano in «Da ripassare» dopo ${fmtGiorni(pausaPartenza(STATO.get(VOTO.prova_sporco_stato) || STATI[0]))} o prima.</p>
    ${nN ? `<p class="small muted">${nN} ${nN === 1 ? 'frammento nuovo non compare' : 'frammenti nuovi non compaiono'}: non ricevono voti.</p>` : ''}
    <section class="card">${(e.frammenti || []).map(id => { const f = fr(id); return f && !eNuovo(id) ? `<div class="frow"><label class="chk"><input type="checkbox" data-sp="${esc(id)}" ${cur.has(id) ? 'checked' : ''} aria-label="Punto sporco in ${esc(f.battute)}"></label><div class="fbody"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo)}<span class="fmeta">${esc(votoTesto(id) || 'ancora nessun voto')}</span></div></div>` : ''; }).join('')}</section>
  </main><div class="bar"><div class="inner"><button class="btn primary xl" id="spok">Conferma il riascolto</button></div></div>`;
  $('#spok').addEventListener('click', () => {
    const sp = $$('input[data-sp]').filter(i => i.checked).map(i => i.dataset.sp).filter(id => !eNuovo(id));
    // una prova si può rivedere: prima si tolgono i voti che questa prova aveva già dato
    D.riascolti = D.riascolti.filter(v => !(v.fonte === 'prova' && v.sid === sid));
    e.sporchi = sp; sp.forEach(id => { const i = infoVoto(id); if (!i || i.liv > LIV(VOTO.prova_sporco_stato)) setVotoStato(id, VOTO.prova_sporco_stato, 'prova', { sid }); });
    save(); toast(sp.length ? `${sp.length} ${sp.length === 1 ? 'frammento' : 'frammenti'} da ripassare` : 'Nessun punto sporco'); goBack('#summary/' + sid);
  });
};
