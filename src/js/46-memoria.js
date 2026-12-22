/* ================= MEMORIA DI OGNI PASSAGGIO (5.1) =================
   Chiesto da Alessandro il 22/12/2026: un algoritmo «tipo mini FSRS» (quello di Anki), tarato su quest'app e sul pianoforte,
   in cui la pausa dipende da tutto lo storico: Lento e poi Quasi non vale quanto Quasi e basta. Prende il posto del passo F della
   5.0, che a un passaggio risalito dava la stessa pausa di uno mai sceso.
   «Tiene» = era almeno Quasi e al ritest a freddo lo è ancora. Come in FSRS la probabilità di tenere cala nel tempo lungo una
   curva di potenza, e ogni passaggio ha la sua memoria m = { a, b }:
     tenuta dopo t giorni   R = (1 + t / b) ^ -a
     stabilità              S = b × (0,9^(-1/a) - 1), i giorni dopo i quali R vale 90%
     pausa                  k × b × (r^(-1/a) - 1), i giorni dopo i quali R scende alla retention desiderata r (k dipende dallo stato)
   a è la difficoltà (quante volte è caduto, le più recenti di più), b il tempo che ha dimostrato di reggere. A ogni voto (memPasso):
   - quello che si sapeva pesa la metà ogni MEM.mezza giorni: il passaggio intanto cambia;
   - tiene: b cresce dei giorni passati. Quindi conta poco dopo tre giorni e molto dopo tre settimane (effetto distanza);
   - cade sotto Quasi: a sale di «cala» e del b in più resta solo una parte;
   - sotto Quasi, e ci resta: a sale un po', di più se lo stato è più basso; un ritest dopo un giorno conta meno;
   - torna o resta almeno Quasi: una parte della difficoltà in più si perdona, tutta quella prevista solo se R era già calata.
   Perché non FSRS com'è: FSRS-6 ha 21 parametri imparati da ripassi di flashcard, qui i ritest sono qualche centinaio. Questa forma
   (rischio di caduta diverso da passaggio a passaggio, che i ritest correggono poco per volta) ne ha pochi, e i principali li tara
   taraMemoria sui voti dell'utente: stabilità di un primo Quasi, peso di una caduta e di una conferma, Pronto, un fattore per brano.
   Niente si salva per passaggio: tutto si ricava dai voti. Si salva solo la taratura (D.memoria). Parametri in metodo_v3.json
   (voto.memoria); prove e limiti in SPEC § 26. */
const MEM = Object.assign({ stato: 'quasi', curva: 0.5, stabilita: 14, voto: { pronto: -0.1, quasi: 0, lento: 0.15, inciampa: 0.35, non_regge: 0.5 },
  cala: 0.7, tiene: 1, resta: 0.5, perdona: 0.3, pieno: 0.15, fermo: 5, mezza: 45, min: 0.3, max: 2.5,
  pausa: { pronto: 1.5, quasi: 1, lento: 0.8, inciampa: 0.3 }, minimo: { lento: 6 }, tetto: { lento: 10, inciampa: 4 }, pausa_max: 30, pausa_prima: 21, conferma: 7,
  taratura: { scala: 0.6, brano: 0.4, altri: 0.4, eta: 90, minimo: 20, ogni: 14, nuovi: 40 } }, VOTO.memoria || {});
