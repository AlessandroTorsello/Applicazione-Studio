/* ================= ANALISI (5.0) =================
   La sezione che ha preso il posto di «Sigle e regole» nella barra in basso (chiesta da Alessandro il 22/12/2026), con tre
   schede: Carico (48-carico.js), Brani (la mappa di ogni brano) e Passaggi (chi è fermo, che cosa unire o dividere, l'elenco).
   Storico tiene solo le sessioni. */
function analisiSeg(cur) {
  analisiTab = cur;
  return `<div class="seg wide" role="tablist">${[['carico', 'Carico'], ['tutti', 'Brani'], ['frammenti', 'Passaggi']].map(([h, l]) => `<button data-act="tab" data-h="#${h}" class="${cur === h ? 'on' : ''}" role="tab" aria-selected="${cur === h}">${l}</button>`).join('')}</div>`;
}
SCREENS.analisi = () => replaceTo(hashTab('analisi'));
/* Secondi e ultimo giorno di studio per frammento. */
function studioPerFrammento() {
  const m = new Map();
  allSessions().forEach(s => (s.log || []).forEach(l => { if (!l.frammento || l.live) return; const x = m.get(l.frammento) || { sec: 0, last: '', bpm: null }; x.sec += l.secondi || 0; if (s.data >= x.last) x.last = s.data; if (bpmDi(l) != null) x.bpm = bpmDi(l); else if (l.tempo_rep4 != null) x.bpm = l.tempo_rep4; m.set(l.frammento, x); }));
  return m;
}
const minutiDi = (ids, S) => fmtMinRound(ids.reduce((a, id) => a + ((S.get(id) || {}).sec || 0), 0));

/* ---- Brani: la mappa ----
   Una casella per ogni passaggio consolidato, in ordine di partitura: prima battuta, stato, giorni dall'ultimo voto. Le battute che
   non sono in nessun passaggio non si segnalano: quelle nascoste le ha nascoste lui apposta. */
const ZONA = 3, SETTIMANE = 4;
/* Zone ferme: almeno ZONA passaggi attaccati, tutti con l'ultimo voto sotto Quasi (un mai votato interrompe la zona). */
function zoneFerme(list, M) {
  const out = []; let z = [];
  const chiudi = () => { if (z.length >= ZONA) out.push(z); z = []; };
  list.forEach(f => {
    const x = M.get(f.id), giu = x && !almenoQuasi(statoVoto(x.ultimo)), p = z[z.length - 1];
    if (!giu || (p && (primaBattuta(f) > ultimaBattuta(p) + 1 || sezioneDi(f) !== sezioneDi(p)))) chiudi();
    if (giu) z.push(f);
  });
  chiudi(); return out;
}
const bbZona = z => batt(primaBattuta(z[0]), ultimaBattuta(z[z.length - 1]));
/* Quanti passaggi erano almeno Quasi il giorno d, su quelli già votati. */
function quotaQuasi(list, M, d) {
  let n = 0, ok = 0;
  list.forEach(f => { const x = M.get(f.id); if (!x) return; let u = null; for (const e of x.storia) { if (e.d > d) break; u = e; } if (u) { n++; if (almenoQuasi(statoVoto(u))) ok++; } });
  return { n, ok };
}
function mappaHtml(list, M, zone) {
  const inZona = new Set(zone.flat().map(f => f.id));
  return `<div class="mappa">${list.map(f => {
    const x = M.get(f.id), u = x && x.ultimo, s = u && statoVoto(u), g = u && giorniDa(u), b = primaBattuta(f), lab = `bb. ${f.battute}: ${s ? `${s.nome}, ${g === 0 ? 'oggi' : g === 1 ? 'ieri' : g + ' giorni fa'}` : 'mai votato'}`;
    return `<button class="${s ? '' : 'mai'}${inZona.has(f.id) ? ' zona' : ''}" ${s ? `style="${vcVars(tintaLiv(s.liv))}"` : ''} data-act="go" data-h="#frag/${esc(encodeURIComponent(f.id))}" aria-label="${esc(lab)}"><b>${b < 1e9 ? b : '·'}</b><span>${s ? esc((s.breve || s.nome)[0]) + ' ' + g : '–'}</span></button>`; }).join('')}</div>`;
}
/* Andamento: quota di almeno Quasi nelle ultime quattro settimane, un punto a settimana (solo con almeno 5 passaggi votati). */
function andamento(list, M) {
  const t = todayStr(), p = Array.from({ length: SETTIMANE + 1 }, (_, i) => quotaQuasi(list, M, dayAdd(t, -7 * (SETTIMANE - i)))).map((q, i) => ({ i, v: q.n >= 5 ? q.ok / q.n : null }));
  const v = p.filter(x => x.v != null); if (v.length < 2) return '';
  const W = 72, H = 26, X = i => 4 + i * (W - 8) / SETTIMANE, Y = q => H - 4 - q * (H - 8), u = v[v.length - 1], pc = q => Math.round(q * 100) + '%', da = SETTIMANE - v[0].i;
  return `<div class="and"><span class="small muted">${pc(v[0].v)} ${da === 1 ? 'una settimana fa' : da + ' settimane fa'}, oggi ${pc(u.v)}</span><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path class="z" d="M4 ${H - 4}H${W - 4}M4 4H${W - 4}"/><polyline points="${v.map(x => X(x.i).toFixed(1) + ',' + Y(x.v).toFixed(1)).join(' ')}"/><circle cx="${X(u.i)}" cy="${Y(u.v).toFixed(1)}" r="3"/></svg></div>`;
}
/* 4.4: tutti i brani con tutti i frammenti, in ordine di battuta; da qui si apre la pagina del frammento e si mette o
   toglie il ciclo intensivo (solo consolidati). 5.0: sopra l'elenco, la mappa. */
