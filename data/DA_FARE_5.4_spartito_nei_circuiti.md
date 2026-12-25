# 5.4.0: spartito nei circuiti e gira pagine più accurato

Fatto il 25/12/2026 sul ramo `claude/project-thread-h9t0os`: come funziona e quanto è provato in SPEC § 29, misure in
`tests/girapagine/reale/RISULTATI.md` § 8. L'APK si fa solo quando Alessandro lo chiede (prossimo versionCode: 45).

## Rimasto
- Provare su telefono e tablet veri, con microfono e pedale veri.
- Ripartenze false con il rumore: 28 su 144 prove suonando di fila (7 con il solo riverbero).
- Mano sinistra sola, cadenza dell'op. 9 n. 2, e accorgersi che nello slot si suona un altro punto del brano.
- Telefono in orizzontale: due pagine affiancate troppo piccole. Frammenti su 3-4 pagine: nessun avviso.
- Una trentina di righi con le battute divise in parti uguali. Nabucco, Sinfonia: possibile errore di una battuta tra la 13 e la 148.
- «Fatto» con il cronometro in pausa non riaccende il blocco dello schermo fino al ridisegno (c'era già).

## Come si lancia
- App: `python3 src/unisci_catalogo.py`, poi `python3 src/build.py data/catalogo.json docs <ritagli> <leggio> <omr>`.
- Leggio: la mappa delle battute è in `data/leggio_battute.json`; `tools/girapagine/battute.py` va lanciato una volta sola, su una
  copia del leggio originale, e poi `tools/girapagine/correggi_battute.py`.
- Prove: README. Banco su registrazioni vere: `tests/girapagine/reale/LEGGIMI.md`.

## Non sono nel repository (è pubblico, sono scansioni di edizioni protette)
Nei file del progetto «Applicazione Studio», cartella `circuiti/`: `partiture-ritagli/`, `girapagine/leggio/` (pagine e note),
`girapagine/omr/` (modelli), `android-keystore.jks` (chiave di firma, mai nel repo).
