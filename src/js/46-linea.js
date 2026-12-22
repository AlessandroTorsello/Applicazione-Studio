/* ================= LINEA DI OGNI PASSAGGIO (5.0) =================
   Deciso da Alessandro il 22/12/2026: ogni passaggio matura e si dimentica a modo suo, quindi la pausa dopo un voto non
   è più la stessa per tutti i passaggi con quello stato (come in Anki, dove ogni carta segue la sua linea).
   La pausa dello stato (STATI, scalata dalla retention) è solo quella di partenza: il passo F del passaggio la allunga o
   la accorcia. F parte da 1 e si ricalcola ogni volta da tutti i voti del passaggio, in ordine di data:
   - tiene: era almeno Quasi e lo è ancora. F cresce, e di più se il passaggio è rimasto fermo a lungo (g giorni contro
     la pausa di partenza × F): una conferma dopo tre giorni dice poco, una dopo tre settimane molto;
   - cala: era almeno Quasi e scende sotto, di almeno un punto (tra due voti in decimi mezzo punto è rumore). F scende;
   - fermo: era sotto Quasi e non è salito. F scende poco, così torna un po' prima;
   - sale: era sotto Quasi e migliora. F non cambia: la pausa cresce già con lo stato.
   Sotto Quasi F può solo accorciare; Non regge resta 1 giorno. La pausa non supera «Pausa massima» (Analisi › Carico) e,
   finché il passaggio non ha tenuto almeno una volta, LINEA.pausa_prima. I voti dati a memoria (sessione con «memoria»)
   fissano lo stato ma non muovono F. Un passaggio nato da un'unione comincia una linea nuova al primo voto (capo, mappaVoti).
   Niente si salva: tutto si ricava dai voti. Parametri in metodo_v3.json (voto.linea). */
const LINEA = Object.assign({ stato: 'quasi', tiene: 0.12, cala: 0.7, fermo: 0.9, min: 0.35, max: 2.5, pausa_max: 30, pausa_prima: 21, conferma: 7 }, VOTO.linea || {});
const LIM_PAUSA = [7, 120];
const pausaMax = () => { const n = Math.round(Number(D.impostazioni.pausa_max)); return n >= LIM_PAUSA[0] && n <= LIM_PAUSA[1] ? n : LINEA.pausa_max; };
const almenoQuasi = s => s.liv >= LIV(LINEA.stato);
/* Percorre i voti di un passaggio (uno per giorno, in ordine) e per ognuno restituisce: g giorni dal voto prima, esito,
   F dopo il voto, prov = ha già tenuto almeno una volta dopo LINEA.conferma giorni. rho = fattore della retention. */
function lineaDi(storia, rho) {
  const q = STATO.get(LINEA.stato) || STATI[STATI.length - 1], tetto = Math.min(LINEA.max, Math.max(1, pausaMax() / (rho * q.pausa)));
  let F = 1, prov = false;
  return storia.map((b, k) => {
    const a = k ? storia[k - 1] : null, g = a ? giorniTra(a.d, b.d) : null; let esito = null;
    if (b.capo) { F = 1; prov = false; esito = 'unione'; }
    else if (a && (a.mem || b.mem)) esito = 'memoria';
    else if (a && (a.uniti || b.uniti)) esito = 'uniti';
    else if (a) {
      const sa = statoVoto(a), sb = statoVoto(b), base = sa.pausa;
      if (almenoQuasi(sa) && almenoQuasi(sb)) {
        esito = 'tiene'; if (g >= LINEA.conferma) prov = true;
        F *= 1 + LINEA.tiene * Math.min(2.5, (1 - Math.pow(RET_RIF, g / (base * F))) / (1 - RET_RIF));
      } else if (almenoQuasi(sa)) {
        esito = a.v - b.v >= 1 - 1e-9 ? 'cala' : 'pari';
        if (esito === 'cala') F *= Math.pow(LINEA.cala, Math.min(1, 2 * g / base));
      } else if (sb.liv > sa.liv) esito = 'sale';
      else { esito = 'fermo'; F *= Math.pow(LINEA.fermo, Math.min(1, g / base)); }
    }
    F = Math.min(tetto, Math.max(LINEA.min, F));
    return { g, esito, F, prov };
  });
}
/* Pausa di uno stato per un passaggio con passo F. Con F = 1 e prov = false è la pausa di partenza (un primo voto). */
function pausaLinea(s, r, F, prov) {
  if (s.liv === 0) return s.pausa;
  const p = Math.max(1, Math.round(s.pausa * fattoreRet(r) * (almenoQuasi(s) ? F : Math.min(1, F))));
  return Math.min(p, pausaMax(), prov ? Infinity : LINEA.pausa_prima);
}
const pausaPartenza = (s, r) => pausaLinea(s, r, 1, false);
/* Pausa dopo un voto (voce di mappaVoti, che porta F e prov del passaggio in quel momento). */
const pausaDi = (u, fid) => pausaLinea(statoVoto(u), retDi(fid), u.F == null ? 1 : u.F, !!u.prov);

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