const LIM_PAUSA = [7, 120];
const pausaMax = () => { const n = Math.round(Number(D.impostazioni.pausa_max)); return n >= LIM_PAUSA[0] && n <= LIM_PAUSA[1] ? n : MEM.pausa_max; };
const almenoQuasi = s => s.liv >= LIV(MEM.stato), sopraQuasi = s => s.liv > LIV(MEM.stato);
const elev = (r, a) => Math.pow(r, -1 / a) - 1;
/* La taratura in vigore: quella salvata, oppure i valori di partenza. s = stabilità di un primo Quasi; brani = fattori per brano. */
const taraBase = () => ({ s: MEM.stabilita, cala: MEM.cala, tiene: MEM.tiene, pronto: MEM.pausa.pronto, brani: {} });
const tara = () => D.memoria || taraBase();
/* Parametri per i passaggi di un brano (senza brano: quello medio). */
const memPar = (bid, T = tara()) => ({ b0: T.s * (T.brani[bid] || 1) / elev(RET_RIF, MEM.curva), cala: T.cala, tiene: T.tiene, pronto: T.pronto });
const memBrano = fid => { const f = fr(fid); return f ? f.brano : null; };
const memR = (m, t) => Math.pow(1 + t / m.b, -m.a);
const tempoMem = (s, t, p) => sopraQuasi(s) ? t / p.pronto : t;   // un Pronto parte più in alto: ci mette di più a scendere sotto Quasi
const memPrima = (s, p) => ({ a: MEM.curva + (MEM.voto[s.id] || 0), b: p.b0 });
/* Memoria dopo un ritest: sa e sb = stato prima e dopo, t = giorni passati. */
function memPasso(m, sa, sb, t, p) {
  const T = tempoMem(sa, t, p), R = memR(m, T), q = Math.pow(0.5, t / MEM.mezza), e = MEM.voto[sb.id] || 0;
  let a = (m.a - MEM.curva) * q, b = (m.b - p.b0) * q;
  if (almenoQuasi(sb)) {
    if (a > 0) a *= 1 - MEM.perdona * Math.min(1, (1 - R) / MEM.pieno);
    if (almenoQuasi(sa)) b += T * p.tiene;
    a += e;
  } else if (almenoQuasi(sa)) { a += p.cala + e - MEM.voto.lento; b *= MEM.resta; }
  else a += e * Math.min(1, t / MEM.fermo);
  return { a: Math.min(MEM.max, Math.max(MEM.min, MEM.curva + a)), b: p.b0 + b };
}
/* Che cosa dice un voto rispetto a quello prima. Muovono la memoria solo tiene, cala, sale e fermo. */
const MUOVE = new Set(['tiene', 'cala', 'sale', 'fermo']);
function esitoDi(a, b) {
  if (b.capo) return 'unione';
  if (!a) return null;
  if (a.mem || b.mem) return 'memoria';
  if (a.uniti || b.uniti) return 'uniti';
  const sa = statoVoto(a), sb = statoVoto(b);
  if (almenoQuasi(sa)) return almenoQuasi(sb) ? 'tiene' : a.v - b.v >= 1 - 1e-9 ? 'cala' : 'pari';   // tra due voti in decimi mezzo punto è rumore
  return sb.liv > sa.liv ? 'sale' : 'fermo';
}
/* Percorre i voti di un passaggio (uno per giorno, in ordine). Per ognuno: g = giorni dal voto prima, esito, R = tenuta che si
   prevedeva quel giorno (solo se era almeno Quasi), m = memoria dopo il voto, prov = ha già tenuto dopo almeno MEM.conferma giorni. */
function lineaDi(storia, p) {
  let m = null, prov = false;
  return storia.map((b, k) => {
    const a = k ? storia[k - 1] : null, g = a ? giorniTra(a.d, b.d) : null, esito = esitoDi(a, b); let R = null;
    if (!a || b.capo) { m = memPrima(statoVoto(b), p); prov = false; }
    else if (MUOVE.has(esito)) {
      const sa = statoVoto(a); if (almenoQuasi(sa)) R = memR(m, tempoMem(sa, g, p));
      m = memPasso(m, sa, statoVoto(b), g, p); if (esito === 'tiene' && g >= MEM.conferma) prov = true;
    }
    return { g, esito, R, m, prov };
  });
}
/* Giorni dopo i quali la tenuta scende alla retention r, prima dei tetti. Sotto Quasi la difficoltà vale almeno quanto a un primo voto
   con quello stato: serve ai voti a memoria e a quelli dati da uniti, che cambiano lo stato ma non la memoria. */
const pausaPiena = (s, r, m) => Math.max(1, Math.round((sopraQuasi(s) ? tara().pronto : MEM.pausa[s.id] || 1) * m.b
  * elev(r == null ? retDesiderata() : r, almenoQuasi(s) ? m.a : Math.max(m.a, MEM.curva + (MEM.voto[s.id] || 0)))));