const openTutti = new Set();
const cicloBtn = fid => eNuovo(fid) ? '<span class="tag" style="align-self:center">nuovo</span>'
  : `<button class="cychip${D.cicli[fid] ? ' on' : ''}" data-act="ciclo" data-id="${esc(fid)}">${D.cicli[fid] ? `Intensivo ${D.cicli[fid].n}+${D.cicli[fid].m}` : 'Intensivo'}</button>`;
SCREENS.tutti = () => {
  const S = studioPerFrammento(), VM = mappaVoti(), G = giorniStudio(), t = todayStr(); let decimi = false;
  const body = perGruppo(C.braniVis.filter(b => !b.solo_tempo && C.frammenti.some(f => f.brano === b.id)), b => {
    const list = tuttiDi(b.id), cons = list.filter(f => !eNuovo(f.id)), zone = zoneFerme(cons, VM), q = quotaQuasi(cons, VM, t), nI = list.filter(f => D.cicli[f.id]).length;
    const sez = sezioniDi(b.id), and = andamento(cons, VM), eta = cons.map(f => VM.get(f.id)).filter(Boolean).map(x => giorniDa(x.ultimo));
    if (and && dayAdd(t, -7 * SETTIMANE) < DECIMI) decimi = true;
    const nuovi = list.length - cons.length, mai = cons.length - q.n;
    return `<section class="card brm"><div class="cardh"><b class="grow">${esc(b.nome)}</b>${q.n ? `<span class="small"><b>${q.ok}</b> su ${q.n} almeno Quasi</span>` : ''}</div>
      ${and}
      ${cons.length ? (sez.length ? sez.filter(z => cons.some(f => sezioneDi(f) === z)).map(z => `<div class="small muted" style="margin-top:8px">${esc(z)}</div>${mappaHtml(cons.filter(f => sezioneDi(f) === z), VM, zone)}`).join('') : mappaHtml(cons, VM, zone)) : ''}
      ${zone.map(z => `<p class="small" style="margin:0 0 6px"><b class="bat">${bbZona(z)}</b>zona ferma: ${z.length} passaggi attaccati sotto Quasi, ${minutiDi(z.map(f => f.id), S)}</p>`).join('')}
      <p class="small muted" style="margin:0 0 8px">${[eta.length ? `voti di ${(x => x === 1 ? 'un giorno' : x + ' giorni')(Math.round(eta.reduce((a, x) => a + x, 0) / eta.length))} fa in media` : '', mai ? `${mai} mai ${mai === 1 ? 'votato' : 'votati'}` : '', nuovi ? `${nuovi} ${nuovi === 1 ? 'nuovo' : 'nuovi'}` : ''].filter(Boolean).join(' · ')}</p>
      <details class="sub2" style="margin:0" data-tutti="${esc(b.id)}" ${openTutti.has(b.id) ? 'open' : ''}><summary>Elenco dei passaggi <span class="pill">${list.length}</span>${nI ? ` <span class="tag">${nI} intensivo</span>` : ''}</summary><div>
      ${list.map(f => { const tx = votoTesto(f.id, VM, G), m = (S.get(f.id) || {}).sec;
        return `<div class="frow"${votoStyle(f.id, VM)}><button class="fbody" data-act="go" data-h="#frag/${esc(encodeURIComponent(f.id))}"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo || '')}${m || tx ? `<span class="fmeta">${[m ? fmtMinRound(m) : '', tx].filter(Boolean).map(esc).join(' · ')}</span>` : ''}</button>${cicloBtn(f.id)}</div>`; }).join('')}
    </div></details></section>`;
  });
  app.innerHTML = topbar('Analisi', 'Ogni brano, passaggio per passaggio') + `<main class="wrap tabbed">${analisiSeg('tutti')}
    <p class="small muted" style="margin:0 0 10px">Una casella per ogni passaggio consolidato: prima battuta, stato (${[...STATI].reverse().map(s => esc((s.breve || s.nome)[0])).join(', ')}), giorni dal voto. Tratteggiata: mai votato. Bordo pieno: zona ferma.${decimi ? ' Le percentuali di prima del 2 dicembre vengono da voti in decimi.' : ''}</p>
    ${body}</main>` + tabs('analisi');
  $$('details[data-tutti]').forEach(d => d.addEventListener('toggle', () => { d.open ? openTutti.add(d.dataset.tutti) : openTutti.delete(d.dataset.tutti); })); gruppiToggle();
};
const DECIMI = '2026-12-02';   // primo giorno con i voti a stati (4.2)

