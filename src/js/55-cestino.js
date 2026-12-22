/* ================= CESTINO (5.0) =================
   Una sessione lunga scartata per sbaglio non si poteva riavere. Ora le sessioni scartate o
   eliminate restano CESTINO_G giorni in D.cestino = [{ il, data, tipo: 'scartata' | 'eliminata', ses, riascolti, rinvii }], con i voti e
   gli spostamenti che dipendevano da loro. «Annulla» subito dopo le rimette dov'erano; dal cestino tornano nello Storico. */
const CESTINO_G = 30;
/* «12 slot, 8 voti, 45 min»: quello che si perde. */
function contenutoTesto(s) {
  const l = s.log || [], aperta = !!s.timer, slot = l.filter(x => x.frammento || x.etichetta).length, voti = l.filter(x => x.test && typeof x.voto === 'number').length + (aperta && s.cur && s.cur.test && s.cur.voto != null ? 1 : 0);
  const sec = aperta ? s.timer.sess + tRun(s.timer) : totals(l).tot;
  return [slot ? `${slot} slot` : '', voti ? (voti === 1 ? '1 voto' : voti + ' voti') : '', fmtMinRound(sec)].filter(Boolean).join(', ');
}
function pulisciCestino() {
  const da = dayAdd(todayStr(), -CESTINO_G), n = D.cestino.length;
  D.cestino = D.cestino.filter(x => (x.data || '') > da);
  return D.cestino.length !== n;
}
/* Toglie la sessione (aperta o salvata) da dov'è e la mette nel cestino. */
function nelCestino(tipo, ses) {
  pulisciCestino();
  D.cestino.push({ il: new Date().toISOString(), data: todayStr(), tipo, ses, riascolti: D.riascolti.filter(v => v.sid === ses.id), rinvii: D.rinvii.filter(x => x.lezione === ses.id) });
  D.riascolti = D.riascolti.filter(v => v.sid !== ses.id);   // i voti di una prova spariscono con lei
  D.rinvii = D.rinvii.filter(x => x.lezione !== ses.id);     // 4.6: i passaggi spostati da una lezione tornano dove erano
  if (tipo === 'scartata') { D.sessione_aperta = null; if (ses.rimasti_prima) D.rimasti = ses.rimasti_prima; }
  else D.sessioni = D.sessioni.filter(x => x.id !== ses.id);
  save();
}
/* Rimette una sessione al suo posto. riapri = «Annulla» subito dopo aver scartato: la sessione torna in corso, in pausa;
   altrimenti (o se intanto ne è partita un'altra) va nello Storico. */
function dalCestino(id, riapri) {
  const i = D.cestino.findIndex(x => x.ses.id === id); if (i < 0) return;
  const v = D.cestino.splice(i, 1)[0], S = v.ses, aperta = v.tipo === 'scartata';
  D.riascolti.push(...(v.riascolti || [])); D.rinvii.push(...(v.rinvii || []));
  if (aperta && riapri && !D.sessione_aperta) {
    D.sessione_aperta = S; if (S.rimasti_prima) riprendiRimasti(S);
    save(); navDepth = 0; replaceTo('#run'); toast('Sessione di nuovo aperta, in pausa'); return;
  }
  const ses = aperta ? Object.assign(chiudiVoce(S), { fine: v.il }) : S;
  D.sessioni.push(ses); D.sessioni.sort((a, b) => (a.data + (a.inizio || '')).localeCompare(b.data + (b.inizio || '')));
  save(); navDepth = 0; replaceTo('#summary/' + ses.id); toast('Sessione recuperata');
}
async function scarta() {
  const S = D.sessione_aperta; if (!S) return;
  if (!(await ask({ title: 'Scartare la sessione?', text: `${contenutoTesto(S)}. Non entra nello storico; resta ${CESTINO_G} giorni nel cestino, in fondo a Storico.`, ok: 'Scarta', danger: true })) || D.sessione_aperta !== S) return;
  fold(S.timer); S.timer.since = null;
  nelCestino('scartata', S); navDepth = 0; replaceTo('#home');
  setTimeout(() => toastAzione('Sessione scartata', 'Annulla', () => dalCestino(S.id, true)), 60);
}
async function eliminaSessione(id) {
  const s = D.sessioni.find(x => x.id === id); if (!s) return;
  if (!(await ask({ title: 'Eliminare questa sessione?', text: `${sesTipo(s)} del ${fmtDateShort(s.data)}: ${contenutoTesto(s)}. Esce dallo storico; resta ${CESTINO_G} giorni nel cestino, in fondo a Storico.`, ok: 'Elimina la sessione', danger: true }))) return;
  nelCestino('eliminata', s); navDepth = 0; replaceTo('#day/' + s.data);
  setTimeout(() => toastAzione('Sessione eliminata', 'Annulla', () => dalCestino(s.id)), 60);
}
const cestinoBtn = () => D.cestino.length ? `<button class="btn" data-act="cestino">Cestino · ${D.cestino.length === 1 ? '1 sessione' : D.cestino.length + ' sessioni'}</button>` : '';
function cestinoSheet() {
  if (!D.cestino.length) { closeSheet(); render(); return; }
  openSheet(`<h2>Cestino</h2><p class="small muted" style="margin:-6px 0 4px">Ogni sessione resta ${CESTINO_G} giorni, poi si cancella da sola.</p>
    ${[...D.cestino].reverse().map(x => `<div class="logi"><div><b>${esc(fmtDateShort(x.ses.data))}</b> · ${esc(sesTipo(x.ses))}, ${x.tipo} ${esc(fmtAgo(x.data))}</div><div class="muted">${esc(contenutoTesto(x.ses))}</div>
      <button class="link" data-act="recupera" data-id="${esc(x.ses.id)}">Recupera</button> · <button class="link" data-act="svuota" data-id="${esc(x.ses.id)}">Cancella ora</button></div>`).join('')}
    <button class="btn" data-act="closesheet" style="margin-top:12px">Chiudi</button>`);
}
async function svuotaUna(id) {
  const x = D.cestino.find(y => y.ses.id === id); if (!x) return;
  if (await ask({ title: 'Cancellare per sempre?', text: `${sesTipo(x.ses)} del ${fmtDateShort(x.ses.data)}: ${contenutoTesto(x.ses)}. Non si può annullare.`, ok: 'Cancella', danger: true })) { D.cestino = D.cestino.filter(y => y !== x); save(); render(); if (D.cestino.length) cestinoSheet(); }
  else cestinoSheet();
}