/* Pausa di uno stato per un passaggio con memoria m. Sotto Quasi c'è un tetto (il passaggio va ripreso presto) e Non regge torna il
   giorno dopo. Lento ha anche un minimo: ritestato prima di 6 giorni sale meno spesso (SPEC § 26); con una retention oltre il 90% il
   minimo si accorcia in proporzione. Finché il passaggio non ha tenuto almeno una volta (prov) non supera MEM.pausa_prima. */
const pausaMin = (s, r) => Math.max(1, Math.round((MEM.minimo[s.id] || 1) * Math.min(1, Math.log(r == null ? retDesiderata() : r) / Math.log(RET_RIF))));
const pausaMem = (s, r, m, prov) => s.liv === 0 ? s.pausa || 1 : Math.min(Math.max(pausaPiena(s, r, m), pausaMin(s, r)), MEM.tetto[s.id] || Infinity, pausaMax(), prov ? Infinity : MEM.pausa_prima);
/* Pausa dopo un primo voto (di un brano, o in media). */
const pausaPartenza = (s, r, bid) => pausaMem(s, r, memPrima(s, memPar(bid)), false);
/* Pausa dopo un voto (voce di mappaVoti, che porta m e prov del passaggio in quel momento). */
const pausaDi = (u, fid) => pausaMem(statoVoto(u), retDi(fid), u.m, !!u.prov);
/* I tre numeri che si vedono, come nelle informazioni di una carta di Anki. */
const stabilita = (m, s) => m.b * elev(RET_RIF, m.a) * (sopraQuasi(s) ? tara().pronto : 1);
const difficolta = (m, bid) => Math.min(10, Math.max(1, 4 * Math.pow(m.a / MEM.curva, 0.75) / Math.sqrt(tara().brani[bid] || 1)));
const tenutaDopo = (u, t) => memR(u.m, tempoMem(statoVoto(u), t, tara()));

/* ---- taratura ----
   I ritest che contano: chi era almeno Quasi, senza voti a memoria. Si cercano i parametri che li rendono più probabili, tenuti
   vicino ai valori di partenza (massimo a posteriori, come fa l'ottimizzatore di FSRS): con pochi ritest si muovono poco, con molti
   decidono loro. I ritest vecchi pesano la metà ogni MEM.taratura.eta giorni. */
const LIM_TARA = { s: [-2, 1.2], cala: [-1, 1], tiene: [-1.2, 1.2], pronto: [-0.4, 1.1], brano: [-1, 1] };
function ritestPerBrano() {
  const t = todayStr(), per = new Map(); let n = 0;
  mappaVoti().forEach((x, fid) => {
    const bid = memBrano(fid); if (!bid || x.storia.length < 2) return;
    let utili = 0;
    const l = x.storia.map((b, k) => { const a = k ? x.storia[k - 1] : null, sa = a && statoVoto(a), u = b.R != null; if (u) utili++;
      return { capo: !a || b.capo, muove: MUOVE.has(b.esito), u, sa, sb: statoVoto(b), g: b.g, w: u ? Math.pow(0.5, giorniTra(b.d, t) / MEM.taratura.eta) : 0 }; });
    if (!utili) return;
    n += utili; if (!per.has(bid)) per.set(bid, []); per.get(bid).push(l);
  });
  return { n, per };
}
function sorpresa(liste, p) {   // quanto i ritest sono improbabili con questi parametri (-log verosimiglianza)
  let L = 0;
  liste.forEach(l => { let m = null; l.forEach(x => {
    if (x.capo) { m = memPrima(x.sb, p); return; }
    if (!x.muove) return;
    if (x.u) { const R = Math.min(0.9999, Math.max(1e-4, memR(m, tempoMem(x.sa, x.g, p)))); L -= x.w * Math.log(almenoQuasi(x.sb) ? R : 1 - R); }
    m = memPasso(m, x.sa, x.sb, x.g, p);
  }); });
  return L;
}
/* Minimo di f tra a e b (sezione aurea). */
function minimo(f, a, b) {
  const g = (Math.sqrt(5) - 1) / 2; let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d);
  for (let i = 0; i < 16; i++) { if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); } }
  return (a + b) / 2;
}
function calcolaTaratura(per) {
  const Z = MEM.taratura, base = taraBase(), T = taraBase(), sigma = { s: Z.scala, cala: Z.altri, tiene: Z.altri, pronto: Z.altri };
  const tutto = () => { let L = 0; per.forEach((l, bid) => L += sorpresa(l, memPar(bid, T))); return L; };
  per.forEach((_, bid) => T.brani[bid] = 1);
  for (let giro = 0; giro < 4; giro++) {
    Object.keys(sigma).forEach(k => { T[k] = base[k] * Math.exp(minimo(z => { T[k] = base[k] * Math.exp(z); return tutto() + z * z / (2 * sigma[k] * sigma[k]); }, ...LIM_TARA[k])); });
    per.forEach((l, bid) => { T.brani[bid] = Math.exp(minimo(z => { T.brani[bid] = Math.exp(z); return sorpresa(l, memPar(bid, T)) + z * z / (2 * Z.brano * Z.brano); }, ...LIM_TARA.brano)); });
  }
  const r3 = x => Math.round(x * 1000) / 1000;
  return { s: r3(T.s), cala: r3(T.cala), tiene: r3(T.tiene), pronto: r3(T.pronto), brani: Object.fromEntries(Object.entries(T.brani).map(([k, v]) => [k, r3(v)])) };
}
/* Tara di nuovo se è ora: la prima volta con almeno «minimo» ritest, poi dopo «ogni» giorni e con «nuovi» ritest in più.
   D.memoria = { v, d, n, s, cala, tiene, pronto, brani, prima: tarature precedenti }. Restituisce true se è cambiata; se succede da sola
   lo dice, perché le date cambiano (la prima volta lo spiegano le novità). */
