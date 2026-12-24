/* 5.2: unione dei dati di due dispositivi (telefono e tablet) a tre vie (SPEC § 27).
   base = ultima versione che i due dispositivi avevano in comune (l'ultima sincronizzazione riuscita, o null la prima volta),
   loc = dati di questo dispositivo, rem = dati arrivati dall'altro. Si guarda che cosa è cambiato da ciascuna parte rispetto
   alla base: ciò che ha cambiato uno solo passa così com'è; ciò che hanno cambiato entrambi si unisce voce per voce
   (le sessioni per id, i voti per passaggio e ora, gli stati e i cicli per passaggio). Solo se entrambi hanno cambiato lo
   stesso valore in modo diverso vince il dispositivo salvato per ultimo, e la scelta finisce in «conflitti».
   Regola di prudenza: una voce cancellata da una parte e modificata dall'altra resta (si preferisce un doppione a un dato perso).
   Niente DOM qui: la funzione si prova anche da sola (tests/unione.js). */
const UNIONE = {
  /* chiavi che restano del dispositivo: la sessione che stai suonando, i circuiti in preparazione, l'aspetto */
  locali: ['sessione_aperta', 'bozza'],
  locali_impostazioni: ['tema', 'testo', 'stile', 'visto_versione', 'ultimo_export'],
  /* identità delle voci negli elenchi: due voci con la stessa identità sono la stessa cosa, anche se modificata */
  id: {
    sessioni: x => x.id,
    riascolti: x => x.frammento + '|' + (x.t || [x.data, x.fonte, x.voto, x.sid || ''].join('|')),
    storia_frammenti: x => (x.ora || x.data) + '|' + x.tipo + '|' + (x.frammento || x.id || x.brano || ''),
    rinvii: x => x.frammento + '|' + (x.ora || x.il),
    esiti_nuovi: x => x.frammento + '|' + (x.ora || x.data) + '|' + x.esito,
    da_testare: x => x.frammento,
    cestino: x => (x.ses && x.ses.id) + '|' + x.il,
    unioni_no: x => x.a + '|' + x.b,
    log: x => [x.circuito, x.andata, x.etichetta, x.frammento, x.inizio || x.t || x.ora || ''].join('|')
  },
  /* ordine dopo l'unione: cronologico, come se le voci fossero state aggiunte su un solo dispositivo */
  ordine: {
    sessioni: x => x.inizio || x.data || '',
    riascolti: x => x.t || x.data || '',
    storia_frammenti: x => x.ora || x.data || '',
    rinvii: x => x.ora || x.il || '',
    esiti_nuovi: x => x.ora || x.data || '',
    cestino: x => x.il || ''
  }
};
/* JSON con le chiavi in ordine: due oggetti uguali danno lo stesso testo */
function jsonStabile(x) {
  if (x === undefined) return 'undefined';
  if (x === null || typeof x !== 'object') return JSON.stringify(x);
  if (Array.isArray(x)) return '[' + x.map(jsonStabile).join(',') + ']';
  return '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + jsonStabile(x[k])).join(',') + '}';
}
const ugualeJ = (a, b) => a === b || jsonStabile(a) === jsonStabile(b);
const eOggetto = x => x != null && typeof x === 'object' && !Array.isArray(x);
/* identità di una voce di elenco: regola del nome dell'elenco, poi id, poi il valore stesso */
function idVoce(nome, x) {
  const f = UNIONE.id[nome];
  if (f && eOggetto(x)) { try { const k = f(x); if (k != null && !/^undefined\|?/.test(String(k))) return 'k:' + k; } catch (e) { } }
  if (eOggetto(x) && x.id != null) return 'i:' + x.id;
  return 'j:' + jsonStabile(x);
}
/* unisce tre versioni dello stesso valore; ctx = { vince: 'loc' | 'rem', conflitti: [] }; undefined = assente */
function unisci3(b, l, r, nome, perc, ctx) {
  if (ugualeJ(l, r)) return l;
  if (ugualeJ(b, l)) return r;   // ha cambiato solo l'altro (anche cancellando)
  if (ugualeJ(b, r)) return l;   // ha cambiato solo questo dispositivo
  /* cancellato da una parte, modificato dall'altra: resta la versione modificata */
  if (l === undefined) { ctx.conflitti.push({ dove: perc, scelto: 'tenuto', perche: 'cancellato qui, modificato sull\'altro' }); return r; }
  if (r === undefined) { ctx.conflitti.push({ dove: perc, scelto: 'tenuto', perche: 'cancellato sull\'altro, modificato qui' }); return l; }
  if (eOggetto(l) && eOggetto(r)) {
    const bb = eOggetto(b) ? b : {}, out = {};
    new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k => {
      const v = unisci3(bb[k], l[k], r[k], k, perc + '.' + k, ctx);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (Array.isArray(l) && Array.isArray(r)) return unisciElenchi(Array.isArray(b) ? b : [], l, r, nome, perc, ctx);
  ctx.conflitti.push({ dove: perc, scelto: ctx.vince, perche: 'cambiato su entrambi' });
  return ctx.vince === 'rem' ? r : l;
}
function unisciElenchi(b, l, r, nome, perc, ctx) {
  const mappa = a => { const m = new Map(); a.forEach(x => { let k = idVoce(nome, x); while (m.has(k)) k += '+'; m.set(k, x); }); return m; };
  const mb = mappa(b), ml = mappa(l), mr = mappa(r), out = [];
  [...new Set([...ml.keys(), ...mr.keys(), ...mb.keys()])].forEach(k => {
    const v = unisci3(mb.get(k), ml.get(k), mr.get(k), nome, perc + '[' + k.slice(2, 40) + ']', ctx);
    if (v !== undefined) out.push(v);
  });
  const ord = UNIONE.ordine[nome];
  if (ord) out.sort((x, y) => { const a = String(ord(x)), c = String(ord(y)); return a < c ? -1 : a > c ? 1 : 0; });   // sort stabile
  return out;
}
/* L'unione dei dati interi. vince = quale dispositivo ha salvato per ultimo ('loc' o 'rem'), decide solo i veri conflitti.
   Le chiavi locali restano quelle di questo dispositivo. Ritorna { dati, conflitti }. */
function unisciDati(base, loc, rem, vince) {
  const ctx = { vince: vince === 'rem' ? 'rem' : 'loc', conflitti: [] };
  const b = base || {}, out = {};
  /* la prima volta (base assente) non si cancella nulla: è la somma dei due */
  const bb = base ? b : null;
  new Set([...Object.keys(loc), ...Object.keys(rem)]).forEach(k => {
    if (UNIONE.locali.includes(k)) { if (loc[k] !== undefined) out[k] = loc[k]; return; }
    if (k === 'impostazioni') {
      const li = loc[k] || {}, ri = rem[k] || {}, bi = (bb && bb[k]) || {}, o = {};
      new Set([...Object.keys(li), ...Object.keys(ri)]).forEach(j => {
        const v = UNIONE.locali_impostazioni.includes(j) ? li[j] : unisci3(bb ? bi[j] : baseVuota(li[j], ri[j]), li[j], ri[j], j, k + '.' + j, ctx);
        if (v !== undefined) o[j] = v;
      });
      out[k] = o; return;
    }
    const v = unisci3(bb ? b[k] : baseVuota(loc[k], rem[k]), loc[k], rem[k], k, k, ctx);
    if (v !== undefined) out[k] = v;
  });
  return { dati: out, conflitti: ctx.conflitti };
}
/* senza base: per gli elenchi e gli oggetti la base vuota fa la somma; per i valori semplici diversi decide chi ha salvato per ultimo */
function baseVuota(l, r) {
  if (Array.isArray(l) || Array.isArray(r)) return [];
  if (eOggetto(l) || eOggetto(r)) return {};
  return undefined;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { unisciDati, jsonStabile, UNIONE };
