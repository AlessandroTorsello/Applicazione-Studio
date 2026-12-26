# Registro dei risultati (banco di prova su audio vero)

Formato: ogni blocco dice comando, casi e numeri. «pag» = pagina aperta giusta in % del tempo; «±2b» = posizione entro 2 battute.

## 1. Motore 5.2.3, esecuzione intera dal principio, audio da concerto pulito (16 esecuzioni) — 24/12, prima parte
`esegui.sh app_pulito tutti`, `vero_pulito --rif vero`, `notevere_pulito --rif notevere`, `midi_pulito --rif midi` (tutti `--discr`).

| caso | app (100 qpm) pag / ±2b | tempo medio vero | note vere (senza OMR) | note e tempi veri |
|---|---|---|---|---|
| arietta 2014 | 61 / 51 | 84 / 73 | 86 / 80 | 94 / 98 |
| arietta 2018 | 59 / 50 | 81 / 74 | vedi ris/ | 89 / 90 |
| chopin 25/7 a | 99 / 96 | 97 / 94 | vedi ris/ | 96 / 96 |
| chopin 25/7 b | 100 / 96 | 94 / 94 | vedi ris/ | 100 / 99 |
| mephisto 2009 | 69 / 49 | 90 / 73 | 91 / 80 | 96 / 87 |
| mephisto 2014 | 80 / 64 | 92 / 81 | 97 / 90 | 94 / 91 |
| op111 I 2009 | 92 / 87 | 92 / 84 | 87 / 82 | 82 / 96 |
| op111 I 2014 | 91 / 91 | 91 / 90 | 91 / 91 | 70 / 91 |
| op111 I 2018 | 93 / 92 | 92 / 91 | 91 / 90 | 70 / 92 |
| rach 23/6 | 100 / 93 | 100 / 100 | 100 / 100 | 100 / 100 |
| rach 39/6 2008 | 85 / 75 | 93 / 85 | 87 / 87 | 92 / 88 |
| rach 39/6 2017 | 92 / 90 | 100 / 98 | 82 / 66 | 90 / 76 |
| scriabin 28 2011 | 90 / 87 | 90 / 86 | vedi ris/ | 96 / 94 |
| scriabin 28 2014 | 74 / 68 | 74 / 68 | vedi ris/ | 99 / 100 |
| scriabin 9/1 | 100 / 96 | 96 / 96 | 100 / 100 | 100 / 100 |
| scriabin 9/2 | 67 / 66 | 53 / 51 | vedi ris/ | 100 / 100 |

(«note e tempi veri»: la pagina della op. 111 I è bassa per come il banco mette i giri con le ripetizioni, conta la colonna ±2b.)
Fiducia: mediana 0,97-1,00, > 0,3 nel 100% dei fotogrammi anche quando la posizione è sbagliata.

## 2. Motore 5.2.3 (uguale nella 5.2.5), audio da concerto pulito, 16 esecuzioni, tutti gli scenari
`corre.sh base_pulito tutti --scenari intero,cieco,giusta,pratica`

| scenario | risultato |
|---|---|
| intero dal principio | pag 84% (minimo 59%), ±2b 78%, giri a tempo 109/156, giri sbagliati 61 |
| attacco a caso, aperta la prima pagina (128) | ritrovato entro 5 s 45%, 10 s 60%, 20 s 81%; mediana 6,2 s; mai 5% |
| attacco a caso, aperta la pagina giusta (128) | ritrovato entro 5 s 49%, 10 s 70%; mediana 4,9 s |
| studio: spezzoni ripetuti e pause (496 riprese) | pag 65%, ±2b **38%**, riprese ritrovate 53-63%, giri sbagliati 80 |

È lo scenario «studio» quello che riproduce la lamentela. Il motore non distingue una ripresa da una continuazione.

## 3. Prototipo (rete degli attacchi + inseguitore probabilistico), prima misura
Le prove del prototipo caricavano i motori in un contesto `vm`: tempi per fotogramma falsati di 3-5 volte. Corretto in `caricaMotore`.
Primo inseguitore: 47 giri sbagliati nell'Arietta intera, quasi tutti lampi di meno di 1 s verso punti lontani dove l'OMR ha letto male
(bb. 69-77, 106-131, 176-183). Corretto con conferma del salto secondo il contesto (0,2 s dopo una pausa, 0,5 s vicino, 2 s lontano) e
con l'inerzia (6 s avanti al proprio tempo quando si perde il filo): 47 → 17.
La verità a terra dell'Arietta 2014 è sbagliata tra 1005 e 1044 s (la ripetizione delle bb. 70-77 non è riconosciuta perché l'OMR di quelle battute è quasi tutto errato):
lì il prototipo ha ragione e risulta in errore.