const TARA_V = 1;
function taraMemoria(forza) {
  const { n, per } = ritestPerBrano(), t = todayStr(), Z = MEM.taratura, T = D.memoria;
  if (n < Z.minimo) return false;
  if (!forza && T && T.v === TARA_V && !(giorniTra(T.d, t) >= Z.ogni && n - T.n >= Z.nuovi)) return false;
  const prima = T ? [...(T.prima || []), { d: T.d, n: T.n, s: T.s, cala: T.cala, tiene: T.tiene, pronto: T.pronto }].slice(-24) : [];
  D.memoria = Object.assign({ v: TARA_V, d: t, n }, calcolaTaratura(per), { prima });
  D.bilancio = { giorno: null, voci: {} };   // le pause cambiano: le date spostate si ricalcolano
  PIANO = null; if (T && !forza) setTimeout(() => toast(`Pause ricalibrate su ${n} ritest`, 4000), 600);
  return true;
}
/* Una taratura letta da un salvataggio o da un backup: se non è a posto si rifà. */
function validaMemoria(x) {
  const ok = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
  if (!x || typeof x !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(x.d || '') || !ok(x.n, 0, 1e6) || !ok(x.s, 0.5, 100) || !ok(x.cala, 0.05, 5) || !ok(x.tiene, 0.05, 10) || !ok(x.pronto, 0.5, 10)) return null;
  if (!x.brani || typeof x.brani !== 'object') x.brani = {};
  Object.keys(x.brani).forEach(k => { if (!ok(x.brani[k], 0.1, 10)) delete x.brani[k]; });
  if (!Array.isArray(x.prima)) x.prima = [];
  return x;
}

/* Un voto è venuto dopo un momento registrato { data, ora } (unione o divisione)? Senza l'ora conta il giorno. */
const dopoDi = (e, x) => e.d > x.data || (e.d === x.data && (e.t || '') >= x.ora);

/* ---- voti dati a memoria ----
   Una sessione con molti voti e pochi secondi per slot non è un test: i voti valgono come stato, ma non dicono quanto il
   passaggio ha tenuto. L'app la riconosce da sola (memoria: 'auto'); dal riepilogo della sessione si cambia a mano. */