/* ---- pagina del passaggio: ogni voto con i giorni passati, l'esito e la pausa ---- */
const ESITI = { tiene: 'tiene', cala: 'cala', fermo: 'fermo', sale: 'sale', pari: 'mezzo punto in meno', memoria: 'a memoria: non sposta la pausa', unione: 'il primo da unito', uniti: 'dato al passaggio unito' };
function lineaHtml(iv, fid) {
  const st = iv.storia, r = retDi(fid), u = iv.u, p = pausaDi(u, fid), p0 = pausaPartenza(iv.s, r);
  const riga = (e, k) => {
    const s = statoVoto(e), prima = k ? st[k - 1].F : 1, su = e.F > prima + 1e-6 ? ' ▲' : e.F < prima - 1e-6 ? ' ▼' : '';
    const det = [e.g ? 'dopo ' + fmtGiorni(e.g) : 'primo voto', e.esito ? ESITI[e.esito] : '', e.fonte === 'mano' ? 'a mano' : e.fonte === 'prova' ? 'prova' : ''].filter(Boolean).join(' · ');
    return `<div class="lnrow"><span class="lnd">${esc(fmtDayMonth(e.d))}</span><span class="vchip" style="${vcVars(tintaLiv(s.liv))}">${esc(s.breve || s.nome)}${e.s ? '' : ' ' + fmtV(e.v)}</span><span class="grow muted">${esc(det)}</span><b>${pausaDi(e, fid)} g${su}</b></div>`;
  };
  const righe = st.map(riga).reverse(), nome = esc(iv.s.breve || iv.s.nome);
  const un = unioneDi(fid), attesa = un && un.torna && !dopoDi(iv.u, un);
  const testa = D.cicli[fid] ? 'Ora decide il ciclo intensivo.' : attesa ? `Appena unito: torna il ${esc(fmtDayMonth(un.torna))}, quando toccava al primo dei due, e comincia una linea sua.` : iv.s.liv === 0 ? 'Non regge torna sempre il giorno dopo.'
    : p === p0 ? `Pausa di ${fmtGiorni(p)}, quella di partenza per ${nome}.` : `Pausa di ${fmtGiorni(p)}. ${nome} parte da ${p0}: ${p > p0 ? 'qui tiene, quindi si allunga' : 'qui è meno stabile, quindi si accorcia'}.`;
  return `<p class="small" style="margin:6px 0 4px">${testa}</p>
    <div class="lnlist"><div class="lnrow lnh"><span class="lnd">Voto</span><span class="grow"></span><span>Pausa</span></div>${righe.slice(0, 5).join('')}</div>
    ${righe.length > 5 ? `<details class="sub2"><summary>Voti precedenti (${righe.length - 5})</summary><div class="lnlist">${righe.slice(5).join('')}</div></details>` : ''}
    <details class="sub2" style="margin-bottom:0"><summary>Come si calcola la pausa</summary><div class="small">${fmtText(AVV.linea || '')}<p class="muted">Pause di partenza${r || retDesiderata() !== RET_RIF ? ` con retention ${Math.round((r || retDesiderata()) * 100)}%` : ''}: ${pausePartenza(r)}. Massimo ${pausaMax()} giorni.</p></div></details>`;
}
const pausePartenza = r => [...STATI].reverse().map(s => `${esc(s.breve || s.nome)} ${pausaPartenza(s, r)}`).join(', ');

/* ---- retention misurata ----
   Solo voti a stati (dal 2/12/2026) e non a memoria. «Tiene»: chi era almeno Quasi lo è ancora; chi era sotto Quasi non è
   sceso. attesi = quanti ne prevede la curva con la pausa che il passaggio aveva allora: se i due numeri si allontanano,
   vanno cambiati i parametri. */
function tenutaMisurata() {
  const m = new Map(STATI.map(s => [s.id, { s, n: 0, ok: 0, attesi: 0 }]));
  mappaVoti().forEach(x => x.storia.forEach((b, k) => {
    const a = k ? x.storia[k - 1] : null; if (!a || !a.s || !b.s || a.mem || b.mem || b.capo || a.uniti || b.uniti) return;
    const sa = statoVoto(a), sb = statoVoto(b), y = m.get(sa.id); if (!y) return;
    y.n++; if (sb.liv >= Math.min(sa.liv, LIV(LINEA.stato))) y.ok++;
    y.attesi += Math.pow(RET_RIF, b.g / (sa.pausa * (almenoQuasi(sa) ? a.F : Math.min(1, a.F))));
  }));
  return [...m.values()].reverse();
}
/* Intervallo di Wilson al 95% per k successi su n. */
function wilson(k, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - e) / d), Math.min(1, (c + e) / d)];
}