## 4. Note vere al posto dell'OMR, rumore del microfono, soglie dei salti
- `--rif altra` (note vere di un altro pianista sulla griglia del catalogo), 4 esecuzioni di verifica: studio ±2b 71% → 70% (arietta 83→87, mephisto 56→63, rach 39/6 86→85, scriabin 28 59→48: lì
  anche la verità a terra nasce dall'OMR ed è poco affidabile). Correggere le note del catalogo non è la leva principale.
- `qualita_omr.js`: richiamo delle note suonate 69% (scriabin 9/2) - 97% (rach 23/6).
- Condizione `fruscio` (rumore a −54 dBFS), studio: motore 5.2.3 ±2b 33%, riprese ritrovate 43-56%. Il pavimento del rumore partiva da −70 dB: nessuna pausa riconosciuta.
  Prototipo 69% (taratura), con il pavimento che parte dal minimo visto 73%. Una seconda via, «niente attacchi per 1-1,5 s», non aggiunge niente quando il pavimento è giusto e porta giri sbagliati: tolta.
- Soglie dei salti (taratura, studio + cieco puliti), giri sbagliati: 0,7/0,2 s/2 s 20+19; **0,8/0,5 s/3 s 11+14** con ±2b 79→77%, entro 5 s 88→83%. Adottata.
- Pagina: `sicura` 0,7 e `attesa` 1 s al posto di 0,5 e 0,6 s (fruscio, taratura): giri sbagliati 35 → 29.

## 5. Versione definitiva 5.3.0 (`H_*`), prima e dopo
Tabella in `DIAGNOSI.md`. Pagina seguente con fiducia > 0,5, le altre > 0,7 per 1 s. Baseline 5.2.3 = 5.2.5: `base_pulito`, `base_stanza`, `fr_vecchio`, `base_lento`, `base_destra`.

## 6. Aderenza 5.3.1 (24/12/2026)
Motore 5.3.0 salvato in `prototipi/62-motore-5.3.0.js`. `--preme`: chi suona apre la pagina e preme il tasto a ogni ripartenza da un altro punto e ai ritornelli; `--perse`: quando perde il filo.
Dati di Scriabin rifatti con le note dai MIDI (`prepara.py`: allineamento senza salti sulla Fantasia, 197 battute). Tutte e 16 le esecuzioni usate per tarare.
- Primo passo (niente salti, finestra 7 s): brano intero pagina 78%, perso per sempre appena resta indietro. Finestra 15 s: 89%.
- Con la stima lontana creduta solo se avanza con regolarità: 96%, giri sbagliati 6. Meno peso agli attacchi mentre segue (beta 0,3) e tempo di fondo lento: 98%, giri sbagliati 2.
- Mano destra sola: 41% → 73% ignorando la stima ferma mentre arrivano attacchi e con il tempo di riferimento giusto per brano.
- Tolleranza del cambio di tempo 0,1-0,3 al secondo: nessuna differenza.

## 7. Ascolto «Sempre» (5.3.2)
`--pref '{"sempre":1.2}' --preme`: nessun tasto, giro a mano solo se la pagina aperta non è quella della ripartenza, ricerca automatica dopo una pausa. Tutte e 16 le esecuzioni.
| pausa | studio pagina / ±2b | brano intero ±2b | giri sbagliati nel brano intero |
|---|---|---|---|
| 1,2 s (adottata) | 91% / 78% | 95% | 7 |
| 2 s | 91% / 76% | 95% | 6 |
| 3 s | 91% / 71% | 95% | 6 |
| mai | 89% / 59% | non misurato | non misurato |
Microfono rumoroso (12 esecuzioni, pausa 2 s): studio 92% / 72%.

## 8. Frammento noto: `passaggio(da, a)` (5.4.0, 25/12/2026)
`./corre.sh E tutti --audio stanza|fruscio --scenari frammento --np 2 --seme S --modo passaggio --cache` e `--scenari dritto --np 3`. Prima → dopo la correzione delle ripartenze false.

| condizione, seme | suonando di fila (48 prove): ripartenze false | ±1 battuta | ripetendo il frammento (160 riprese): ripartenze false | agganciato entro 2 s | ±1 battuta | mai agganciato |
|---|---|---|---|---|---|---|
| stanza 1 | 4 → 2 | 96 → 96% | 2 → 1 | 95 → 94% | 95 → 95% | 2 → 2 |
| stanza 2 | 10 → 0 | 95 → 96% | 13 → 0 | 95 → 94% | 93 → 93% | 5 → 6 |
| stanza 3 | 11 → 5 | 92 → 92% | 1 → 0 | 89 → 89% | 90 → 91% | 4 → 4 |
| fruscio 1 | 34 → 11 | 90 → 93% | 3 → 1 | 94 → 93% | 95 → 95% | 2 → 2 |
| fruscio 2 | 30 → 6 | 91 → 94% | 31 → 3 | 93 → 93% | 91 → 93% | 4 → 5 |
| fruscio 3 | 34 → 11 | 88 → 91% | 2 → 0 | 86 → 86% | 89 → 89% | 9 → 9 |

Le misure di prima della correzione erano peggiori di quelle scritte durante lo sviluppo (0-1 ripartenze false suonando di fila).
5.3.2 sugli stessi frammenti (`--motore prototipi/62-motore-5.3.2.js`, semi 1 e 2): `--modo sempre` ±1b 81, 84, 82, 84%; `--modo tasto` 95, 94, 94, 93%; entro 2 s 0-1%; agganci sbagliati 0-8.
`intero,pratica --preme`: file identici alla 5.3.2, 16/16 in stanza e 16/16 in fruscio (tempi di calcolo esclusi).

- Causa: 20 ripartenze false su 32 (stanza) e 59 su 81 (fruscio) venivano da `pronto()`, dopo 1 s di silenzio. `pAttesa` 1 → 3 s, contando da dove il silenzio è cominciato; `rVia` 3, `rSogliaVia` 0,999, `rConfVia` 0,8 oltre la fine.
- Scartati: soglie severe ovunque (entro 2 s da 91 a 77-84%); `pAttesa` 2 (tornano i falsi nelle pause scritte); `rFuori`, `rFine`, `rTempo`: nessun guadagno netto.
- Altri casi, solo seme 1 e stanza, ±1b prima → dopo: mano sinistra sola 62 → 58%, destra sola 88 → 87%, metronomo 93,5 → 93,7%, voce sintetica 92,7 → 92,8%, note sbagliate (10%) 95 → 95%, lento con errori 97 → 97%.
- Limiti del banco: taratura e verifica usano le stesse 16 registrazioni; `frammento` ripete la stessa struttura di prove in tutti i casi, quindi le 32 prove non sono indipendenti; «entro 2 s» conta anche le riprese in cui il cursore era già al posto giusto.

## 9. Registrazioni di telefono (26/12/2026)
Registrazioni amatoriali vere trovate online, tenute fuori dal repository come gli spartiti e le note lette. Note dagli spartiti in PDF con il lettore dell'app; verità senza MIDI: due allineamenti indipendenti (cromagramma e attivazioni della rete), vale solo dove concordano entro una battuta. Escluse le registrazioni in cui concordano poco (60% delle battute o meno, e una con le note troppo lontane dallo spartito).
Prove: `--corpus <file> --stanza --scenari dritto,frammento --np 4`; nelle pause c'è il rumore vero della stanza. Prima = 5.4.0 (`prototipi/62-motore-5.4.0.js`).

| registrazioni | ripetendo: mai agganciato | entro 2 s | ±1 battuta | ripartenze false | suonando di fila: ripartenze false | ±1 battuta |
|---|---|---|---|---|---|---|
| regolazione, 8, semi 1-3 | 27 → 9 su 480 | 83 → 88% | 87 → 91% | 38 → 13 | 24 → 11 | 93 → 94% |
| verifica, 7, semi 6-7 | 0 → 0 su 280 | 94 → 93% | 95 → 95% | 4 → 3 | 2 → 3 | 90 → 90% |
| da concerto, 16, stanza, semi 1-3 | 12 → 6 su 480 | 93 → 94% | 93 → 94% | 1 → 6 | 3 → 4 | 95 → 95% |
| da concerto, 16, fruscio, semi 1-3 | 16 → 12 su 480 | 91 → 93% | 92 → 93% | 4 → 4 | 15 → 8 | 93 → 93% |

- Causa: con un fondo forte o irregolare la pausa non risulta mai muta. Il cursore supera la fine del frammento, si ferma in fondo e non torna: 22 dei 27 «mai» stanno in una sola registrazione.
- Correzione, solo con un frammento noto: alla fine del frammento 3 s senza attacchi valgono come silenzio (`pQuiete`); oltre la fine si può ricominciare dopo 1,5 s senza attacchi (`rQuiete`) o se il cursore non cammina più (`rBloccato`); `pPrior` -4 al posto di -5, `rSuona` 1e-9.
- Senza un frammento noto i numeri sono identici a prima (`v540motore.js`; `intero` sulle 16 da concerto).
- Le 7 di verifica non mostrano il difetto, quindi lì non c'è guadagno. Due registrazioni nate per la verifica sono passate alla regolazione dopo averci trovato il difetto. Con il seme 4 la verifica ha svelato un errore di una prima versione (cursore fermo tra un attacco e l'altro), corretto: i semi 6 e 7 sono nuovi, le registrazioni no.
- Da concerto in stanza le ripartenze false ripetendo salgono da 1 a 6 (5 nel seme 2).

