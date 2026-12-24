# Perché il gira pagine non trovava il passaggio (diagnosi, 24/12/2026)

Prova su registrazioni vere, non sintetiche: 16 esecuzioni di MAESTRO v3 (concorso Yamaha, pianoforte da concerto) di 9 brani che
Alessandro sta studiando. Posizione vera nota dal MIDI del pianista, allineato alle note lette dallo spartito. Cinque esecuzioni
usate per scegliere i parametri («taratura»), undici solo per verificare. Lo scenario «studio» taglia spezzoni di 4-14 s, li ripete
2-4 volte, a volte li interrompe, con pause da 0,3 a 5 s, e poi passa altrove. Come rifare tutto: `LEGGIMI.md`.

**Limite principale:** nessuna misura viene dal suo telefono né dal suo pianoforte. La stanza e il microfono sono simulati.

## Che cosa succedeva (motore 5.2.3, uguale fino alla 5.2.5)

- Nello studio la posizione era giusta (entro due battute) il **38%** del tempo e la pagina il 65%. Quasi una ripresa su due non veniva ritrovata.
- Attaccando a caso con aperta la prima pagina, si ritrovava entro 5 s il 45% delle volte.
- Nell'esecuzione intera andava meglio: pagina giusta l'84% del tempo, minimo 59%.

La lamentela si riproduce quindi soprattutto nello studio vero, con riprese e pause. Le prove precedenti usavano audio sintetico e
un brano di 60 battute: per questo dicevano 94-100%.

## Cause, dalla più pesante

1. **Che cosa ascoltava.** La chroma riduce ogni suono a 12 classi, senza ottava, e la confrontava con un suono sintetico ricavato
   dalle note. Su un pianoforte vero con pedale molti punti del brano si somigliano: il punto vero era il più simile in assoluto solo nel
   4-33% dei fotogrammi. Prova: lo stesso inseguitore nuovo con la vecchia chroma nello studio resta al 33-44% (Rach. op. 39 n. 6), con gli
   attacchi nota per nota sale all'85%.
2. **Come cercava.** Seguiva un solo punto con un DTW: una ripresa era per lui un errore da sopportare finché il costo non diventava
   troppo alto. Non aveva il concetto di «ti sei fermato e ricominci da un'altra parte».
3. **Una fiducia che non diceva niente.** Mediana 0,97-1,00 anche quando la posizione era sbagliata. Perciò mostrava la battuta sbagliata
   con sicurezza, e girava.
4. **La pagina andava solo avanti.** Tornava indietro solo con un salto riconosciuto; una ripresa persa restava con la pagina sbagliata aperta.
5. **Il tempo di partenza.** Il riferimento era a 100 semiminime al minuto se lo spartito non lo diceva: con il tempo medio vero l'Arietta passa
   dal 61 all'84% e Mephisto dal 69 al 90%. In più, dopo un ascolto andato male si salvava un tempo sbagliato per la volta dopo.
6. **Le note lette male (OMR).** Il catalogo ha tra il 69% (op. 9 n. 2) e il 97% delle note suonate; alcune pagine molto meno (Fantasia op. 28, due
   pagine al 26-34%; Arietta, due pagine al 63-74%). Pesa in quelle pagine, ma non è la causa principale: con le note vere di un altro pianista
   al posto dell'OMR il motore nuovo nello studio passa dal 71 al 70% (quattro esecuzioni di verifica: tre uguali o migliori, la Fantasia peggiore).

Letto nel codice, non misurato sul telefono: il microfono Android può partire con zeri digitali. In quel caso il rumore di fondo
stimato scendeva a −120 dB e per minuti nessuna pausa veniva riconosciuta. Corretto.

## Che cosa cambia nella 5.3.0

- Una rete piccola riconosce quando comincia ognuno degli 88 tasti (14.378 pesi, addestrata su altri brani di MAESTRO).
- Un modello probabilistico tiene insieme tutte le posizioni del brano e 14 tempi (0,17-3,1 volte). Dopo un silenzio può ripartire da ovunque.
- La fiducia è una probabilità vera: sotto 0,5 dice «Cerco dove sei…» e non gira.
- La pagina segue anche all'indietro.

## Prima e dopo

@@TAB@@

## Dove sbaglia ancora

- **Scriabin op. 9 n. 2 e Fantasia op. 28:** le note lette dallo spartito sono troppo sbagliate in alcune pagine.
- **Passaggi identici** in due punti del brano: finché la musica è uguale non si può sapere quale sia. Conta la pagina aperta.
- **Giri sbagliati:** nello studio non calano, perché ora la pagina si muove di più; di solito si corregge da sola in pochi secondi.
- **Nabucco** e gli spartiti caricati da lui non sono in MAESTRO: non misurati.
- Velocità misurata su un server; sul telefono non è misurata.

La rete e le prove usano MAESTRO v3 (Hawthorne e altri, 2019), licenza CC BY-NC-SA 4.0: solo uso non commerciale.
