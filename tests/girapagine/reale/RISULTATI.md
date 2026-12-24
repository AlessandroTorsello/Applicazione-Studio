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