## 10. Brano intero (26/12/2026)
Giro giusto = tra 4 s prima e 1,5 s dopo il cambio di pagina vero. `prova.js --scenari intero --giri`. Stessa verità del § 9. Le 21 esecuzioni nuove sono state lette e allineate a regolazione bloccata, e provate una volta sola.

| registrazioni | giri giusti prima → dopo | pagina giusta | ±1 battuta |
|---|---|---|---|
| telefono, usate per regolare, 16 | 78 → 87 su 93 | 93,6 → 99,0% e 99,0 → 99,2% (due gruppi) | 84,7 → 93,4% e 90,6 → 94,2% |
| da concerto, 16, stanza (guardate per scegliere i valori) | 137 → 141 su 156 | 98,0 → 98,3% | 94,4 → 95,5% |
| da concerto, 16, fruscio (guardate per scegliere i valori) | 121 → 131 su 156 | 92,5 → 96,5% | 84,0 → 89,9% |
| **nuove, mai usate, 21** | **66 → 74 su 145** | 77,3 → 75,8% | 62,0 → 65,5% |

- Cause sulle prime: il cursore aspettava troppo a seguire una stima lontana ma giusta; agganci sbagliati fuori dalla pagina aperta.
- Valori: `beta` 0,3; `stanca` 0,2 e, fuori dalla pagina, `stancaFuori` 0; `sogliaFuori` 0,99; `confFuori` 7; `avanti` 10; `credMin` 0,5; `credSec` 0,2; `recupera` 0,5. In `nelFrammento` restano quelli di prima: con un frammento noto le uscite sono identiche (3 casi).
- Sulle nuove il guadagno è piccolo e **il brano intero non è affidabile**: dopo un aggancio sbagliato o un filo perso il cursore resta altrove per minuti (Clair de lune da 4 s in poi). La Waldstein peggiora, da 8 a 1 giro giusto su 13. Le nuove ora non valgono più come verifica.
- Le prime tre righe sono misurate con `confFuori` 8; 7 dà gli stessi giri nei primi 60 s delle registrazioni di telefono.