const MEMORIA = { voti: 10, secondi: 20 };
const aMemoria = s => !!s && (s.memoria === true || s.memoria === 'auto');
function sembraMemoria(s) {
  const l = (s.log || []).filter(x => x.frammento), n = l.filter(x => x.test && typeof x.voto === 'number').length;
  return n >= MEMORIA.voti && l.reduce((a, x) => a + (x.secondi || 0), 0) / l.length < MEMORIA.secondi;
}
/* Segna le sessioni che sembrano a memoria e che non hanno ancora una scelta; restituisce quante. */
function segnaMemoria(lista) { let n = 0; lista.forEach(s => { if (s.memoria == null && sembraMemoria(s)) { s.memoria = 'auto'; n++; } }); return n; }

/* ---- quando torna ---- */
/* «torna fra 24 giorni», dopo un voto appena dato (ciclo, rinvii e spostamenti compresi). */
function tornaTesto(fid) {
  const x = scadenza(fid); if (!x) return '';
  return x.rit < 0 ? `torna fra ${fmtGiorni(-x.rit)}` : 'da ripassare oggi';
}

/* ---- pagina del passaggio: i tre numeri, la prossima pausa stato per stato, ogni voto con la pausa che ne è uscita ---- */
const ESITI = { tiene: 'tiene', cala: 'cala', fermo: 'fermo', sale: 'sale', pari: 'mezzo punto in meno', memoria: 'a memoria: non sposta la pausa', unione: 'il primo da unito', uniti: 'dato al passaggio unito' };
/* Pausa che avrebbe se al prossimo test, t giorni dopo l'ultimo voto, prendesse lo stato s. */
function pausaSe(u, fid, s, t) {
  const sa = statoVoto(u), un = unioneDi(fid), r = retDi(fid);
  if (un && !dopoDi(u, un)) return pausaPartenza(s, r, memBrano(fid));   // appena unito: comincia una linea nuova
  if (u.mem || u.uniti) return pausaMem(s, r, u.m, u.prov);   // il prossimo voto non dirà quanto ha tenuto
  return pausaMem(s, r, memPasso(u.m, sa, s, t, memPar(memBrano(fid))), u.prov || (almenoQuasi(sa) && almenoQuasi(s) && t >= MEM.conferma));
}
function lineaHtml(iv, fid) {
  const st = iv.storia, u = iv.u, s = iv.s, bid = memBrano(fid), r = retDi(fid), R = r || retDesiderata(), p = pausaDi(u, fid), f = tara().brani[bid] || 1;
  const riga = (e, k) => {
    const x = statoVoto(e), S = stabilita(e.m, STATO.get(MEM.stato)), S0 = k ? stabilita(st[k - 1].m, STATO.get(MEM.stato)) : S, su = S > S0 * 1.02 ? ' ▲' : S < S0 * 0.98 ? ' ▼' : '';
    const det = [e.g ? 'dopo ' + fmtGiorni(e.g) : 'primo voto', e.esito ? ESITI[e.esito] : '', e.fonte === 'mano' ? 'a mano' : e.fonte === 'prova' ? 'prova' : ''].filter(Boolean).join(' · ');
    return `<div class="lnrow"><span class="lnd">${esc(fmtDayMonth(e.d))}</span><span class="vchip" style="${vcVars(tintaLiv(x.liv))}">${esc(x.breve || x.nome)}${e.s ? '' : ' ' + fmtV(e.v)}</span><span class="grow muted">${esc(det)}</span><b>${pausaDi(e, fid)} g${su}</b></div>`;
  };
  const righe = st.map(riga).reverse(), un = unioneDi(fid), attesa = un && un.torna && !dopoDi(u, un), piena = pausaPiena(s, r, u.m);
  const perche = s.liv === 0 ? ': Non regge torna sempre il giorno dopo' : piena < p ? `, il minimo per ${esc(s.breve || s.nome)}` : piena === p ? (almenoQuasi(s) ? `: torna quando la tenuta scende ${percArt('al', Math.round(R * 100))}` : '')
    : p === pausaMax() ? ', il massimo che hai scelto' : MEM.tetto[s.id] === p ? `, il massimo per ${esc(s.breve || s.nome)}` : ', il massimo finché non ha tenuto una volta';
  const testa = D.cicli[fid] ? 'Ora decide il ciclo intensivo.' : attesa ? `Appena unito: torna il ${esc(fmtDayMonth(un.torna))}, quando toccava al primo dei due, e comincia una linea sua.` : `Pausa di ${fmtGiorni(p)}${perche}.`;
  const t = Math.max(1, iv.g, p), num = (l, v) => `<div><div class="label">${l}</div><div class="statv">${v}</div></div>`;
  return `<div class="row stat3 mem3">${num('Stabilità', fmtGiorni(Math.max(1, Math.round(stabilita(u.m, s)))))}${num('Difficoltà', Math.round(difficolta(u.m, bid)) + ' su 10')}${almenoQuasi(s) ? num('Tenuta oggi', Math.round(tenutaDopo(u, iv.g) * 100) + '%') : ''}</div>
    <p class="small" style="margin:8px 0 2px">${testa}</p>
    ${D.cicli[fid] ? '' : `<p class="small muted" style="margin:0 0 6px">${iv.g >= p ? 'Se oggi voti' : 'Al prossimo test, se voti'}: ${[...STATI].reverse().map(x => `${esc(x.breve || x.nome)} <b class="n">${pausaSe(u, fid, x, t)} g</b>`).join(', ')}.</p>`}
    <div class="lnlist"><div class="lnrow lnh"><span class="lnd">Voto</span><span class="grow"></span><span>Pausa</span></div>${righe.slice(0, 5).join('')}</div>
    ${righe.length > 5 ? `<details class="sub2"><summary>Voti precedenti (${righe.length - 5})</summary><div class="lnlist">${righe.slice(5).join('')}</div></details>` : ''}
    <details class="sub2" style="margin-bottom:0"><summary>Come si calcola la pausa</summary><div class="small">${fmtText(AVV.memoria || '')}<p class="muted">Dopo un primo voto in questo brano, con retention ${Math.round(R * 100)}%: ${pausePartenza(r, bid)}.${Math.abs(f - 1) >= 0.05 ? ` Qui i passaggi cadono ${f < 1 ? 'più' : 'meno'} spesso della media: pause ${f < 1 ? 'più corte' : 'più lunghe'} ${percArt('del', Math.round(Math.abs(f - 1) * 100))}.` : ''}</p></div></details>`;
}
const pausePartenza = (r, bid) => [...STATI].reverse().map(s => `${esc(s.breve || s.nome)} ${pausaPartenza(s, r, bid)}`).join(', ');

