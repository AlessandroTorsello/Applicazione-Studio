/* 5.2: unione a tre vie dei dati di due dispositivi (src/js/12-unione.js, SPEC § 27). Uso: node tests/unione.js */
const { unisciDati, jsonStabile } = require('../src/js/12-unione.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const ug = (a, b, msg) => ok(jsonStabile(a) === jsonStabile(b), msg + (jsonStabile(a) === jsonStabile(b) ? '' : ': ' + jsonStabile(a) + ' invece di ' + jsonStabile(b)));
const copia = x => JSON.parse(JSON.stringify(x));
const ses = (id, inizio, log) => ({ id, tipo: 'circuito', data: inizio.slice(0, 10), inizio, log: log || [] });
const voto = (f, t, s) => ({ frammento: f, data: t.slice(0, 10), voto: 8, stato: s || 'quasi', scala: 10, fonte: 'mano', t });
const base = {
  versione: 3, sessioni: [ses('s1', '2026-12-20T10:00:00Z')], riascolti: [voto('a', '2026-12-20T10:10:00Z')],
  stato_frammenti: { a: 'consolidato', b: 'nuovo' }, cicli: { a: { n: 3, m: 6, dal: '2026-12-18' } }, rinvii: [],
  frammenti_nascosti: ['z'], impostazioni: { tema: 'scuro', testo: 'normale', retention: 85 }, sessione_aperta: null,
  bozza: { selezionati: [] }, memoria: { v: 1, d: '2026-12-20' }
};

/* 1. ciascuno aggiunge sessioni e voti: si sommano, in ordine di tempo */
let L = copia(base), R = copia(base);
L.sessioni.push(ses('s3', '2026-12-22T10:00:00Z')); L.riascolti.push(voto('b', '2026-12-22T10:05:00Z'));
R.sessioni.push(ses('s2', '2026-12-21T10:00:00Z')); R.riascolti.push(voto('c', '2026-12-21T10:05:00Z'));
let u = unisciDati(base, L, R, 'loc');
ug(u.dati.sessioni.map(s => s.id), ['s1', 's2', 's3'], 'sessioni dei due dispositivi sommate in ordine');
ug(u.dati.riascolti.map(v => v.frammento), ['a', 'c', 'b'], 'voti sommati in ordine di tempo');
ok(u.conflitti.length === 0, 'nessun conflitto se si aggiungono cose diverse');

/* 2. stati e cicli cambiati su passaggi diversi: passano entrambi */
L = copia(base); R = copia(base);
L.stato_frammenti.b = 'consolidato'; R.cicli.c = { n: 2, m: 4, dal: '2026-12-22' }; R.stato_frammenti.d = 'nuovo';
u = unisciDati(base, L, R, 'rem');
ug(u.dati.stato_frammenti, { a: 'consolidato', b: 'consolidato', d: 'nuovo' }, 'stati uniti passaggio per passaggio');
ug(Object.keys(u.dati.cicli).sort(), ['a', 'c'], 'cicli uniti');

/* 3. cancellazioni: un ciclo tolto da una parte e non toccato dall'altra sparisce */
L = copia(base); R = copia(base); delete L.cicli.a; R.riascolti.push(voto('d', '2026-12-23T09:00:00Z'));
u = unisciDati(base, L, R, 'rem');
ug(u.dati.cicli, {}, 'ciclo tolto su un dispositivo resta tolto');
L = copia(base); R = copia(base); L.riascolti = []; u = unisciDati(base, L, R, 'rem');
ug(u.dati.riascolti, [], 'voto ritirato su un dispositivo resta ritirato');

/* 4. cancellato da una parte, modificato dall'altra: resta */
L = copia(base); R = copia(base); delete L.cicli.a; R.cicli.a.n = 5;
u = unisciDati(base, L, R, 'loc');
ug(u.dati.cicli.a, { n: 5, m: 6, dal: '2026-12-18' }, 'ciclo modificato sull\'altro non si perde');
ok(u.conflitti.length === 1, 'e il conflitto è segnato');

/* 5. vero conflitto: stesso valore cambiato in due modi, vince chi ha salvato per ultimo */
L = copia(base); R = copia(base); L.impostazioni.retention = 80; R.impostazioni.retention = 90;
ug(unisciDati(base, L, R, 'loc').dati.impostazioni.retention, 80, 'conflitto: vince questo dispositivo se ha salvato per ultimo');
ug(unisciDati(base, L, R, 'rem').dati.impostazioni.retention, 90, 'conflitto: vince l\'altro se ha salvato per ultimo');

/* 6. sessione modificata da una parte (voto corretto) e una nuova dall'altra */
const b6 = copia(base); b6.sessioni[0].log = [{ circuito: 1, andata: 1, etichetta: 'A1', frammento: 'a', voto: 8, stato: 'quasi' }];
L = copia(b6); R = copia(b6); L.sessioni[0].log[0].stato = 'pronto'; R.sessioni.push(ses('s2', '2026-12-21T10:00:00Z'));
u = unisciDati(b6, L, R, 'rem');
ug([u.dati.sessioni.length, u.dati.sessioni[0].log[0].stato], [2, 'pronto'], 'voto corretto in una sessione vecchia e sessione nuova: entrambi');

/* 7. chiavi locali: sessione aperta, bozza, tema restano del dispositivo */
L = copia(base); R = copia(base); L.sessione_aperta = { id: 'sX' }; R.sessione_aperta = { id: 'sY' }; R.bozza.selezionati = ['q'];
R.impostazioni.tema = 'chiaro'; R.impostazioni.testo = 'grande';
u = unisciDati(base, L, R, 'rem');
ug([u.dati.sessione_aperta, u.dati.bozza.selezionati, u.dati.impostazioni.tema, u.dati.impostazioni.testo], [{ id: 'sX' }, [], 'scuro', 'normale'], 'sessione aperta, bozza e aspetto non viaggiano');

/* 8. prima sincronizzazione senza base: la somma dei due, nulla si cancella */
L = { sessioni: [ses('s1', '2026-12-01T10:00:00Z')], stato_frammenti: { a: 'consolidato' }, frammenti_nascosti: ['x'], impostazioni: { retention: 85, tema: 'scuro' } };
R = { sessioni: [ses('t1', '2026-12-02T10:00:00Z')], stato_frammenti: { b: 'nuovo' }, frammenti_nascosti: ['y'], impostazioni: { retention: 90, tema: 'chiaro' } };
u = unisciDati(null, L, R, 'loc');
ug([u.dati.sessioni.map(s => s.id), u.dati.stato_frammenti, u.dati.frammenti_nascosti.sort(), u.dati.impostazioni], [['s1', 't1'], { a: 'consolidato', b: 'nuovo' }, ['x', 'y'], { retention: 85, tema: 'scuro' }], 'prima volta: somma senza cancellazioni');

/* 9. unione idempotente e simmetrica sugli elenchi */
L = copia(base); R = copia(base); L.sessioni.push(ses('s3', '2026-12-22T10:00:00Z')); R.sessioni.push(ses('s2', '2026-12-21T10:00:00Z'));
const u1 = unisciDati(base, L, R, 'loc').dati, u2 = unisciDati(base, R, L, 'rem').dati;
ug(u1.sessioni, u2.sessioni, 'stesso risultato dai due dispositivi');
ug(unisciDati(u1, u1, u1, 'loc').dati, u1, 'riunire dati già uniti non cambia nulla');

/* 10. elenchi di valori semplici (passaggi nascosti) come insiemi */
L = copia(base); R = copia(base); L.frammenti_nascosti.push('k'); R.frammenti_nascosti = [];
ug(unisciDati(base, L, R, 'loc').dati.frammenti_nascosti, ['k'], 'nascosto qui, ripristinato là: restano le due scelte');

/* 11. dati grandi: 400 sessioni e 4000 voti per parte in poco tempo */
const grande = copia(base); for (let i = 0; i < 400; i++) grande.sessioni.push(ses('g' + i, '2026-11-01T10:00:' + String(i % 60).padStart(2, '0') + 'Z', Array.from({ length: 10 }, (_, j) => ({ circuito: 1, andata: j, etichetta: 'A' + j, frammento: 'f' + j }))));
for (let i = 0; i < 4000; i++) grande.riascolti.push(voto('f' + (i % 50), '2026-11-' + String(1 + i % 28).padStart(2, '0') + 'T10:' + String(i % 60).padStart(2, '0') + ':' + String(i % 59).padStart(2, '0') + '.' + i + 'Z'));
L = copia(grande); R = copia(grande); L.riascolti.push(voto('n', '2026-12-24T10:00:00Z')); R.sessioni.push(ses('n', '2026-12-24T11:00:00Z'));
const t0 = Date.now(); u = unisciDati(grande, L, R, 'loc'); const ms = Date.now() - t0;
ok(u.dati.riascolti.length === 4002 && u.dati.sessioni.length === 402 && ms < 3000, `dati grandi uniti in ${ms} ms`);

console.log(fails ? `\n${fails} FALLITI` : '\nTutto ok'); process.exit(fails ? 1 : 0);