## 11. Brano intero: si ritrova da solo (26/12/2026)
Prima = motore di partenza del § 10 (stesso comportamento della 5.4.0 sul brano intero); dopo = guardia più tempo di partenza (`conTempo`). Verità e misura come nel § 10. Le 15 esecuzioni della verifica sono state scaricate, allineate e provate a motore bloccato, una volta sola, e nessuna è stata esclusa.

| registrazioni | giri giusti | pagina giusta | ±1 battuta | tempo perso |
|---|---|---|---|---|
| **verifica, 15, mai usate** | **56 → 77 su 99** | 79,9 → 91,9% | 63,0 → 83,6% | 1444 → 474 s |
| da concerto, 16, stanza (prima = § 10) | 141 → 142 su 156 | 98,3 → 98,5% | 95,5 → 95,9% | 222 → 169 s |
| da concerto, 16, fruscio (prima = § 10) | 131 → 135 su 156 | 96,5 → 97,8% | 89,9 → 92,2% | 542 → 348 s |

- Nella verifica 6 esecuzioni sono di brani già visti nello sviluppo, con altri pianisti; 9 di brani nuovi. Di tre si sa dal titolo che sono di telefono (Scherzo op. 31, op. 10 n. 5 e n. 8); delle altre non è noto il microfono.
- Guardia provata su 37 registrazioni prima della verifica: senza il confronto delle prove (`gE`) salta ai passaggi paralleli mentre segue bene (tel-v 51 → 48 giri); con `gE` 80 no. La versione a blocchi (`guardia`) costa circa un terzo della ricerca completa e dà quasi gli stessi numeri (96 → 94 su 145).
- `conTempo` (scherzi 2 e 3, valzer op. 18): 11 → 29 giri giusti su 38. Regola ricavata da soli tre brani.
- Restano: ritardi di 2-6 s dopo un filo perso, e salti sbagliati a un passaggio parallelo (op. 118 n. 2, da b. 34 a b. 123, 84 s; Ballata n. 1, da b. 71 a b. 170, 43 s). Nell'op. 118 n. 2 la pagina giusta peggiora in entrambe le esecuzioni (94 → 84%, 86 → 80%).
- Costo sul PC mentre segue: 2,4 ms per fotogramma nel brano più lungo (prima 0,3), su 43 disponibili. Non misurato su un telefono.