/* ---- Passaggi: chi è fermo, che cosa unire o dividere, elenco ---- */
const FERMO = 3;
/* Fermi: gli ultimi FERMO voti tutti sotto Quasi. Dal più costoso in minuti. */
function passaggiFermi(M, S) {
  return C.frammenti.filter(f => { const x = !C.hidden.has(f.brano) && !eNuovo(f.id) && M.get(f.id); return x && x.storia.length >= FERMO && x.storia.slice(-FERMO).every(e => !almenoQuasi(statoVoto(e))); })
    .sort((a, b) => ((S.get(b.id) || {}).sec || 0) - ((S.get(a.id) || {}).sec || 0));
}
const ORDINI = [['recenti', 'Recenti'], ['minuti', 'Minuti'], ['voto', 'Voto']], QUANTI = 25;
let fragOrd = 'recenti', fragTutti = false;
const openPass = new Set();
SCREENS.frammenti = () => {
  const S = studioPerFrammento(), VM = mappaVoti(), G = giorniStudio(), fermi = passaggiFermi(VM, S), unire = coppieDaUnire(VM), scese = unioniScese(VM);
  const liv = id => VM.has(id) ? statoVoto(VM.get(id).ultimo).liv : 9, ord = new Map(C.brani.map((b, i) => [b.id, i]));
  const perBrano = (a, b) => { const x = fr(a), y = fr(b); return !x || !y ? 0 : (ord.get(x.brano) - ord.get(y.brano)) || primaBattuta(x) - primaBattuta(y); };
  const list = [...S.entries()].sort((a, b) => fragOrd === 'minuti' ? b[1].sec - a[1].sec : fragOrd === 'voto' ? liv(a[0]) - liv(b[0]) || perBrano(a[0], b[0]) : b[1].last.localeCompare(a[1].last));
  const mostra = fragTutti ? list : list.slice(0, QUANTI);
  const acc = (k, tit, n, html) => `<details class="acc" data-pass="${k}" ${openPass.has(k) ? 'open' : ''}><summary><span class="grow">${tit}</span><span class="pill">${n}</span></summary><div class="accbody">${html}</div></details>`;
  app.innerHTML = topbar('Analisi', 'Chi è fermo, che cosa unire, tutti gli studiati') + `<main class="wrap tabbed">${analisiSeg('frammenti')}
    ${scese.map(({ f, x, u }) => `<section class="card"><p style="margin:0 0 8px"><b class="bat">${esc(f.battute)}</b>${esc(branoBreve(f.brano))}: unito il ${esc(fmtDayMonth(x.data))}, ora ${esc(statoVoto(u).nome)}.</p>${dividiBtns(f, x, u)}</section>`).join('')}
    ${acc('fermi', 'Fermi', fermi.length, fermi.length ? `<p class="small muted" style="margin:0 0 8px">Tre voti di fila sotto Quasi. In tutto ${minutiDi(fermi.map(f => f.id), S)}.</p>${fermi.map(f => { const x = VM.get(f.id);
      return `<div class="frow"${votoStyle(f.id, VM)}><button class="fbody" data-act="go" data-h="#frag/${esc(encodeURIComponent(f.id))}"><b class="bat">${esc(f.battute)}</b>${esc(f.titolo || '')}<span class="fmeta">${[branoBreve(f.brano), minutiDi([f.id], S), x.storia.slice(-FERMO).map(e => (s => s.breve || s.nome)(statoVoto(e))).join(', ')].map(esc).join(' · ')}</span></button>${cicloBtn(f.id)}</div>`; }).join('')}`
      : '<p class="small muted" style="margin:0">Nessun passaggio ha tre voti di fila sotto Quasi.</p>')}
    ${acc('unire', 'Da unire', unire.length, unire.length ? `<p class="small muted" style="margin:0 0 8px">Vicini e almeno Quasi da due voti. Uniti occupano uno slot invece di due; se poi scendono ti propongo di dividerli.</p>${unire.map(({ f, n, t }) => `<div class="un"><span class="grow"><b class="bat">${esc(f.battute)} + ${esc(n.battute)}</b><span class="small muted">${esc(branoBreve(f.brano))} · ${t} battute</span></span><button class="btn inline" data-act="unionino" data-a="${esc(f.id)}" data-b="${esc(n.id)}">No</button><button class="btn inline primary" data-act="unisci" data-id="${esc(f.id)}">Unisci</button></div>`).join('')}`
      : '<p class="small muted" style="margin:0">Nessuna coppia: servono due passaggi vicini, tutti e due almeno Quasi da due voti.</p>')}
    ${list.length ? `<div class="cardh" style="margin:18px 0 8px"><span class="label">Studiati · ${list.length}</span><div class="seg small">${ORDINI.map(([v, l]) => `<button data-act="fragord" data-v="${v}" class="${fragOrd === v ? 'on' : ''}" aria-pressed="${fragOrd === v}">${l}</button>`).join('')}</div></div>` : ''}
    ${mostra.map(([id, x]) => { const f = fr(id); return `<button class="dayrow" data-act="go" data-h="#frag/${encodeURIComponent(id)}"><div class="d"><span><span class="bat">${esc(f ? f.battute : id)}</span>${esc(f ? f.titolo : '')}</span><span>${fmtMinRound(x.sec)}</span></div><div class="small muted">${[f ? branoBreve(f.brano) : '', VM.has(id) && VM.get(id).ultimo.d === x.last ? '' : 'studiato ' + fmtAgo(x.last), x.bpm != null ? x.bpm + ' bpm' : '', VM.has(id) ? votoTesto(id, VM, G) : ''].filter(Boolean).map(esc).join(' · ')}</div></button>`; }).join('')
      || '<div class="empty"><b>Ancora nessun dato</b><span>Qui compaiono i passaggi studiati nei circuiti, con i minuti e il voto.</span></div>'}
    ${mostra.length < list.length ? `<button class="btn" data-act="fragtutti">Mostra anche gli altri ${list.length - mostra.length}</button>` : ''}
  </main>` + tabs('analisi');
  $$('details[data-pass]').forEach(d => d.addEventListener('toggle', () => { d.open ? openPass.add(d.dataset.pass) : openPass.delete(d.dataset.pass); }));
};
/* Un passaggio unito che è sceso sotto Quasi: dividerlo di nuovo, o lasciarlo unito fino al prossimo voto. */
const dividiBtns = (f, x, u) => `<div class="row"><button class="btn" style="margin:0" data-act="lasciaunito" data-id="${esc(f.id)}" data-d="${esc(u.d)}">Lascia unito</button><button class="btn primary" style="margin:0" data-act="dividi" data-id="${esc(f.id)}">Dividi: ${esc(x.da.map(y => y.battute).join(' e '))}</button></div>`;