/* ---- retention misurata ----
   Quanti ritest sono almeno Quasi, per stato di partenza. Solo voti a stati (dal 2/12/2026) e non a memoria. attesi = quanti ne
   prevede il modello (solo da Quasi in su: sotto non c'è niente da tenere). */
function tenutaMisurata() {
  const m = new Map(STATI.map(s => [s.id, { s, n: 0, ok: 0, attesi: almenoQuasi(s) ? 0 : null }]));
  mappaVoti().forEach(x => x.storia.forEach((b, k) => {
    const a = k ? x.storia[k - 1] : null; if (!a || !a.s || !b.s || !MUOVE.has(b.esito)) return;
    const y = m.get(statoVoto(a).id); y.n++; if (almenoQuasi(statoVoto(b))) y.ok++;
    if (b.R != null) y.attesi += b.R;
  }));
  return [...m.values()].reverse();
}
/* Gli stessi ritest per brano (anche quelli tra voti in decimi, come nella taratura), con il fattore del brano. */
function tenutaBrani() {
  const m = new Map();
  mappaVoti().forEach((x, fid) => { const bid = memBrano(fid); if (bid) x.storia.forEach(b => { if (b.R == null) return; const y = m.get(bid) || { bid, n: 0, ok: 0, f: tara().brani[bid] || 1 }; y.n++; if (b.esito === 'tiene') y.ok++; m.set(bid, y); }); });
  return [...m.values()].sort((a, b) => a.f - b.f);
}
/* Intervallo di Wilson al 95% per k successi su n. */
function wilson(k, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - e) / d), Math.min(1, (c + e) / d)];
}
