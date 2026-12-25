# 5.4.0: spartito nei circuiti e gira pagine più accurato (lavoro a metà, 25/12/2026)

Ramo `claude/project-thread-kbostx`, parte dalla 5.3.2. `APP_VERSION` e versionCode non ancora toccati (prossimo versionCode: 45).

## Richiesta di Alessandro
Nei circuiti un tasto per la modalità spartito: la pagina da suonare a schermo intero, come nel gira pagine. Poi lavorare ancora
sul sistema per renderlo più accurato, con agenti che provano sia l'accuratezza sia l'uso pratico, e correggere quello che trovano.
Regole sue già fissate: l'app cerca dove è solo con un tasto (o con «Sempre», dopo un giro a mano o una pausa); mentre segue va solo
avanti, senza salti, con un cursore fluido. L'APK si fa solo quando lo chiede.

## Fatto
1. `tools/girapagine/battute.py`: battuta del catalogo -> pagina, sistema, x, semiminima di note.js. Risultato in
   `data/leggio_battute.json` (è il leggio.json nuovo: al leggio.json di prima si aggiunge `bat`; il formato è descritto in testa a
   battute.py). Controllato a occhio su otto pagine (Mephisto, Arietta, Nabucco) contro i numeri stampati. Nabucco: `b` Sinfonia, `c` Concertato.
   Lo stesso programma completa in note.js la posizione di 187 battute che non l'avevano (Mephisto 125, Nabucco 50, Rach. op. 39/6 12):
   lì il cursore spariva. 43 sistemi hanno le battute divise in parti uguali, perché le stanghette non si riconoscono.
2. Motore (`src/js/62`): `ins.passaggio(da, a)` in fotogrammi del riferimento (`a` esclusa; senza argomenti lo toglie, e lo toglie anche
   `cerca`). Cerca solo nel frammento ± 2 battute e, mentre segue, si accorge da solo se ricominci. `ins.riprese` conta i ritorni.
   Senza `passaggio` il comportamento dovrebbe restare quello della 5.3.2: da confermare con lo scenario `intero`.
3. Banco: scenari `frammento` e `dritto` in `tests/girapagine/reale/prova.js` (uso in testa al file).
4. Unite le correzioni per Windows del ramo `claude/project-thread-5ak2z2`.

## Misure (16 registrazioni, riverbero di stanza simulato, 32 prove, 160 riprese; parametri in parte tarati su queste stesse esecuzioni)
| | entro 1 battuta | agganciato entro 2 s | agganci sbagliati |
|---|---|---|---|
| 5.3.2, «Sempre» | 81% | 0% | 8 |
| 5.3.2, tasto a ogni ripresa | 95% | 0% | 8 |
| `passaggio`, senza tasti | 95% | 95% | 0 (ma 2 ripartenze false) |

Suonando di fila (`dritto`, 45 prove): 0-1 ripartenze false nelle ultime varianti provate, ma una misura prima ne dava di più: rifare la
misura sul codice di questo commit. Con il rumore (`fruscio`) la misura di `passaggio` va rifatta.

## A metà / manca
- Motore: rimisurare il codice così com'è (`frammento`, `dritto`, `intero`; `stanza` e `fruscio`; secondo seme), provarlo nei casi
  limite (silenzi lunghi, frammenti di una battuta, `da`/`a` fuori), aggiungere una prova in `tests/girapagine_motore.js`, sezione 8 di
  RISULTATI.md. Non provati: una mano sola, studio lento, cadenza dell'op. 9 n. 2 (attacco nel mezzo).
- App, non cominciato: tasto «Spartito» in `runHead` (`src/js/40-sessione.js`; valgono anche `renderTocco`, `renderCtrl`, `renderLib`)
  accanto a `gpBtn()`, che apre `#suona/b:<brano>` sulla pagina del frammento dello slot, non sull'ultima vista; battute del frammento
  evidenziate, con le ±2 della Rep di contesto; se il frammento sta su due pagine, si devono poter leggere tutte e due. Dallo schermo
  intero: stato dello slot, «Fatto» (con il voto alla Rep 1) e passaggio al frammento dopo senza uscire; cronometro che continua; tasto
  Indietro che torna alla sessione. Frammenti con `battute` come «1, 3, 5» e brani senza leggio: niente errori. In `64-girapagine.js`
  chiamare `passaggio(fDi(q inizio), fDi(q dopo l'ultima battuta))` all'avvio, a «Trova» e quando cambia lo slot, al posto di
  `lgCerca`; con un passaggio attivo niente `lgCerca` automatico dopo la pausa (`LG_PAUSA`). `lgScorri` non torna mai indietro: quando
  `ins.riprese` cresce va azzerato `A.vis` e riaperta la pagina giusta, anche durante il silenzio.
- Il numero di battuta mostrato mentre segue può ora venire da `bat` per tutti i brani.
- Agenti chiesti da lui: accuratezza (interrotto), uso pratico su telefono e tablet, errori nel codice nuovo (mai partiti).
- Nabucco, Sinfonia: il catalogo conta una battuta in più tra la 13 e la 148 circa; la mappa lo compensa, l'errore può essere di una battuta.
- SPEC § 28/29, README, `tests/v540.js`, versione.

## Come si lancia
- App: `python3 src/unisci_catalogo.py`, poi `python3 src/build.py data/catalogo.json docs <ritagli> <leggio> <omr>`.
- Leggio nuovo: copiare la cartella leggio e lanciare `python3 tools/girapagine/battute.py <copia> <ritagli>/partiture.json`
  (serve pillow, numpy). Va lanciato una volta sola, su una copia del leggio originale.
- Prove dell'app: `node tests/v520gp.js` (prima `python3 tests/girapagine/genera_audio.py /tmp/gp_audio`), `node tests/girapagine_motore.js`,
  `node tests/girapagine_tempo.js`, e le altre elencate nel README.
- Banco vero (`tests/girapagine/reale/LEGGIMI.md`): `pip install remotezip numpy scipy soundfile pretty_midi numba`; audio con
  `scarica_maestro.py`; i MIDI (`maestro-v3.0.0-midi.zip`, stesso indirizzo) in `/tmp/gp/midi`; `prepara.py` senza ASAP vuole una copia di
  corpus.json senza le voci `asap`. Poi `./degrada_tutti.sh stanza` e
  `./corre.sh prova tutti --audio stanza --scenari frammento,dritto --modo passaggio --cache` (`--modo sempre|tasto` per il confronto).

## Non sono nel repository (è pubblico, sono scansioni di edizioni protette)
Nei file del progetto «Applicazione Studio», cartella `circuiti/`: `partiture-ritagli/`, `girapagine/leggio/` (pagine e note),
`girapagine/omr/` (modelli), `android-keystore.jks` (chiave di firma, mai nel repo).
