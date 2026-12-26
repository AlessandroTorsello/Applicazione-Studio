# Banco di prova del gira pagine su registrazioni vere

Serve prima di toccare il motore d'ascolto: le prove sintetiche (`tests/girapagine_*.js`) non bastano, vedi `DIAGNOSI.md`.

Dati fuori dal repository, in `$DATI` (predefinito `/tmp/gp`): audio e MIDI di MAESTRO v3, le note del catalogo (`leggio/`, dai file di progetto).

```
python3 scarica_maestro.py /tmp/gp/audio  # solo le 16 esecuzioni di corpus.json
python3 prepara.py <leggio> <midi> <asap> <uscita>   # verità: posizione, battuta e pagina nel tempo (allinea.py)
./degrada_tutti.sh stanza                 # stanza riverberata, microfono del telefono, rumore (degrada.py)
python3 rendi_lento.py /tmp/gp lento op111_2014 …   # studio lento con note sbagliate, pianoforte digitale
./corre.sh prova taratura --scenari cieco,pratica --cache --pref '{"nuovo":true}'     # motore dell'app; P=4 processi
./corre.sh vecchio tutti --motore prototipi/62-motore-5.2.3.js --scenari intero,cieco,giusta,pratica
node riassunto.js prova=/tmp/gp/ris/prova
node qualita_omr.js                       # quante note suonate ci sono nel catalogo, pagina per pagina
```

- `prova.js`: scenari (`intero`, `cieco`, `giusta`, `pratica`, `esporta`), `--audio stanza|lento|…`, `--rif altra` (note vere di un altro pianista).
- Parametri: si scelgono solo su `taratura`; `verifica` serve a controllare. Non scrivere `{}` negli argomenti di `corre.sh` (lo sostituisce xargs).
- `--cache` tiene i fotogrammi dell'estrattore su disco, con la rete e il codice dell'estrattore nella chiave.
- `addestra/`: come è stata addestrata la rete (`scarica.py`, `spettri.js`, `addestra.py`); brani diversi da quelli del corpus.
- `RISULTATI.md`: registro delle misure.
- 5.3.1: aggiungere `--preme --perse` (tasto premuto alle ripartenze). Per Scriabin serve il leggio con le note dai MIDI e la verità rifatta con `prepara.py`.
- 5.4.0: scenari `frammento` (studio dentro un circuito) e `dritto` (si suona di fila: ogni ripartenza è un errore), con `--modo passaggio|sempre|tasto`, `--seme`, `--np` (prove per esecuzione). Motore di confronto: `prototipi/62-motore-5.3.2.js`. Una correzione si tara sul seme 1 e si conferma su un seme mai usato.
- Registrazioni proprie: `--corpus file.json` (stesso formato di `corpus.json`, con `gruppo` = taratura, verifica o duo), `--stanza` (nelle pause il rumore vero della registrazione), `--da N` (primo frammento), `--traccia` (posizione ogni secondo).