## 12. Passaggi gemelli e ritardi (26/12/2026)
Prima = motore del § 11; dopo = due guardie, una su tutto il brano e una attorno al cursore. Misura come nel § 10. Le registrazioni della verifica sono state scaricate e allineate apposta e provate a motore bloccato. La prova è stata fatta due volte: dopo la prima (208 giri, 97,6%, 842 s) le prove su audio sintetico hanno mostrato due scatti a 0,35× e piccoli ritorni indietro del cursore; corretti questi (`gDi`, `lento`) senza guardare la verifica, è stata ripetuta. La tabella riporta la seconda.

| registrazioni | giri giusti | pagina giusta | ±1 battuta | tempo perso |
|---|---|---|---|---|
| **verifica, 31, mai usate** | **184 → 208 su 238** | 92,4 → 97,5% | 81,5 → 88,9% | 1603 → 850 s |
| di queste, 7 di 4 brani mai provati | 44 → 55 su 64 | 89,9 → 98,1% | 73,1 → 86,7% | 495 → 187 s |
| § 11, 15 (guardate per regolare) | 77 → 85 su 99 | 91,9 → 97,5% | 83,6 → 90,4% | 474 → 170 s |
| § 10, 21 (guardate per regolare) | 112 → 120 su 145 | 88,9 → 93,9% | 81,7 → 85,6% | 916 → 705 s |
| § 9, 16 | 86 → 87 su 93 | 97,5 → 99,0% e 99,2 → 99,3% | 92,5 → 94,2% e 94,4 → 95,9% | 142 → 94 s |
| da concerto, 16, stanza | **142 → 136** su 156 | 98,5 → 98,3% | 95,9 → 96,6% | 169 → 141 s |
| da concerto, 16, fruscio | 135 → 134 su 156 | 97,8 → 97,2% | 92,2 → 93,0% | 348 → 324 s |

- Verifica: 34 registrazioni nuove, 3 escluse prima della prova perché i due allineamenti concordano su meno del 60% (Patetica due volte, op. 23 n. 5 una). Sono quasi tutte di saggi e amatori; il microfono non è noto, quindi non si può dire quante siano di telefono. 15 migliorano, 1 perde un giro. 24 sono di brani già visti nello sviluppo, con altri pianisti.
- Causa dei salti: nell'op. 118 n. 2 il cursore era giusto e sicuro, ma il passaggio gemello è letto meglio dall'OMR e accumulava 70-95 di vantaggio, vicino o oltre `gE` 80. Conta la quota di prove che il cursore non spiega: mediana 139 quando è giusto, 33 quando è perso (26 registrazioni).
- Causa di parte del ritardo: la stima era già giusta, ma il cursore aspettava più di 3 s prima di andarci, e dopo un salto ripartiva dal tempo di partenza invece che da quello suonato.
- Costo: con `gTa` senza confronto delle prove (`gEa`) i brani da concerto perdono 11 giri; con `gEa` 15 ne perdono 7, quasi tutti in Mephisto e nell'Arietta, dove il cursore a volte gira pagina 4-7 s troppo presto. `gEa` 60 li recupera ma toglie circa due terzi del guadagno sulle 11 più difficili.
- Valori provati sulle 36: `gQv` 0 / 0,25 / 0,4 → 199 / 205 / 201 giri; `gInd` 25 → 205; `gQuota` 0,45 → 207 ma torna il salto di 76 s in una op. 118 n. 2; `gTa` 1,5 e `gEv` 30 peggio.
- Restano: attacchi in cui il cursore parte dal punto sbagliato (primi 10-30 s), Improvviso op. 90 n. 4, fuga del Clavicembalo II n. 2.
- Tempo sul PC mentre segue: 2,2 → 2,9 ms per fotogramma nel brano più lungo, su 43 disponibili. Non misurato su un telefono.
- Con un frammento noto le uscite sono identiche a prima (3 casi).
