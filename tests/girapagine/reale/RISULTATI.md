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
