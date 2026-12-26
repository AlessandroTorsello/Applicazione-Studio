# Summum Studium

(Fino alla versione 3.0 l'app si chiamava «Circuiti di studio». Il pacchetto Android resta `app.circuiti.studio` e la chiave dei dati resta `circuiti_studio_v2`: cambiarli farebbe perdere i dati a chi ha già l'app.)

App per guidare e registrare lo studio al pianoforte a micro-circuiti (in catalogo: Beethoven op. 111 I e II movimento, Liszt Mephisto Valzer n. 1, Scriabin Fantasia op. 28, Verdi Nabucco, Sinfonia e concertato). È una web app in un solo file, installabile come PWA e distribuita anche come APK Android.

Versione attuale: **5.4.0** (nei circuiti il tasto «Spartito» apre a schermo intero la pagina del frammento e si passa al seguente senza uscire; con l'ascolto l'app sa che cosa stai studiando e si accorge quando ricominci, § 29; 5.3.2: gira pagine: nelle opzioni si sceglie se ascolta sempre o solo col tasto, § 28.2; 5.3.1: gira pagine, aderenza: cerca dove sei solo con un tasto, poi segue solo in avanti con un cursore fluido che rallenta e accelera con te; se giri tu l'ascolto si spegne; Scriabin dalle note dei MIDI, § 28.2; 5.3.0: motore d'ascolto rifatto e misurato su registrazioni vere, ritrova il punto quando riprendi un passaggio, gira anche all'indietro, § 28.2; 5.2.5: cursore: linea che si può togliere, colore solo dentro il rigo, rigo seguente già chiaro sull'ultima battuta, § 28.2; 5.2.4: pagina che scorre nel gira pagine: la pagina seguente compare sopra il rigo che suoni e la linea scende con te, § 28.2; 5.2.3: cursore sulla partitura mentre suoni, meno salti falsi tra passaggi simili, § 28.2; 5.2.2: il gira pagine segue da 0,35 a 2 volte il tempo scritto e trova da solo il punto da cui attacchi, § 28.2; 5.2.1: gira pagine raggiungibile anche dalla sessione aperta; 5.2.0: gira pagine automatico: ascolta dal microfono e gira le pagine dei brani che stai studiando o di un PDF caricato, leggendone le note dentro l'app, § 28).

Le versioni prima, dalla più recente, con la sezione della specifica: pause calcolate da tutto lo storico di ogni passaggio, come in FSRS, e tarate sui ritest, § 26; una pausa per ogni passaggio, sezione Analisi, un tocco per slot, circuiti rimasti, cestino, mappa dei brani, unioni suggerite, § 25; spostamenti che durano nei giorni, arretrati distribuiti, dati protetti se il salvataggio non si legge, § 24; carico del giorno ridimensionabile in Carico, § 23.2; retention anche per brano, § 23.1; scheda Carico in Storico: previsione dei passaggi in scadenza, bilanciamento del carico tra i giorni, retention desiderata, § 23; tasto «+ Un passaggio senza voto, a caso» per ogni brano nella scelta dei passaggi, § 22; brani suonati a lezione che spostano i loro passaggi, § 21; tasto «Mescola» nella composizione dei circuiti, § 20; Intensivo nel circuito e in Storico › Brani, «Per scadenza» con i giorni, niente famiglie né trillo 3-5, § 19; «Per scadenza» al posto di «Per voto» e ciclo intensivo per frammento, § 18; cinque stati con pause in giorni al posto del voto in decimi e del calo, voto alla cieca, backup con la divisione dei frammenti, § 17; Sufficiente al posto di Inciampa, rinvio dei passaggi, freccetta della partitura corretta, § 17.5; nuovo design Quadrante e battute in partitura, vedi sotto; voto in decimi al posto dei livelli, § 11, superato dal § 17; niente riascolto settimanale, § 12; Rep 2-3 libere o con una tecnica scritta a mano, § 13; varianti scelte da te, Rep di contesto, sigla MET, drop-out immediato e circuito modificabile, § 14; slot e andate a scelta, ripasso sotto 6, lezione pratica, istruzioni chiuse, § 15; frammenti nuovi e consolidati, nuovi da testare, § 16.

Metodo versione 3: regole in `data/metodo_v3.json`, codice in `src/js/45-metodo.js`, specifica al § 9 di `data/SPEC_programma_circuiti.md`. Memoria e pausa di ogni passaggio: `src/js/46-memoria.js` (§ 26), con i parametri in `voto.memoria`. Carico: `src/js/48-carico.js`. Analisi: `src/js/52-analisi.js`. Cestino: `src/js/55-cestino.js`. Brani nuovi e consolidati, editor di brani e frammenti: `src/js/47-editor.js`, specifica al § 10.

## Struttura

| Cartella | Contenuto |
|---|---|
| `src/js/` | Codice dell'app, in file numerati che `build.py` unisce nell'ordine |
| `src/app.css`, `src/template.html`, `src/sw.js`, `src/manifest.webmanifest`, `src/icons/` | Stile, pagina, service worker e icone |
| `src/stili.css`, `src/fonts/` | Gli stili selezionabili (Essenziale, Spartito, Salvia, Inchiostro, Ambra), le dimensioni del testo e i font incorporati (licenza OFL, vedi `src/fonts/LICENZE.txt`) |
| `data/` | Analisi dei brani, un file per brano (`dati_*.json`, sola lettura, testi mostrati così come sono), il catalogo unito `catalogo.json` che `src/unisci_catalogo.py` ricava da quelli, e la specifica originale |
| `docs/` | App compilata, pronta per GitHub Pages |
| `android/` | Involucro Android (WebView) e script che produce l'APK |
| `tests/` | Prova automatica su telefono emulato (Playwright) |

## Compilare

```
python3 src/unisci_catalogo.py
python3 src/build.py data/catalogo.json docs [ritagli] [leggio] [omr]
node tests/e2e.js            # prova automatica; con una cartella come argomento salva gli screenshot
node tests/catalogo.js       # controlli sul catalogo a più brani
node tests/metodo.js         # controlli sul metodo versione 3 (varianti, stati, da ripassare, prova, niente riascolto)
node tests/editor.js         # brani nuovi e consolidati, editor di brani e frammenti, Nabucco
node tests/v36.js           # 3.6: slot e andate a scelta, andata in più, ripasso sotto 6, lezione pratica
node tests/v40.js           # 4.0: design Quadrante, passaggio dalla 3.8 senza perdite, tastiera del voto, ritagli
node tests/v37.js           # 3.7: frammenti nuovi e consolidati, passaggi segnati in sessione libera, Regge / Non regge
node tests/v412.js          # 4.1.2: «Nuovi da testare» senza scadenza, recupero dallo storico
node tests/v42.js           # 4.2: cinque stati con pause in giorni, voto alla cieca, backup con la divisione dei frammenti
node tests/v421.js          # 4.2.1: Sufficiente con 2 giorni, rinvio dei passaggi, freccetta della partitura in ogni sezione
node tests/v43.js           # 4.3: «Per scadenza», ciclo intensivo per frammento
node tests/v45.js           # 4.5: tasto Mescola nella composizione dei circuiti
node tests/v46.js           # 4.6: brani suonati a lezione
node tests/v47.js           # 4.7: un passaggio senza voto, a caso, per brano
node tests/v48.js           # 4.8: bilanciamento del carico, previsione, retention desiderata
node tests/v491.js          # 4.9.1: giorni ridotti
node tests/v494.js          # 4.9.4: date promesse, arretrati, salvataggio illeggibile, stato dato dopo
node tests/v500.js          # 5.0: «Regge», massimo e arretrati, un tocco per slot, drop-out, rimasti, cestino, mappa, unioni, voti a memoria, disposizione
node tests/v510.js          # 5.1: memoria di ogni passaggio (confronto con tests/riferimento_memoria.py), taratura, carico previsto, backup
python3 tests/girapagine/genera_audio.py /tmp/gp_audio   # audio sintetico per il gira pagine (fluidsynth e un soundfont)
node tests/girapagine_motore.js /tmp/gp_audio            # 5.2: inseguimento e giri su audio sintetico, dalle note e dalla prova
node tests/unione.js        # 5.2: unione a tre vie dei dati di due dispositivi
node tests/v520.js          # 5.2: sincronizzazione con un Drive finto, telefono e tablet
node tests/girapagine_tempo.js /tmp/gp_audio             # 5.2.2: tempi da 0,35× a 2×, attacchi da un punto qualsiasi, salti
node tests/v520gp.js /tmp/gp_audio                       # 5.2: gira pagine nell'app con un microfono finto, PDF caricato, prova
node tests/v540motore.js /tmp/gp_audio                  # 5.4: senza frammento uguale alla 5.3.2, casi limite di passaggio(da, a)
node tests/v540.js /tmp/gp_audio                         # 5.4: spartito nel circuito, con pagine disegnate e microfono finto
node tests/v550.js                                       # 5.5: registra nel circuito, file con audio e report
node tests/confronto532.js <cartella>                    # 5.4: schermate del gira pagine uguali alla 5.3.2 (serve anche la 5.3.2 compilata)
node tests/v520omr.js <cartella modelli omr>             # 5.2: lettura delle note dentro l'app da una pagina vera (si salta senza modelli)
```

`v42`, `v421`, `v43` e altri provano anche la freccetta della partitura: vanno lanciati su una compilazione con i ritagli (terzo argomento di `build.py`), altrimenti `v421` e `v43` falliscono.

Su Windows: per l'audio sintetico `SF2_DIR` indica la cartella del soundfont; `python3` deve esistere come comando. `android/base/res` contiene `Lr.xml` e `lR.xml`, quindi la cartella va resa sensibile alle maiuscole prima del checkout (`fsutil file setCaseSensitiveInfo <cartella> enable`, a cartella vuota), e `core.autocrlf` va messo a `input`.

## APK Android

```
KS_PASS=… python3 android/build_apk.py --html docs/index.html --out Summum-Studium.apk \
    --version-code 14 --version-name 3.7.1 --keystore /percorso/android-keystore.jks
```

Servono `zipalign` e `apksigner`. A ogni rilascio `--version-code` deve aumentare.

**La chiave di firma non sta in questo repository** (è pubblico). Ogni aggiornamento va firmato con la stessa chiave della versione installata: con una chiave diversa Android rifiuta l'aggiornamento e bisogna disinstallare l'app, perdendo i dati.

Dalla 5.2 l'involucro ha un sorgente, `android/src` (prima era il `classes.dex` della 1.0): una WebView che apre `assets/index.html` e offre a JavaScript il ponte `AndroidApp` (`keepScreenOn`, `saveFile`, `fileApri`, `fileScrivi`, `fileChiudi`, `copy`, `version`, `hasMic`, `captureKeys`, `fullscreen`) e l'accesso a Google Drive. Si compila con `android/compila_involucro.sh` (Gradle, progetto in `android/progetto` con il manifest in chiaro, Android SDK con piattaforma e build-tools 35 in `ANDROID_HOME`), che riempie `android/base`. Gli asset dell'APK sono serviti anche da `https://appassets.androidplatform.net/assets/`, perché onnxruntime non legge `file://`. L'origine della pagina resta `file://`: cambiarla farebbe perdere i dati in `localStorage`.

## Dati dell'utente

Stanno in `localStorage`, chiave `circuiti_studio_v2` (la stessa dalla 1.0). `normalize()` in `src/js/10-base.js` porta qualsiasi salvataggio alla forma attuale senza togliere campi, quindi i backup della 1.0 si importano nella 2.0. Al primo avvio della 2.0 su dati esistenti l'app tiene una copia del salvataggio precedente (`circuiti_studio_v2_prima_della_2`).

## Aggiungere un brano

Metti in `data/` il file dell'analisi (stesso schema degli altri) e aggiungi una riga in `AGGIUNTE` dentro `src/unisci_catalogo.py`. Ogni brano porta con sé le proprie priorità (da 1 a 7), le definizioni e la fonte; sigle e regole dello slot sono quelle del file base `dati_op111.json`. L'identificativo del brano deve essere diverso da quelli già presenti: il file del II movimento dell'op. 111 dichiara `op111` come il I, e lo script lo registra come `op111-2`.

Campo aggiunto dalla 2.1: `impostazioni.stile`. Campi aggiunti dalla 2.0: `target` (tempo target per frammento), `brani_nascosti`, `impostazioni.visto_versione`, sessioni con `tipo: "manuale"` (registrate a mano).

## 4.0: design Quadrante e battute in partitura

Lo stile Quadrante (nero e azzurro; in chiaro carta e arancione) è in `src/stili.css`, i componenti nuovi (anello della Rep,
tastiera del voto, riquadri della home, freccetta della partitura) in fondo a `src/app.css`. Al primo avvio della 4.0 lo stile
passa a Quadrante una volta sola (`impostazioni.quadrante_40`); gli stili di prima restano selezionabili. Pacchetto, firma e chiave
dei dati non cambiano: la 4.0 si installa sopra la 3.x come un aggiornamento.

I ritagli delle partiture **non stanno nel repository** (sono scansioni di edizioni protette). Sono nella cartella dei file del
progetto, `circuiti/partiture-ritagli/`: `partiture.json` (per ogni brano, un elemento per sistema: immagine, prima e ultima battuta,
dimensioni, x delle stanghette) e una cartella di immagini WebP per brano. Si passano a `build.py` come terzo argomento (o con la
variabile `PARTITURE`); `build_apk.py` mette in `assets/partiture/` quello che trova in `docs/partiture/`. Codice: `src/js/15-partiture.js`.
Se le stanghette di un sistema non sono state riconosciute con certezza si mostra il sistema intero.

## 5.2: gira pagine

Pagine e note dei brani del catalogo e modelli della lettura delle note **non stanno nel repository** (scansioni protette, file pesanti). Sono nei file del progetto, `circuiti/girapagine/`: `leggio/` (per brano `pNNN.webp` e `note.js`, più `leggio.json`) e `omr/` (modelli homr in ONNX e onnxruntime-web). Si passano a `build.py` come quarto e quinto argomento (o con `LEGGIO` e `OMR`); `build_apk.py` mette nell'APK `docs/leggio` e `docs/omr`.

Strumenti in `tools/girapagine`: `omr_catalogo.py` (pagine e MusicXML dei brani con homr), `geometria.py` (posizione delle battute sulle pagine, per il cursore), `unisci_note.js` (dai MusicXML a `note.js` e `leggio.json`), `prepara_omr.py` (modelli per l'app). homr è AGPL-3.0. Specifica al § 28.
