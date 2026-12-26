# Programma "Summum Studium" (già "Circuiti di studio") — specifica (v3.1)

Prima di scrivere codice leggi tutto questo file. Insieme ricevi `dati_op111.json`, il catalogo dei frammenti. I testi del catalogo (vincoli, verifiche, note) vanno mostrati così come sono: non riscriverli, non riassumerli, non completarli.

## 1. Contesto

L'utente è un pianista che studia per micro-circuiti alternati. Sceglie alcuni frammenti brevi e li suona a rotazione per 3-4 giri, chiamati "andate". In ogni andata ogni frammento ha uno slot di 4 ripetizioni (Rep 1-4), e ogni Rep ha un'istruzione precisa.

Il programma serve a tre cose:
1. Scegliere dal telefono i frammenti di ogni brano.
2. Guidare lo studio una Rep alla volta, con il significato delle sigle sempre a portata di mano.
3. Registrare i dati e i minuti, con il riepilogo di sessione e di giornata e lo storico dei giorni precedenti.

**Niente tempi prestabiliti.** Il programma non impone e non suggerisce durate (di slot, blocco o pausa) e non manda avvisi a tempo. Il cronometro è solo un riferimento e serve a sommare i minuti effettivi.

## 2. Piattaforma

- Un unico file `index.html` (HTML + CSS + JS, nessuna dipendenza esterna obbligatoria), mobile-first, utilizzabile offline.
- Il catalogo `dati_op111.json` è incorporato nel file come costante JS.
- I dati dell'utente stanno in `localStorage`, con letture e scritture protette da try/catch.
- Esporta/importa di tutti i dati utente in JSON (Impostazioni). È obbligatorio, perché `localStorage` può essere svuotato.
- L'interfaccia è in italiano.

## 3. Concetti

| Concetto | Definizione |
|---|---|
| Brano | Pezzo del repertorio. Per ora: op. 111 (completo), Mephisto Valzer e Fantasia op. 28 (vuoti, `completo: false`). |
| Priorità | Come sono organizzati i passaggi: 7 gruppi in ordine di urgenza (1 = più urgente). Ogni frammento ne ha esattamente una. |
| Famiglia | Gruppo di frammenti con tecniche simili, che si lavorano con lo stesso metodo (es. 56-57 e 132-133). Un frammento con `famiglia: null` non ha frammenti simili. |
| Frammento | Voce del catalogo: brano + battute. Occupa uno slot. Alcuni frammenti sono l'unione di due parti (campo `parti`, es. 16-19 = 16-18 + 18-19). |
| Sigla | Uno dei 16 vincoli tecnici (RIT, CHUNK, BLOC…), con la sua definizione. |
| Slot | Posizione nel circuito: A1, B1, C1… La lettera indica la posizione, non il brano. A1, B1 e C1 possono essere frammenti dello stesso brano. |
| Circuito | Sequenza ordinata di slot ripetuta per 3-4 andate. Circuito 1 = slot …1, circuito 2 = slot …2. |
| Andata | Un giro completo del circuito. |
| Sessione | Uno o più circuiti suonati di seguito. |
| Giornata | Tutte le sessioni della stessa data. |

## 4. Catalogo (`dati_op111.json`, sola lettura)

- `definizioni`: testo delle definizioni di priorità e famiglia.
- `brani[]`: `id`, `nome`, `completo`.
- `priorita[]`: `n` (1-7), `nome`, `perche`.
- `famiglie[]`: `id`, `nome`, `frammenti[]` (id).
- `sigle[]`: `sigla`, `nome`, `come_si_fa`, `cosa_allena`, `origine`.
- `regole_slot`: testi fissi per Rep 1, Rep 2-3, Rep 4, andate, drop-out, regola di arresto, cosa annotare, verifica a due settimane.
- `regole_circuito`: solo da consultare. Il programma non ne ricava avvisi.
- `frammenti[]`, ciascuno con:
  - `id`, `brano`, `battute`, `titolo`, `priorita` (1-7), `famiglia` (id o null), `nodo_motorio`;
  - `andate`: chiavi `"1"` e `"2"`, a volte anche `"3"` e `"4"`; ogni andata ha `rep2` e `rep3`;
  - `rep4_verifica`;
  - facoltativi: `parti[]`, `note`, `trillo_3_5`.
- Nei frammenti uniti, i testi hanno una riga per parte, con il prefisso `bb. X-Y:` e separati da `\n`. Vanno mostrati come due righe distinte, con le battute in evidenza.

**Testo di Rep 1** per tutti i frammenti: `regole_slot.rep1`.

**Andata da mostrare:** si usa la chiave dell'andata corrente, se esiste. Altrimenti l'andata 3 usa `"1"` e l'andata 4 usa `"2"`.

## 5. Dati utente (`localStorage`)

```
{
  "versione": 2,
  "frammenti_utente": [ /* stesso schema di frammenti[], creati a mano */ ],
  "brani_utente": [ /* eventuali brani aggiunti */ ],
  "impostazioni": { "tema": "scuro" | "chiaro" },
  "sessione_aperta": { /* stato completo per riprendere: circuito, andata, slot, rep corrente, cronometri */ },
  "sessioni": [
    {
      "id": "...", "data": "YYYY-MM-DD", "inizio": ISO, "fine": ISO,
      "circuiti": [
        { "n": 1, "andate_previste": 3, "slot": [ { "etichetta": "A1", "frammento": "<id>" }, ... ] }
      ],
      "log": [
        {
          "circuito": 1, "andata": 2, "etichetta": "A1", "frammento": "<id>", "brano": "<id>",
          "secondi": 312,
          "rep_completate": 4,
          "rep1_pulita": true | false | null,
          "diagnosi": "b. 26 q3, sx anticipa",
          "tempo_rep4": 104 | null,
          "arresto": false,
          "drop_out": false,
          "note": ""
        }
      ]
    }
  ]
}
```

Ogni slot effettivamente suonato produce una voce in `log`. I minuti si calcolano **solo** dai secondi cronometrati.

## 6. Schermate

### 6.1 Home
- Minuti di oggi: totale e per brano.
- Pulsanti: "Nuova sessione", "Riprendi sessione" (se ce n'è una aperta), "Storico", "Sigle e regole", "Impostazioni".

### 6.2 Selezione dei frammenti
- Elenco per brano, aperto a fisarmonica.
- Dentro ogni brano: le priorità 1-7 in ordine, con nome e motivo.
- Dentro ogni priorità: i frammenti raggruppati per famiglia, sotto un'intestazione col nome della famiglia. I frammenti senza famiglia sono elencati da soli.
- Ogni frammento ha battute, titolo e una casella da spuntare. Toccandolo si apre l'anteprima completa: nodo motorio, Rep 2-3 per ogni andata, verifica Rep 4, note.
- Per i brani incompleti compare "Frammenti da inserire" con il pulsante "Aggiungi frammento". Il modulo chiede battute, titolo, priorità (1-7), famiglia (una esistente, una nuova o nessuna), nodo motorio, Rep 2 e Rep 3 per le andate 1 e 2 (3 e 4 facoltative), verifica Rep 4 e note. Si salva in `frammenti_utente`. Lo stesso modulo funziona anche per l'op. 111.

### 6.3 Composizione dei circuiti
- Si distribuiscono i frammenti selezionati negli slot (A1, B1, C1, …; A2, B2, …), trascinandoli o con un selettore. Per ogni circuito si sceglie il numero di andate (3 o 4).
- Lo stesso brano può occupare più slot dello stesso circuito.
- **Nessun avviso né vincolo** sulla composizione. Un link "Regole di Fable" porta alla pagina 6.7, solo da consultare.
- Pulsante "Inizia".

### 6.4 Esecuzione (una Rep alla volta)
- **Intestazione fissa:** `Circuito 1 · Andata 2/3 · Slot B1`, poi brano, battute e titolo. Sotto, un indicatore di posizione: gli slot del circuito e i quattro pallini Rep 1-4.
- **Corpo:** sullo schermo c'è **una sola Rep**, con il suo numero grande e l'istruzione completa:
  - Rep 1 → `regole_slot.rep1`;
  - Rep 2 → `andate[n].rep2`;
  - Rep 3 → `andate[n].rep3`;
  - Rep 4 → `regole_slot.rep4` più `rep4_verifica`.
- Un grande pulsante **"Fatto"** passa alla Rep successiva. Dopo Rep 4 si va allo slot successivo, alla fine dell'andata alla successiva.
- **Dati raccolti dentro il flusso, senza obbligo:**
  - dopo "Fatto" su Rep 1, due campi rapidi: Rep 1 pulita (sì / no) e diagnosi (una riga);
  - dopo "Fatto" su Rep 4: tempo di Rep 4 in bpm, precompilato con l'ultimo valore registrato per quel frammento;
  - in qualsiasi momento: "Regola di arresto applicata" (casella) e note.
- Pulsanti secondari "Indietro" (Rep precedente) e "Salta slot".
- **Sigle cliccabili.** Ogni sigla maiuscola nei testi (RIT, CHUNK, ACC, BLOC, MUTA, DIN, ALT, NODO, STAC, DOPPIE, CIECO, ROT, CLIC, MENT, PESO, TRILL) è un link. Toccandola si apre un **pannello laterale** con nome, come si fa, cosa allena e origine. Il pannello si chiude e si torna alla stessa Rep. Il riconoscimento è su parola intera e maiuscola: "TRILL" non deve scattare su "trillo".
- **Sezioni richiudibili:** nodo motorio, note, e le regole fisse (Rep 2-3 senza pedale a mp, regola di arresto).
- **Cronometro di riferimento:** misura il tempo dello slot e quello della sessione, con pausa e ripresa. Nessun obiettivo, nessun allarme, nessuna pausa imposta.
- **Drop-out:** all'andata 3, se Rep 1 è "sì", il programma chiede "Drop-out: salta l'andata 4?". Si può segnare anche a mano in qualsiasi momento. Un frammento in drop-out viene saltato nelle andate successive della sessione.
- Lo stato si salva a ogni "Fatto" in `sessione_aperta`. Chiudendo la pagina si riprende dalla stessa Rep.

### 6.5 Riepilogo della sessione
- Tabella per brano: ogni frammento con i minuti totali (somma di tutte le andate), le andate fatte, le Rep 1 pulite sul totale, l'ultimo tempo di Rep 4 e lo stato di drop-out.
- Subtotale dei minuti per brano, poi totale della sessione.
- Pulsante "Copia come testo" per un riepilogo leggibile da incollare altrove.

### 6.6 Giornata e storico
- **Giornata:** somma di tutte le sessioni della data, per brano e totale, più l'elenco delle sessioni.
- **Storico (backlog):** elenco dei giorni, dal più recente, con minuti totali e per brano. Toccando un giorno si apre il dettaglio: sessioni, frammenti, minuti, dati inseriti.
- **Per frammento:** cronologia di tempo di Rep 4 e Rep 1 pulita, in lista o con un grafico semplice. Se ci sono dati su almeno 14 giorni e il tempo di Rep 4 non è salito, compare il testo di `regole_slot.verifica_2_settimane`.
- Totali settimanali, se è semplice.

### 6.7 Sigle e regole
- Consultazione di tutte le 16 sigle, delle definizioni, di `regole_slot` e `regole_circuito`.

### 6.8 Impostazioni
- Tema chiaro/scuro.
- Esporta e importa i dati utente (JSON).
- Importa un catalogo aggiuntivo con lo stesso schema di `dati_op111.json`, per Mephisto e Scriabin. I frammenti con `id` uguale si aggiornano, quelli nuovi si aggiungono, i log restano intatti.
- Azzera i dati, con conferma.

## 7. Requisiti di qualità

- Si usa con una mano, sul leggio: caratteri grandi, pulsante "Fatto" grande e in basso, contrasto alto, tema scuro.
- L'istruzione della Rep corrente è l'elemento più visibile dello schermo.
- Nessun dato si perde: si salva a ogni azione.
- L'app non modifica mai da sola un testo del catalogo. Dalla 3.1 l'utente può farlo con l'editor (§ 10): l'originale resta e si può ripristinare.

## 8. Fuori ambito per ora

- La registrazione dell'audio: l'app non registra, per la Prova e per il riascolto settimanale si usa un registratore o un'altra app.
- La sincronizzazione tra dispositivi (solo export/import).

## 9. Metodo, versione 3 (app 3.0.0)

Dal confronto «Rivedere il metodo di studio» dell'11/11/2026. Le regole di composizione dei circuiti (§ 6.3 e «Regole del circuito») **non cambiano**. Le regole sono scritte come dati in `data/metodo_v3.json`, che `src/unisci_catalogo.py` unisce al catalogo (`CATALOGO.metodo`, più `metrica` e `resistenza` dentro ogni brano e le voci riscritte di `regole_slot`). Intervalli, soglie e tabella degli errori sono scelte di lavoro, non dati di letteratura: si correggono in quel file.

Il catalogo ora ha quattro brani (`op111`, `op111-2`, `mephisto`, `scriabin28`), ognuno con le sue priorità.

### 9.1 Una coppia di vincoli per sessione

- In una sessione ogni frammento usa **una sola coppia** di vincoli (Rep 2 e Rep 3) in tutte le andate. Prima erano i testi dell'andata in corso.
- La coppia predefinita alterna tra i giorni: la prima volta quella dell'andata 1 del catalogo, il giorno di studio successivo quella dell'andata 2, poi 3 e 4 se esistono, poi di nuovo la 1. Se il frammento è già stato studiato oggi resta la coppia di oggi.
- Molti testi dell'andata 2 dicono «come in andata 1»: quando la coppia in uso è la 2, sotto il testo compare quello richiamato.
- Nel foglio di Rep 1, alla prima andata del frammento, si vedono i vincoli di oggi e il pulsante «Cambia». Si sceglie l'errore trovato da una tabella (9 voci: mani non insieme, dita diseguali, salto, cambio di posizione, suono duro, voci, trillo, pulsazione, memoria) e l'app propone le sigle adatte per Rep 2 e Rep 3; in alternativa si sceglie un'altra coppia del catalogo. «Cambia vincolo» resta disponibile anche nelle schermate di Rep 2 e Rep 3.
- Nel registro ogni voce porta `coppia`, e se scelti a mano `vincolo_rep2`, `vincolo_rep3`, `errore`. La pagina del frammento ha la sezione «Vincoli usati»: per ogni vincolo, in quanti giorni è stato usato e com'era il test del giorno di studio successivo.

### 9.2 Livelli da 0 a 4 (fino alla 3.1; dalla 3.2 vedi § 11)

- `livelli[id frammento] = { l, data, prossimo, visto }`. Intervalli: livello 0 = 1 giorno, 1 = 2, 2 = 4, 3 = 8, 4 = 16 (mantenimento).
- Il **test** è la prima Rep 1 del giorno per quel frammento (una sola al giorno, qualunque sessione). Pulita: sale di un livello. Sporca: scende di un livello, non torna a 0. Senza risposta: il livello non cambia.
- Il test si applica quando si conferma il foglio di Rep 1; tornando indietro la risposta si può cambiare e il livello si ricalcola. Scartare o eliminare la sessione, o eliminare la voce, annulla l'effetto del test; correggere «Rep 1 pulita» nello storico lo ricalcola.
- Il drop-out dentro la sessione non cambia il livello.
- Home: scheda «Da ripassare oggi» con il numero di frammenti il cui intervallo è scaduto. Selezione: in cima gli stessi frammenti, divisi per brano e in ordine di priorità (le priorità sono proprie di ogni brano, quindi non si mescolano tra brani), con «Seleziona tutti».
- Il livello si vede nella riga del frammento e nella sua pagina, dove si può correggere a mano o togliere il frammento dalla rotazione.

### 9.3 Condizioni reali più spesso (dalla 3.2 la soglia è il voto, § 11)

- Livelli 0-1: Rep 2-3 a mp e senza pedale, come prima.
- Dal livello 2 (contato dopo il test del giorno): avviso in Rep 3 «con dinamica e pedale reali, mantenendo il vincolo».
- Frammenti di resistenza (`brani[].resistenza`, oggi la priorità 2 del Mephisto): avviso in Rep 2 e Rep 3 fin dal livello 0, dinamica scritta e test di PESO; se l'avambraccio si indurisce ci si ferma.

### 9.4 Cucitura e Prova

Due tipi di sessione in più, scelti in «Nuova sessione» insieme a Libera e Circuito. Per entrambi si sceglie un brano e un tratto, dal frammento… al frammento…, nell'ordine delle battute.

- **Cucitura**: frammenti consecutivi (restano fuori quelli fatti di battute sparse, come «1, 3, 5»). Per ogni giuntura due passi: le ultime 2 battute del frammento N più le prime 2 del frammento N+1, poi N e N+1 di fila una volta all'85-90%. Alla fine si registra se la giuntura è pulita. Voce del registro: `cucitura`, `da`, `a`, `passi`, `giuntura_pulita`, `secondi`, `note`.
- **Prova**: una sezione o il brano intero, una sola volta, senza fermarsi; l'app cronometra e ricorda di registrare con un altro strumento. Nel riepilogo, «Segna i punti sporchi»: i frammenti spuntati tornano al livello 0 con ripasso oggi. Voce del registro: `prova`, `frammenti[]`, `sporchi[]`, `secondi`, `note`.

### 9.5 Metrica adatta al brano

- Ogni brano ha una metrica: `tempo` (op. 111 I movimento, Mephisto) o `suono` (Arietta, Fantasia op. 28). Si cambia in Impostazioni, toccando il brano (`metrica[id brano]`).
- **Riascolto settimanale** (Storico): per i frammenti studiati negli ultimi 7 giorni un voto da 1 a 3 (1 = non ci siamo, 2 = accettabile, 3 = come lo voglio), dato riascoltando le Rep 4 registrate. `riascolti[] = { frammento, data, voto }`. La home lo ricorda dopo 7 giorni dall'ultimo voto.
- Verifica a due settimane: per i brani «tempo» resta sui bpm di Rep 4; per i brani «suono» scatta se in 14 giorni il voto non sale (e non è già 3).
- Nei brani «suono» il foglio del tempo di Rep 4 ricorda che il tempo è facoltativo.

### 9.6 Dati e aggiornamento

Tre campi nuovi nei dati utente: `livelli`, `riascolti`, `metrica`. I dati della 2.x restano così come sono; lo storico precedente non ha `coppia`, quindi ogni frammento riparte dalla coppia 1 e fuori dalla rotazione finché non fa il primo test. Al primo avvio dopo l'aggiornamento compare «Novità della versione 3».

## 10. Brani nuovi e consolidati, editor (app 3.1.0)

Richiesta di Alessandro del 12/11/2026. Il catalogo ha un quinto brano, `nabucco` (84 frammenti), da `data/dati_nabucco.json`.

### 10.1 Un brano con più estratti

Il Nabucco riunisce due estratti, Sinfonia (bb. 1-329) e concertato «S'appressan gl'istanti» (bb. 1-63), e le battute ripartono da 1. Resta **un solo brano**. L'app riconosce gli estratti dai titoli: valgono come «sezioni» solo se tutti i titoli del brano hanno il prefisso «Nome · », i nomi sono almeno due e ognuno occupa un tratto continuo nell'ordine del catalogo. Con le sezioni: l'ordine dei frammenti è per sezione e poi per battuta; in Cucitura e Prova il brano si sceglie un estratto alla volta (non esiste una giuntura tra la fine della Sinfonia e l'inizio del concertato).

### 10.2 Stato del brano: nuovo o consolidato

- `stato[id brano]` = `nuovo` | `consolidato`. Predefinito: quello del catalogo (`nabucco` è nuovo, gli altri quattro consolidati); un brano aggiunto dall'utente nasce nuovo. Si cambia dalla scheda del brano, quando si vuole e nei due sensi.
- **Brano consolidato**: tutto come al § 9 (slot da 4 Rep, test del giorno, livelli).
- **Brano nuovo**: lo slot diventa uno **slot di controllo**. 5-7 ripetizioni al 50-65%, alternando i due vincoli dell'andata 1 (ripetizioni dispari: vincolo di Rep 2; pari: vincolo di Rep 3). Niente Rep 1 a freddo, niente Rep 4, niente tempo da annotare, nessun livello. Dalla quinta ripetizione il pulsante è «Slot finito», con «Un'altra ripetizione» fino alla settima. Alla fine: «Controllo senza errori?» (facoltativo). Voce del registro: `controllo`, `rep_completate` (ripetizioni), `senza_errori`, `coppia`.
- La forma dello slot è decisa all'inizio della sessione per ogni frammento (`slot.ctrl`): un circuito può mescolare brani nuovi e consolidati, anche se per i nuovi è meglio un circuito di soli frammenti dello stesso brano (l'app non lo impone, come per le altre regole di composizione).
- La scheda del brano nuovo dice quanti frammenti sono stati senza errori nelle ultime due sessioni di controllo. È solo un'indicazione: il passaggio a consolidato lo decide l'utente, per tutto il brano.
- Numeri e testi sono in `data/metodo_v3.json`, voce `nuovi`. Fonte: la pagina «Come usare il documento» dell'analisi del Nabucco, che riporta il metodo per i passaggi nuovi; la soglia delle due sessioni è una proposta di quell'analisi, non una regola.

### 10.3 Editor di brani e frammenti

- **Aggiungere un brano**: nome e stato; si apre subito la sua scheda (`#brano/<id>`), raggiungibile anche da Impostazioni toccando il brano e dalla selezione dei passaggi.
- **Dividere il brano in frammenti** (`#dividi/<id>`): prima e ultima battuta, poi «ogni N battute» oppure «punti di taglio» (le battute in cui inizia un nuovo frammento), con anteprima. Crea frammenti vuoti: solo battute e un eventuale titolo comune. I frammenti che il brano ha già restano.
- **Cambiare un frammento** (`#form/<brano>/<id>`): battute, titolo, priorità, famiglia, nodo motorio, vincoli delle andate, verifica, note. Vale per qualsiasi frammento, anche del catalogo. Il titolo non è più obbligatorio.
- **Dividi in due**: si indica la battuta in cui inizia la seconda parte; la prima tiene l'id, quindi storico, livello e tempo target; i testi sono copiati in entrambe.
- **Unisci al seguente**: un solo frammento con le battute di entrambi; i testi diversi vanno uno sotto l'altro con il prefisso «bb. X-Y:».
- **Togliere**: un frammento aggiunto si elimina; uno del catalogo si nasconde (`frammenti_nascosti[]`) e si ripristina dalla scheda del brano.
- I frammenti del catalogo non vengono mai riscritti: la modifica è una copia in `frammenti_utente[]` con lo stesso id, che prende il posto dell'originale; «Ripristina l'originale» la toglie. Lo storico resta sempre collegato all'id.
- I brani aggiunti a mano non hanno priorità con un nome: nella selezione i loro frammenti sono un elenco semplice in ordine di battuta.

### 10.4 Nome

Dalla 3.1.0 l'app si chiama **Summum Studium**: titolo, manifest della web app, nome sotto l'icona Android, nome del file di backup. Non cambiano l'identificativo del pacchetto Android (`app.circuiti.studio`), la chiave di firma e la chiave dei dati (`circuiti_studio_v2`): così l'aggiornamento si installa sopra la versione precedente senza perdere nulla.

### 10.5 Dati

Due campi nuovi: `stato` e `frammenti_nascosti`. I dati delle versioni precedenti restano così come sono.

## 11. Revisione del 12/11/2026: voto in decimi (app 3.2.0)

Chiesta da Alessandro nel confronto sul metodo: niente intervalli fissi, si studia sempre ciò che sta peggio, con qualche giorno di pausa tra frammenti simili; «Rep 1 pulita sì/no» non dice nulla su tempo e suono. Sostituisce i livelli del § 9.2. I numeri stanno in `data/metodo_v3.json`, voce `voto`, e sono scelte di lavoro.

### 11.1 Il voto

- Dopo la **prima Rep 1 del giorno** (il test a freddo) il foglio di Rep 1 chiede un voto da 0 a 10, a passi di 0,5, sulla metrica del brano: pulizia al tempo per i brani «tempo», suono per i brani «suono». Le altre Rep 1 dello stesso giorno chiedono solo la diagnosi. Il voto è facoltativo.
- Punti di riferimento (nel foglio, nel riascolto e nelle regole): 10 = al tempo target, pulito, suono giusto; 8-9 = un piccolo difetto; 7 = pulito ma sotto tempo, o note giuste con suono duro o diseguale; 5 = errori in un punto; 3 = errori in più punti o fermate; 0 = non si riesce a suonare.
- **Voto attuale** = ultimo voto − 0,25 per ogni giorno da allora, mai sotto 0. Un 10 torna a 7 in 12 giorni.
- Il voto non si salva per frammento: si ricava ogni volta dal registro (voci con `test` e `voto`, più il voto appena dato nello slot aperto) e da `riascolti` (`fonte`: `riascolto`, `mano`, `prova`). Così eliminare o scartare una sessione, o una voce, toglie anche il suo voto.
- Nello stesso giorno prevale il voto a mano, poi il riascolto, poi la prova, poi il test.

### 11.2 Da ripassare oggi

- Entra un frammento di un brano consolidato e visibile, già votato almeno una volta, con il voto attuale **sotto 7**, oppure **arrivato a 7 in un giorno successivo** al voto (così un 10 torna dopo 12 giorni esatti e un 7 dato oggi torna domani). I frammenti mai votati e i brani nuovi restano fuori: altrimenti la lista conterrebbe tutto il catalogo.
- Ordine: per brano; dentro il brano dal voto attuale più basso, a parità la priorità, poi la battuta.
- **Pausa tra frammenti simili**: se un altro frammento della stessa famiglia è stato studiato negli ultimi 2 giorni (oggi compreso), il frammento va in fondo al suo brano, sotto il titolo «Famiglia studiata di recente». «Seleziona tutti» spunta solo gli altri.
- Home: scheda «Da ripassare oggi» con il numero. La riga del frammento mostra il voto attuale e fra quanti giorni torna da ripassare.

### 11.3 Effetti del voto

- **Rep 3 reale** (dinamica e pedale reali, mantenendo il vincolo) se il voto di oggi è almeno 7. I frammenti di resistenza restano sempre nella dinamica scritta.
- **Prova**: i frammenti con punti sporchi prendono 5 come voto del giorno (`fonte: "prova"`, con `sid` della sessione), se il loro voto attuale non è già più basso.
- **Riascolto settimanale**: voto da 0 a 10 per ogni frammento studiato negli ultimi 7 giorni; sostituisce il voto di quel giorno. Tolto nella 3.3 (§ 12).
- **Voto a mano** dalla pagina del frammento: vale come voto di oggi e prevale sugli altri.
- **Verifica a due settimane** per i brani «suono»: scatta se in due settimane il voto non sale (e non è 10).
- **Vincoli usati**: per ogni vincolo, di quanto cambia in media il voto del test al giorno di studio successivo.
- **Drop-out**: invariato. Alla terza andata di un circuito con più di tre andate è una casella nel foglio di Rep 1 (prima era un secondo foglio).

### 11.4 Dati e aggiornamento

- Voci del registro: `voto` (numero o `null`) accanto a `test: { g }`. `rep1_pulita` non si scrive più; le voci vecchie la conservano e la mostrano.
- `riascolti[]`: `{ frammento, data, voto, scala: 10, fonte, t, sid? }`. Al primo avvio della 3.2 i voti 1-3 senza `scala` diventano 3, 7, 10 (il valore originale resta in `da3`).
- `livelli` resta nei dati e nel backup ma non si usa più. Le regole di composizione dei circuiti non cambiano.

## 12. Niente riascolto settimanale (app 3.3.0)

Chiesto da Alessandro il 12/11/2026: «basta il voto che do io».

- Il **riascolto settimanale** non c'è più: niente schermata, niente pulsante nello Storico, niente promemoria in home, niente campo nella pagina del frammento. I voti di riascolto già dati restano nei dati e contano ancora.
- **Verifica a due settimane** per i brani «suono»: usa solo i voti del test a freddo.
- Una proposta di sostituirlo con un'azione «Dopo la lezione» (passaggi segnalati dall'insegnante a voto 5) è stata scartata da Alessandro.

## 13. Libero o tecnica scritta a mano (app 3.4.0)

Chiesto da Alessandro il 12/11/2026: poter non usare nessuna tecnica, o usarne una che non sta scritta.

- Nel foglio «Cambia vincolo», sotto le coppie del catalogo, la sezione «Oppure fuori dal catalogo»: **Libero** (Rep 2 e Rep 3 senza tecnica) oppure due campi di testo, «Una tecnica tua per Rep 2» e «E per Rep 3»; un campo vuoto vale «libero». Se il testo è una sigla del catalogo (anche in minuscolo) diventa quella sigla.
- Come gli altri vincoli scelti a mano vale per il frammento in tutte le andate della sessione e si registra in `vincolo_rep2` / `vincolo_rep3` (il valore `"libero"` oppure il testo scritto), senza `errore`. Nello storico si legge «libero, senza vincolo» o «scelto da te: … / …»; in «Vincoli usati» compare come gli altri.
- Le tecniche scritte già usate si ripropongono nei campi (suggerimenti del campo di testo).

## 14. Varianti scelte da te, Rep di contesto, MET (app 3.5.0)

Deciso da Alessandro il 12/11/2026 (elenco completo in `DA_FARE_metodo_e_app.md`, punti 1-15). Il principio dello slot non cambia: cambia chi sceglie le varianti. Le regole di composizione dei circuiti restano intatte.

### 14.1 Varianti

- Per Rep 2 e Rep 3 di ogni frammento la variante si sceglie una per una dal foglio «Scegli variante»: **nessuna** (predefinita), una **sigla** dell'indice (anche partendo dalla tabella degli errori, che resta come suggerimento) oppure una **tecnica scritta a mano**. In `S.vincoli[fid] = { r2, r3 }`: la sigla, `"libero"` o il testo.
- La scelta resta per le andate successive della sessione finché non la cambi. Non passa da una sessione all'altra.
- I testi Rep 2/Rep 3 delle andate del catalogo non sono più istruzioni: restano nei dati e si leggono come «Suggerimenti del catalogo» sotto la Rep. Diventano inutili l'alternanza della coppia tra i giorni, la regola «andata 3 = andata 1» e il cambio di vincolo dopo la diagnosi.
- Brani nuovi (slot di controllo): ripetizioni dispari con la variante A, pari con la variante B, scelte allo stesso modo.
- Registro: `vincolo_rep2` / `vincolo_rep3` come prima. Le voci fino alla 3.4 con `coppia` o `errore` si leggono ancora.

### 14.2 Slot

- **Rep 1** è il test a freddo solo alla prima andata del frammento nella sessione, poi il voto da 0 a 10. Niente riga di diagnosi (le voci vecchie la conservano).
- Nelle andate successive al posto di Rep 1 c'è la **Rep di contesto**: il frammento con 2 battute prima e 2 dopo, all'85-90%, senza voto.
- **Rep 4** è un'esecuzione: niente metronomo e nessuna domanda alla fine. Il tempo di Rep 4 (`tempo_rep4`) e il tempo target non si chiedono più; i dati vecchi restano e si leggono nello storico.
- Nessuna domanda sull'esito delle Rep: niente «senza errori» negli slot di controllo (il conteggio «reggono» della scheda del brano è tolto).
- **Test senza voto**: se il foglio di Rep 1 si chiude con il voto vuoto, il test non conta. Prima un test senza voto «consumava» il test del giorno, e i ripassi successivi non chiedevano più il voto: è la causa più probabile del problema segnalato («quando ho ripassato non ha aggiornato i voti»).

### 14.3 Metronomo e bpm

- Nuova sigla **MET** (Metronomo), in `sigle_aggiunte` di `metodo_v3.json`, unita in fondo all'indice da `unisci_catalogo.py`. È anche il primo suggerimento per «la pulsazione cede o corre».
- Dopo una Rep con MET o CLIC l'app chiede i bpm, sempre facoltativi («Avanti senza bpm»). Registro: `bpm_rep2` / `bpm_rep3`.
- La pagina del frammento mostra la cronologia dei bpm di MET e CLIC. Nessuna regola su quando alzare il metronomo.

### 14.4 Circuito

- **Drop-out** manuale e immediato, da un pulsante in ogni Rep: lo slot si chiude con le Rep fatte e il frammento esce dal circuito già nell'andata in corso (`S.dropout[c|slot] = andata`, `isDropped` vale da quell'andata in poi).
- **Circuito modificabile** dal menu della sessione: si aggiungono frammenti non previsti (in fondo al circuito in corso, con la prima etichetta libera, già nell'andata in corso) e se ne tolgono altri, tranne lo slot in cui sei. Vale per il circuito in corso.
- La sessione **Cucitura** non c'è più (le sessioni già salvate restano). Prova resta.
- Nella **scelta dei passaggi** i frammenti sono in ordine di battuta, dall'inizio alla fine del brano (per estratto, se ce n'è più d'uno).

### 14.5 Verifica a due settimane e testi superati

- Per tutti i brani: avviso nella pagina del frammento se in due settimane il voto del test a freddo non sale e resta sotto 8,5 (`voto.verifica_sotto`).
- I testi fissi del catalogo superati (`regole_slot` rep1, rep4, andate, drop_out, da_annotare, verifica_2_settimane) non si riscrivono: in Sigle e regole compare la regola valida, con il testo del catalogo sotto «superato dalla 3.5» (mappa `superate` di `metodo_v3.json`). La regola di arresto resta com'è.
- Escluse da Alessandro: diagnosi per categorie, regole sulla memoria.

## 15. Slot e andate a scelta, ripasso sotto 6, lezione pratica, meno testo (app 3.6.0)

Chiesto da Alessandro il 18/11/2026.

- **Slot e andate**: nella nuova sessione i pulsanti sono 2-5 per gli slot e 2-5 per le andate (prima 3-5), più «Altro…», che apre un campo numerico (slot da 2 a 20, andate da 2 a 12, costante `LIM` in `10-base.js`). Il numero scritto compare accanto ai pulsanti. Lo stesso vale per le andate di ogni circuito nella composizione e nel circuito libero.
- **Andata in più** durante il circuito: «Aggiungi un'andata» nel menu della sessione aumenta `andate_previste` del circuito in corso. Le andate non si tolgono: per un frammento c'è il drop-out.
- **Nuovo circuito da zero**: all'avvio di un circuito `bozza.selezionati`, `bozza.circuiti` e `bozza.circuiti_lib` si svuotano (`azzeraBozza`). Restano le preferenze (`bozza.cfg`). Per rifare un circuito uguale c'è «Ripeti la sessione».
- **Da ripassare**: solo i frammenti col voto attuale sotto 6 (`voto.ripasso` in `metodo_v3.json`; un 10 ci arriva dopo 17 giorni). Un solo elenco in ordine di voto crescente, con il brano su ogni riga; i frammenti di una famiglia studiata negli ultimi 2 giorni restano in fondo. Accanto ai voti sopra 6 non compare più «da ripassare tra…». La soglia 7 resta per la Rep 3 con dinamica e pedale reali.
- **Lezione pratica**: dalla home, dallo storico o dalla pagina di un giorno (anche passato). Si registrano solo giorno, minuti e note facoltative: sessione `tipo: "lezione"` con una voce `{ brano: "lezione-pratica", lezione: true, secondi }`. Conta nei totali come «Lezione pratica».
- **Meno testo a vista** (nessun testo tolto): le istruzioni di ogni Rep e degli slot di controllo sono chiuse sotto «Istruzioni di Rep N» o «Come si fa: SIGLA». Si aprono con un tocco e restano aperte nelle Rep successive finché non le richiudi (`impostazioni.istruzioni_aperte`). Gli avvisi (Rep 3 reale, resistenza) mostrano una riga e il testo intero con un tocco. Le battute della Rep di contesto stanno accanto al titolo. Alcune frasi di aiuto sono state accorciate.

## 16. Frammenti nuovi e consolidati, nuovi da testare (app 3.7.0)

Chiesto da Alessandro il 21/11/2026 (thread «Migliorare il metodo per i pezzi nuovi»; istruzioni in `DA_FARE_pezzi_nuovi_app.md`).

- **Stato per frammento**: `stato_frammenti[id] = "nuovo" | "consolidato"`. Se manca vale lo stato di partenza del brano (`stato[brano]`, poi `stato` del catalogo, poi «nuovo» per i brani aggiunti a mano, altrimenti «consolidato»): è la migrazione, senza scrivere nulla nei dati. Oggi il Nabucco (84) è nuovo, gli altri quattro brani consolidati. Funzioni `statoFr`, `eNuovo`, `setStatoFr` in `47-editor.js`. Un frammento aggiunto a mano nasce nuovo; dividendo un frammento la seconda parte prende lo stato dell'originale.
- **Circuiti solo con i consolidati**: i nuovi non compaiono nella scelta dei passaggi (riga «N frammenti nuovi: si studiano in sessione libera»), nella composizione, in «Aggiungi frammento» durante il circuito e in «Ripeti la sessione»; `startSession` li scarta. Le regole di composizione dei circuiti non cambiano.
- **Slot di controllo**: non si crea più. Resta il codice per le sessioni aperte con la 3.6 e i log con `controllo` restano leggibili nello storico (voce `nuovi` di `metodo_v3.json`).
- **Sessione libera**: se un brano della sessione ha frammenti nuovi compare «Passaggi nuovi studiati» (facoltativo): un elenco da spuntare. Gli spuntati vanno in `sessione.studiati` e in `da_testare` (`{ frammento, data }`, data della sessione). Nel riepilogo della sessione la scelta si modifica e la coda si allinea (`segnaStudiati`).
- **Nuovi da testare**: dal giorno dopo la data in coda (`nuoviDaTestare`), scheda in home e schermata `#nuovi` con «Regge» (passa ai consolidati, esce dalla coda) e «Non regge» (resta nuovo, esce dalla coda). Esiti in `esiti_nuovi` (`{ frammento, data, esito: "regge" | "non_regge" }`). Nessun voto: il primo arriva al primo test del giorno in un circuito.
- **Da ripassare**: solo frammenti consolidati con voto (un consolidato senza voto non entra).
- **Prova**: si segnano i punti sporchi solo sui consolidati; i nuovi non ricevono il 5.
- **Interfaccia**: scheda del brano con conteggio nuovi/consolidati e «Consolida» su ogni riga nuova (il selettore per brano non c'è più); pagina del frammento e modifica con «Passa ai consolidati»; per i consolidati passati a mano o con «Regge», link «Riporta tra i nuovi» (aggiunta di sicurezza non chiesta). Sigle e regole: voce «Frammenti nuovi e consolidati» riscritta e voce nuova «Studiare un passaggio nuovo (sessione libera)».
- **Test**: `tests/v37.js`.

## 17. Cinque stati, pause in giorni, voto alla cieca, backup con la divisione (app 4.2.0)

Chiesto da Alessandro il 1/12/2026 (thread «Ripensare il calo del voto e i ritest»). Supera il § 11 (voto in decimi e calo) e la parte «Da ripassare» del § 15.

**Perché.** Sul backup del 1/12 (215 voti, 115 coppie consecutive) tra 1 e 13 giorni il voto non cala in modo misurabile e si assesta intorno a 8,4. Il calo di 0,25 al giorno non misurava un oblio: era un tasso di cambio tra voto e giorni che serviva solo a ordinare la lista. Alessandro non usa i voti sotto 3,5-4 e nessun consolidato è mai sceso sotto 5, quindi la scala 0-10 usava cinque gradini su venti. Dei 17 voti più bassi del precedente nessuno dipende dall'intervallo: vengono quasi tutti da 8,5 e 9 (ritorno verso la media) e si concentrano in due giorni lunghi (28/11 e 1/12).

### 17.1 Stati e pause

*Dalla 5.0 queste sono solo le pause di partenza: poi ogni passaggio segue la sua (§ 25.1).*

| Stato | Breve | Significato | Valore nel registro | Voti in decimi di prima | Pausa |
|---|---|---|---|---|---|
| Pronto | Pronto | al tempo, pulito, suono giusto e con brio: da suonare in pubblico | 10 | da 9,5 | 21 giorni |
| Quasi | Quasi | da buono a molto buono: un piccolo difetto o manca un po' di brio | 8,5 | 8 - 9 | 14 giorni |
| Pulito lento | Lento | pulito ma sotto tempo, o suono non ancora giusto | 7 | 7 - 7,5 | 6 giorni |
| Inciampa | Inciampa | un errore o un'esitazione in un punto | 5,5 | 4,5 - 6,5 | 3 giorni |
| Non regge | Non regge | errori in più punti o fermate | 3 | sotto 4,5 | 1 giorno |

- Definiti in `voto.stati` di `metodo_v3.json` (`id`, `nome`, `breve`, `desc`, `valore`, `da`, `pausa`). In `45-metodo.js`: `STATI` (ordinati dal più indietro, con `liv` 0-4), `STATO`, `LIV`, `statoDaVoto`, `statoVoto`, `nomeVoto`.
- **Niente calo**: il voto resta quello dato. Ogni stato fissa una pausa. `ritardo = giorni dal voto − pausa`; «Da ripassare» elenca i consolidati con pausa finita (`ritardo ≥ 0`), in ordine di ritardo decrescente, poi stato più indietro, brano e battuta. I frammenti di una famiglia studiata negli ultimi 2 giorni restano in fondo, come prima.
- I **voti in decimi già salvati** non si riscrivono: valgono per la fascia della tabella e si mostrano col numero tra parentesi («Quasi (8,5)»).
- **Prova**: un punto sporco su un consolidato lo porta a Inciampa (`prova_sporco_stato`) solo se è più avanti, ed è da ripassare subito (pausa 0 per la fonte `prova`).
- **Rep 3 in condizioni reali** da Pulito lento in su (`rep3_reale_da`). **Verifica a due settimane**: avviso se in due settimane il test resta sotto Quasi (`verifica_sotto_stato`).
- Pagina del frammento: stato, pausa («tocca fra N giorni» o «da ripassare, N giorni di ritardo»), grafico per stati, voti di prima col numero. Correzione di un voto nello storico con l'elenco degli stati: se lo stato non cambia, il valore di prima resta.

### 17.2 Voto alla cieca

- Durante Rep 1 non compare il voto precedente. Il foglio del voto mostra i cinque stati, dal migliore, con la descrizione (`statiKeys`); un secondo tocco toglie la scelta. Senza stato il test non conta.
- Dopo il voto un avviso di 4 secondi mostra il voto di prima: «Pronto · prima: Quasi (8,5), 5 giorni fa» (`votoPrima`).
- Il voto a mano dalla pagina del frammento usa gli stessi cinque stati e non è alla cieca.

### 17.3 Dati nuovi

- **Su ogni voto** (registro della sessione e `riascolti`): `stato` (id), `cieco` (true per il test di Rep 1, false a mano), `app` (versione). `voto` resta, col valore dello stato, per i grafici e le medie.
- **`storia_frammenti`**: dalla 4.2 ogni cambio alla divisione dei frammenti aggiunge `{ data, ora, tipo, app, brano, ... }` con `tipo` = `divisione` (`da`, `in: [due parti]`), `unione` (`da: [due]`, `in`), `aggiunta` (`in: [...]`), `modifica` (`frammento`, `battute_prima`), `nascosto`, `eliminato`, `ripristino` (`frammento`). Ogni frammento è `{ id, battute }`. Non è retroattiva.
- **Backup** (`datiBackup`): oltre ai dati, un blocco `esportato` con `app`, `il`, `frammenti` (la divisione com'è oggi: `id`, `brano`, `battute`, `titolo`, `famiglia`, `stato` nuovo/consolidato, `origine` catalogo/modificato/aggiunto, `nascosto`, `brano_nascosto`), `brani` (`id`, `nome`, `stato`), `rinomine_catalogo`, `stati_voto`. Serve solo all'analisi: importando un backup `normalize` lo toglie.

### 17.4 Non fatto

- Spunta facoltativa dei brani suonati a lezione e campione casuale di frammenti fermi da 15-30 giorni: proposti, non approvati.
- Calo per frammento e FSRS: sconsigliati finché i dati non coprono intervalli oltre i 14 giorni. Le pause vanno ricontrollate sui dati a metà gennaio 2027.
- **Test**: `tests/v42.js`.

### 17.5 Sufficiente, rinvii, freccetta della partitura (app 4.2.1)

Chiesto da Alessandro il 2/12/2026.

- **Inciampa si chiama Sufficiente** e ha una pausa di **2 giorni** (prima 3). Valore nel registro 6 (prima 5,5). L'id resta `inciampa`, così i voti già salvati non cambiano; la fascia dei voti in decimi resta 4,5-6,5.
- **Prova senza eccezione**: un punto sporco porta il frammento a Sufficiente (se era più avanti) e torna dopo 2 giorni come ogni Sufficiente. Fino alla 4.2.0 tornava subito (pausa 0 per la fonte `prova`).
- **Rinvio** di uno o più passaggi di un numero di giorni a scelta (1-120), anche se sono in ritardo: «Rinvia…» nella scheda «Da ripassare oggi» della scelta dei passaggi (si spuntano i passaggi), «Rinvia» nella pagina del frammento (lì anche «Togli il rinvio»). Dati in `rinvii`: `{ frammento, il, ora, giorni, fino, app, tolto?, tolto_il? }`, con `tolto` = `mano` o `voto`. Vale l'ultimo rinvio del frammento non tolto e non più vecchio dell'ultimo voto; un voto nuovo (test, a mano, prova) lo chiude. Il ritardo è il minore tra quello della pausa e quello dal giorno `fino`: un rinvio sposta solo più in là, mai prima. Testo: «rinviato, torna fra N giorni». Funzioni `rinvioDi`, `rinvia`, `chiudiRinvio`, `rinviaSheet` in `45-metodo.js`.
- **Freccetta della partitura**: nella scelta dei passaggi lo stesso frammento compare in «Da ripassare oggi», in «Per voto» e nell'elenco del brano, tutti con la chiave `sel:`. La freccetta apriva il ritaglio della prima copia della pagina, spesso dentro «Per voto» chiuso, quindi sembrava non aprirsi (succedeva per i frammenti votati, non per i nuovi). Ora ogni sezione ha la sua chiave (`rip:`, `pv:`, `sel:`) e `bindScores` apre il primo ritaglio con quella chiave che segue la freccetta.
- **Test**: `tests/v421.js`.

## 18. Per scadenza e ciclo intensivo (app 4.3.0)

Chiesto da Alessandro il 3/12/2026.

- **Per scadenza** al posto di «Per voto» (scelta dei passaggi, sezione richiudibile): tutti i frammenti consolidati con voto o ciclo, dal ritardo più grande al più piccolo (a parità, lo stato più indietro, poi brano e battuta). Prima i scaduti, poi «In pausa · N» dal più vicino al più lontano, in fondo «Mai votati». La scadenza è la stessa di «Da ripassare»: pausa dello stato o ciclo, rinvii compresi. Funzione `perScadenzaHtml` in `30-selezione.js` (chiave della partitura sempre `pv:`).
- **Ciclo intensivo** (nome scelto da Alessandro; nel codice «ciclo») per frammento consolidato: «Ciclo intensivo» nella pagina del frammento e nella sua scheda (scelta dei passaggi), dove c'è anche «Togli dal ciclo intensivo». Due numeri, giorni di studio `n` (1-14, di partenza 3) e giorni di pausa `m` (1-60, di partenza 6); gli ultimi numeri salvati diventano quelli di partenza (`impostazioni.ciclo_default`). Dati in `cicli`: `{ fid: { n, m, dal, ora, app } }`; attivazione, modifica e tolta finiscono in `storia_frammenti` (`ciclo_attivato`, `ciclo_cambiato`, `ciclo_tolto`) per poter confrontare poi i voti dentro e fuori dal ciclo.
- **Regola.** Contano i giorni in cui il frammento compare in una sessione (registro o passaggi segnati) dal giorno di attivazione. Un blocco finisce al giorno di studio numero `n`; poi `m` giorni interi di pausa e il frammento torna il giorno dopo (fine + m + 1). I giorni di studio durante la pausa non la cambiano. Un giorno saltato trasla tutto: il blocco riprende il giorno in cui torni a studiarlo, senza azzerare il conto, e la pausa parte dall'ultimo giorno del blocco. Durante il blocco il frammento è in «Da ripassare» ogni giorno in cui non l'hai ancora studiato; il ritardo conta i giorni saltati.
- **Con i cinque stati.** Finché il ciclo è attivo decide lui: la pausa dello stato non conta, il voto si dà come sempre e resta visibile. Tolto il ciclo, torna la pausa dello stato dall'ultimo voto. Un rinvio sposta anche il ciclo (solo più in là). La regola della famiglia studiata di recente non vale per i frammenti in ciclo. Testo: «ciclo intensivo 3+6 · giorno 2 di 3», «… fatto», «pausa, torna fra N giorni», «pausa finita». Funzioni `giorniStudio`, `statoCiclo`, `scadenza`, `cicloTesto`, `setCiclo`, `cicloSheet` in `45-metodo.js`.
- **Test**: `tests/v43.js`.
- **Tasto delle novità** in Impostazioni: «Novità della versione 4» (diceva ancora «versione 3»).

## 19. Intensivo ovunque, elenco dei brani, niente famiglie (app 4.4.0)

Chiesto da Alessandro il 3/12/2026.

- **Ciclo intensivo dal circuito in corso**: tasto «Intensivo» (o «Intensivo 3+6» se attivo) nella riga del frammento in testa alla schermata della Rep; apre lo stesso foglio. Dopo il salvataggio si resta nel circuito (`renderFermo` ridisegna senza tornare in cima).
- **Storico › Brani** (`#tutti`, terzo segmento dello Storico): tutti i brani visibili con tutti i frammenti in ordine di battuta (`tuttiDi`), con minuti totali e stato/scadenza; tocco sul titolo → pagina del frammento; tasto «Intensivo» sui consolidati, etichetta «nuovo» sui nuovi. I brani aperti restano aperti.
- **Per scadenza**: un solo elenco ordinato per quando tocca (scaduti dal ritardo più grande, poi i più vicini), con i giorni su ogni riga («+2 g», «oggi», «fra 5 g»); numero accanto al titolo = frammenti con scadenza. In fondo «Mai votati».
- **Tolti dall'interfaccia**: famiglie (scheda, modulo, Sigle e regole, regola «famiglia studiata di recente» in «Da ripassare») e trillo 3-5 (etichetta, scheda, modulo). I campi `famiglia`, `trillo_3_5`, `famiglie_utente` restano nei dati e nel backup; salvando un frammento si conservano.
- **Test**: `tests/v43.js` (parte 4.4), `tests/metodo.js` e `tests/catalogo.js` adeguati.

## 20. Mescola (app 4.5.0)

Chiesto da Alessandro il 10/12/2026.

- Tasto «Mescola» nella schermata «Componi i circuiti» (sopra i circuiti, se ci sono almeno 2 slot). Ridistribuisce i frammenti già collocati; restano uguali il numero di circuiti, gli slot di ciascuno e le andate; «Da collocare» non si tocca. Le regole di composizione dei circuiti non cambiano: è solo un riordino che Alessandro chiede a mano e può correggere con le frecce.
- Obiettivi, in ordine (`costoMescola`, `mescolaCircuiti` in `30-selezione.js`): 1) due frammenti dello stesso brano mai uno dopo l'altro nello stesso circuito, contando anche il passaggio dall'ultimo slot al primo dell'andata seguente (peso 1000); 2) frammenti vicini nella partitura (consecutivi in `tuttiDi`) in circuiti diversi; se stanno nello stesso circuito, distanza circolare il più grande possibile, con preferenza per uno al primo slot e l'altro a metà (peso 30 + 5 per ogni posto sotto la metà, +1 se nessuno dei due è primo).
- Ricerca: 40 partenze casuali, ciascuna migliorata con scambi a coppie finché nessuno scambio riduce il costo; si tiene la migliore. Ogni tocco può dare un ordine diverso a parità di qualità.
- **Test**: `tests/v45.js`.

## 21. Brani suonati a lezione (app 4.6.0)

Chiesto da Alessandro l'11/12/2026: i brani suonati a lezione devono spostare i loro passaggi, ma non come uno studio vero e proprio («rinvio in base al passaggio»).

- Nella scheda «Lezione pratica» c'è l'elenco facoltativo «Brani suonati» (brani visibili con almeno un frammento consolidato). Per ogni brano spuntato si vede quanti passaggi si spostano. La freccetta «Passaggi spostati» mostra ogni passaggio con il suo stato e il giorno in cui torna, e permette di togliere quelli non suonati.
- Spostamento (`spostaLezione` in `45-metodo.js`, numeri in `metodo_v3.json` voce `lezione`): un passaggio consolidato già votato e senza ciclo intensivo attivo torna `ceil(pausa × 0,5)` giorni dopo la lezione (almeno 1): Pronto 11, Quasi 7, Pulito lento 3, Sufficiente e Non regge 1. Non torna mai prima della scadenza che aveva. Non va oltre `2 × pausa` dal suo ultimo voto, ma arriva almeno al giorno dopo la lezione. Una lezione con una data anteriore all'ultimo voto non sposta niente.
- È un rinvio in `D.rinvii` con `lezione` = id della sessione: un voto nuovo lo chiude, «Togli il rinvio» lo toglie, eliminare la lezione cancella i suoi rinvii. La pagina del frammento scrive «suonato a lezione, torna fra N giorni». La sessione salva `brani`, e il riepilogo mostra i brani e quanti passaggi ha spostato. Composizione dei circuiti invariata.
- **Test**: `tests/v46.js`.

## 22. Un passaggio senza voto, a caso (app 4.7.0)

Chiesto da Alessandro il 15/12/2026: nella scelta dei passaggi dei circuiti, un tasto per brano che aggiunge un passaggio consolidato ancora senza voto di quel brano, scelto a caso.

- Il tasto «+ Un passaggio senza voto, a caso (N)» sta in cima a ogni brano aperto nella schermata «Scegli i passaggi» (solo nei brani con passaggi consolidati).
- Candidati: i frammenti consolidati del brano (non nascosti) che non hanno nessun voto (né test di circuito, né voto a mano, né riascolto) e che non sono già selezionati. N è il loro numero.
- Il tasto spunta uno dei candidati con probabilità uguale e dice quale con un avviso («Aggiunto bb. …»). Il numero si aggiorna subito.
- Senza candidati il tasto è spento e dice «Nessun passaggio consolidato senza voto da aggiungere».
- Le regole di composizione dei circuiti non cambiano: il passaggio aggiunto è una selezione come le altre.

## 23. Carico, previsione, retention desiderata (app 4.8.0)

*Dalla 5.0 la scheda è in Analisi › Carico; pause, massimo automatico e ordine degli spostamenti sono cambiati (§ 25.1-25.2).*

Chiesto da Alessandro il 19/12/2026. Codice in `src/js/48-carico.js`, test `tests/v48.js`.

- **Bilanciamento.** `scadenzaGrezza()` (§ 17-18) dà la scadenza naturale; `scadenza()` la corregge con il piano del carico. Per ogni giorno, se i passaggi in scadenza superano il massimo, si spostano i più consolidati (stato più alto, poi pausa più lunga) sul giorno successivo meno carico, solo se il giorno di arrivo resta più scarico di quello di partenza. Mai prima della scadenza naturale; limite = scadenza + un quarto della pausa dello stato, arrotondato per difetto (Pronto 5, Quasi 3, Pulito lento 1, Sufficiente e Non regge 0). Ciclo intensivo e rinvio attivo sono fissi ma contano nel carico. Massimo: scelto in «Carico» o automatico = max(6, ⌈1,25 × passaggi al giorno a regime⌉), con a regime = somma di 1/pausa degli stati correnti (ciclo: n/(n+m)). I passaggi in ritardo contano sul giorno 0.
- **Stabilità.** All'apertura di ogni giorno gli spostati da oggi in poi si fissano in `D.bilancio = {giorno, voci:{fid:{d (data dell'ultimo voto), fino}}}`: studiando durante la giornata l'elenco non cambia; un voto nuovo annulla lo spostamento. I giorni futuri si ricalcolano a ogni apertura. Cambiare massimo, interruttore o retention azzera la fissazione.
- **Previsione.** Storico › Carico: barre per 7/14/30/60 giorni (oggi include i ritardi), colori per stato, riga tratteggiata del massimo, elenco dei passaggi toccando una barra. Conta solo la prossima scadenza di ogni passaggio votato.
- **Retention.** `D.impostazioni.retention` (0,70-0,97; assente = 0,90). Pausa = round(pausa di partenza × ln R / ln 0,90), minimo 1; Non regge resta 1. Vale anche per i voti già dati (le scadenze si ricalcolano). Il modello esponenziale è una scelta di lavoro: la retention non è misurata, la scheda mostra solo quanti ritest non sono peggiorati. `D.impostazioni.bilancia = false` spegne il bilanciamento.

### 23.1 Retention per brano (app 4.9.0)

Chiesto da Alessandro il 19/12/2026. `D.impostazioni.retention_brani = { brano: 0,70-0,97 }`: se presente per il brano di un frammento sostituisce la retention globale nel calcolo delle sue pause (`retDi(fid)` → `pausaStato(stato, r)`, `pausaDi(u, fid)`, `ritardo(u, fid)`); altrimenti vale la globale. Si imposta da Storico › Carico › «Retention per brano». Stessa formula del § 23.

### 23.2 Carico del giorno ridimensionabile (app 4.9.1-4.9.3)

Chiesto da Alessandro il 21/12/2026: poter fare solo una parte del carico previsto in un giorno (es. 50%) o niente (0%, pausa non prevista), con ridistribuzione dei passaggi.

- Storico › Carico: toccando una barra, nel dettaglio del giorno c'è «Ridimensiona» (preset 0, 25, 50, 75, 100% o numero). Salvato in `D.impostazioni.capacita = { 'AAAA-MM-GG': 0-1 }` (assente o 100% = normale; le date passate si ripuliscono a ogni salvataggio). Nel grafico a 7 e 14 giorni la barra mostra la percentuale.
- Capacità del giorno = ⌊passaggi previsti quel giorno × percentuale⌋ (4.9.2: prima si usava il massimo al giorno, e con carichi sotto il massimo non si spostava nulla). I più consolidati in eccesso (poi pausa più lunga) passano al giorno meno carico entro i 7 giorni dopo (oltre solo se non c'è posto). A differenza del bilanciamento, nessuna tolleranza di un quarto della pausa e vale anche con il bilanciamento spento; i passaggi con ciclo intensivo non si toccano. I giorni ridotti non ricevono passaggi spostati oltre la loro capacità.
- Stessi meccanismi del § 23: fissazione all'apertura del giorno (`D.bilancio`), azzerata a ogni modifica. Un passaggio spostato risulta in ritardo rispetto alla scadenza naturale (nessun effetto sul voto o sulle pause).
- **Test**: `tests/v491.js`. VersionName 4.9.3 (non 4.10.0) perché il manifest base accetta solo 5 caratteri.
- **4.9.3: anche all'indietro.** Per ogni passaggio in eccesso si sceglie il giorno meno carico tra quelli prima (fino a `anti` giorni, mai prima di oggi) e i 7 giorni dopo (a parità il più vicino; oltre i 7 solo se non c'è posto). **Limite dell'anticipo** = un quarto della pausa dello stato, arrotondato per difetto (Pronto 5 giorni, Quasi 3, Pulito lento 1, Sufficiente e Non regge 0, cioè mai), come la tolleranza in avanti del § 23; ciclo intensivo e rinvio non si anticipano. Un passaggio anticipato a oggi si fissa in `D.bilancio` come gli altri. La capacità del giorno ridotto si calcola sui passaggi che quel giorno ha per scadenza naturale. Test: `tests/v491.js`.

## 24. Spostamenti che durano, dati protetti, correzioni (app 4.9.4)

Approvato da Alessandro il 22/12/2026 dopo l'analisi della 4.9.3 sul suo backup. Regole di composizione e pause non cambiano. Il «giro di controllo» (solo Rep 1 per chi è Quasi o Pronto) è stato proposto e **scartato da lui**: i passaggi si mantengono perché la volta prima sono stati lavorati. Test: `tests/v494.js`.

- **Date promesse** (sostituisce «Stabilità» del § 23). `D.bilancio = {giorno, voci: {fid: {d, dn, fino}}, limiti: {data: n}}`. Ogni spostamento, anche verso giorni futuri, resta valido finché non arriva un voto (`d` cambia), un rinvio (`dn` cambia) o la data `fino`. Prima si fissavano solo gli spostati di oggi e il giorno dopo si ripartiva dalle scadenze naturali. Il piano si salva a ogni ricalcolo. Cambiare massimo, interruttore, retention o capacità di un giorno azzera tutto e ricalcola.
- **Limite di un giorno ridotto**: la percentuale si applica una volta, quando si riduce il giorno, e diventa un numero di passaggi (`limiti`).
- **Arretrati**: se oggi supera il massimo, i passaggi in ritardo con tolleranza di almeno un giorno vanno al giorno meno carico dei 7 successivi (poi fino a 14), prima i più consolidati, anche oltre un quarto della pausa. All'apertura del giorno, se non basta, si spostano anche quelli promessi per oggi. Sufficiente e Non regge restano a oggi. A giornata aperta l'elenco di oggi non riceve passaggi anticipati.
- **Salvataggio illeggibile**: se `load()` fallisce con dati presenti, il testo resta in `circuiti_studio_v2` e in `circuiti_studio_v2_illeggibile`, `datiKO` blocca `save()` e un avviso propone di salvare l'originale in un file e ripristinare un backup. Le voci vuote negli elenchi dell'utente vengono scartate.
- **Stato dato dopo**: se la Rep 1 si chiude senza stato, nello slot c'è «Dai lo stato» (registro: `tardi: true`). Uno slot saltato alla Rep 1 non fa più perdere il test all'andata dopo.
- **Rinvio**: se si toglie il voto che l'aveva chiuso, vale di nuovo. **Ciclo intensivo** mai iniziato: in ritardo dal giorno di attivazione.

## 25. Una pausa per ogni passaggio, sezione Analisi, un tocco per slot (app 5.0.0)

Approvato da Alessandro il 22/12/2026 dopo la seconda analisi della 4.9.4 (dodici proposte, decise una per una), con la nuova disposizione delle sezioni chiesta lo stesso giorno. Le regole di composizione dei circuiti non cambiano. Test: `tests/v500.js`.

### 25.1 Linea di ogni passaggio (sostituisce le pause uguali per stato dei § 17.1 e 23)

**Superato dal § 26 (5.1.0):** il passo F lascia il posto a una memoria per passaggio. Restano validi i punti su voti a memoria, pausa massima, pagina del passaggio e lezione pratica. Il codice della 5.0 era in `src/js/46-linea.js` (commit 9e1f40e), i parametri in `voto.linea`.

Ogni passaggio matura e si dimentica a modo suo, quindi due Quasi possono tornare in giorni diversi.

- **Pausa** = round(pausa dello stato × ρ × F). ρ = ln R / ln 0,90 viene dalla retention (§ 23). F è il passo del passaggio: parte da 1 e si ricalcola ogni volta da tutti i voti, uno per giorno, in ordine di data. Sotto Quasi F può solo accorciare; Non regge resta 1 giorno.
- **Come cambia F** (g = giorni dal voto prima, P = pausa di partenza dello stato di prima, senza ρ):

| Esito | Quando | F diventa |
|---|---|---|
| tiene | era almeno Quasi e lo è ancora | F × (1 + 0,12 × min(2,5; (1 − 0,90^(g/(P·F))) / 0,10)) |
| cala | era almeno Quasi e scende sotto, di almeno un punto | F × 0,7^min(1; 2g/P) |
| fermo | era sotto Quasi e non sale | F × 0,9^min(1; g/P) |
| sale | era sotto Quasi e migliora | F (la pausa cresce già con lo stato) |

- **Limiti**: F tra 0,35 e 2,5, e mai tale che la pausa di Quasi superi la pausa massima. Pausa massima 30 giorni (`D.impostazioni.pausa_max`, da 7 a 120, in Analisi › Carico). Finché il passaggio non ha tenuto almeno una volta dopo 7 giorni o più, la pausa non supera 21 giorni.
- **Voti a memoria**: una sessione con almeno 10 voti e meno di 20 secondi per slot in media è segnata `memoria: 'auto'`. I suoi voti danno lo stato, ma non muovono F né contano nella retention misurata. Si cambia dal riepilogo della sessione (`true` / `false`).
- **Niente si salva**: tutto si ricava dai voti, quindi cambiare un parametro ricalcola anche il passato. Il backup porta le linee com'erano in quel momento (`esportato.linea`).
- **Quanto è provato**: i parametri vengono da 272 ritest, circa 2 per passaggio. La linea li prevede quanto pause fisse accorciate del 40%, meglio delle pause fisse di prima. I dati non provano ancora che una linea per passaggio funzioni meglio: da rivedere a metà gennaio 2027 con «Retention misurata».
- **Pagina del passaggio**: ogni voto con i giorni passati, l'esito e la pausa che ne è uscita, ricalcolata con questa regola.
- **Lezione pratica** (§ 21): metà della pausa del passaggio, non dello stato.

### 25.2 Carico

- **Massimo automatico** = max(6, ⌈1,25 × passaggi al giorno a regime / quota⌉), con quota = giorni con un circuito nelle ultime quattro settimane / 28, almeno 3/7. Le pause di 4 giorni o più senza circuiti non contano (la finestra va più indietro): altrimenti dopo una settimana ferma il massimo salirebbe proprio quando gli arretrati sono di più. Con meno di 14 giorni di storia la quota è 1.
- **Giorni in cui studi**: i passaggi spostati vanno solo nei giorni della settimana in cui c'è stato almeno un circuito nelle ultime quattro settimane (se sono almeno tre diversi).
- **Chi si sposta** (sostituisce «prima i più consolidati» del § 24): prima chi è meno in ritardo rispetto alla propria pausa (ritardo / pausa). Chi scade oggi si sposta al massimo di un quarto della pausa; chi è già in ritardo va al giorno meno carico dei 7 successivi, poi fino a 14, e chi è più indietro prende il giorno più vicino. Restano dove sono i passaggi con una pausa sotto i 4 giorni, i cicli intensivi e i rinvii. Le date promesse (§ 24) restano valide fino al voto.
- **Pause finite**: Oggi e Carico dicono quante pause sono finite davvero, anche se spostate, e da quanti giorni la più indietro.
- **Previsione a 30 e 60 giorni**: in chiaro i ritest successivi, se gli stati restano quelli di oggi.
- **Retention misurata**: per ogni stato, quanti ritest hanno tenuto, con l'intervallo di Wilson al 95%, accanto a quanti ne prevede la curva. Solo voti a stati e non a memoria.
- Al primo avvio della 5.0, e quando si importa un backup di prima, le date promesse si azzerano e si ricalcolano.

### 25.3 «Regge» fissa il primo circuito

Il passaggio promosso con «Regge» compare in «Da ripassare» 3 giorni dopo (`nuovi.primo_circuito`), finché non riceve il primo voto. Vale per i «Regge» dati dalla 5.0 in poi. I consolidati mai votati restano fuori dal piano: li aggiunge lui.

### 25.4 Sessione

- **Un tocco per slot**: dopo il voto «Fatto, 4 su 4» chiude lo slot. In «Altro» ci sono Rep fatte, varianti, regola di arresto, note, istruzioni e «Guidami Rep per Rep» (la guida della 3.5, `D.impostazioni.rep_per_rep`, anche in Impostazioni › Sessione). Dopo il voto un messaggio dice quando il passaggio torna. Con MET o CLIC si chiedono ancora i bpm, facoltativi.
- **Drop-out**: «Slot precedente» diventa «Annulla drop-out» e riporta dentro quel passaggio, senza registrarlo due volte. Aggiungere un passaggio in drop-out riusa il suo slot. Un passaggio già previsto in un circuito successivo si può spostare o ripetere.
- **Circuiti rimasti**: «Termina e salva» conserva i passaggi preparati e non suonati (`D.rimasti`). Oggi li ripropone con «Riprendi»; escono quando li metti in una sessione o ricevono un voto.
- **Durata**: Componi stima la durata dai secondi per slot delle ultime quattro settimane, secondo lo stato del passaggio.

### 25.5 Cestino

Le sessioni scartate o eliminate restano 30 giorni in `D.cestino`, con i voti e gli spostamenti che dipendevano da loro (`src/js/55-cestino.js`). «Annulla» subito dopo le rimette dov'erano; dal cestino, in fondo a Storico, tornano nello storico. La conferma dice che cosa si perde (slot, voti, minuti). «Scarta» sta in fondo al menu della sessione, staccato dagli altri tasti.

### 25.6 Disposizione

- **Barra in basso**: Oggi, Storico, Analisi, Impostazioni. «Analisi» prende il posto di «Sigle e regole» e ha tre schede: Carico, Brani, Passaggi. Storico tiene solo le sessioni e il cestino.
- **Impostazioni**: il backup in cima, sempre aperto; poi, da aprire, Aspetto, Sessione, Brani e passaggi; Sigle e regole (`#rules`) e le novità sono pagine a sé; in fondo la zona pericolosa.
- **Ritorno**: tornando indietro si ritrova il punto dell'elenco da cui si era partiti.

### 25.7 Analisi › Brani e Passaggi

- **Mappa** (`src/js/52-analisi.js`): una casella per ogni passaggio consolidato, in ordine di partitura, con prima battuta, stato e giorni dall'ultimo voto; sopra, la quota di almeno Quasi nelle ultime quattro settimane. **Zona ferma**: tre o più passaggi attaccati della stessa sezione, tutti sotto Quasi. Le battute che non stanno in nessun passaggio non si segnalano: possono essere nascoste apposta.
- **Fermi**: tre voti di fila sotto Quasi, dal più costoso in minuti.
- **Da unire**: due passaggi attaccati, tutti e due almeno Quasi negli ultimi due voti (a memoria esclusi), senza ciclo intensivo, che insieme non superano 16 battute o il passaggio più lungo del brano. «No» non li ripropone (`D.unioni_no`).
- **Unione**: il passaggio unito torna quando toccava al primo dei due e comincia una linea nuova. `storia_frammenti` tiene le due parti com'erano (`parti`), quindi si può sempre dividere di nuovo: tornano i due passaggi con id, voti e linee; i voti dati da uniti valgono come stato per tutti e due senza muovere le loro linee. Se il passaggio unito scende sotto Quasi, l'app propone di dividerlo. Non si unisce un passaggio della sessione in corso.

### 25.8 Testi

Regole del metodo riscritte e accorciate; i testi del catalogo superati non si mostrano più (restano nei dati). La scheda dei bpm compare solo se ce ne sono.

### 25.9 Deciso di no, o più avanti

Consolidati mai votati nel piano: no. Voto precedente nascosto ovunque prima del test: no. Data del brano (concerto, esame) che accorcia le pause: più avanti.

## 26. Memoria di ogni passaggio, come in FSRS (app 5.1.0)

Chiesto da Alessandro il 22/12/2026: la pausa deve dipendere da tutto lo storico, «come fa per le carte Anki», con «un algoritmo tipo mini FSRS calibrato per quest'app e per il pianoforte». La 5.0 lo faceva solo in parte: un passaggio salito da Lento a Quasi aveva la stessa pausa di un Quasi mai sceso. Sostituisce la regola del § 25.1. Codice in `src/js/46-memoria.js`, parametri in `voto.memoria` di `metodo_v3.json`, test in `tests/v510.js` (con `tests/riferimento_memoria.py`, lo stesso modello riscritto a parte per il confronto).

### 26.1 Il modello

**Tiene** = era almeno Quasi e al ritest a freddo lo è ancora. È l'equivalente di «ricordata» in Anki. Ogni passaggio ha una memoria con due numeri, *a* (quanto è difficile da tenere) e *b* (il tempo che ha dimostrato di reggere):

| Che cosa | Formula |
|---|---|
| Tenuta dopo t giorni | R = (1 + t/b)^(−a) |
| Stabilità, i giorni dopo i quali R vale 90% | S = b · (0,9^(−1/a) − 1) |
| Pausa, con retention r | k · b · (r^(−1/a) − 1), k secondo lo stato |

È la curva di potenza di FSRS. Vista in altro modo: il rischio di caduta è diverso da passaggio a passaggio e i ritest lo correggono poco per volta, quindi pochi voti spostano poco.

**Primo voto:** b = b₀, il valore che dà la stabilità di un primo Quasi per quel brano; a = 0,5 + peso dello stato (Pronto −0,1; Quasi 0; Lento 0,15; Sufficiente 0,35; Non regge 0,5).

**A ogni ritest dopo t giorni** quello che si sapeva (a − 0,5 e b − b₀) pesa la metà ogni 45 giorni, poi:

| Esito | Che cosa cambia |
|---|---|
| tiene | b cresce di t × «tiene» (1 di partenza, poi tarato): poco dopo tre giorni, molto dopo tre settimane |
| cala sotto Quasi | a sale di «cala» (0,7 di partenza, poi tarato), di più se scende oltre Lento; del b guadagnato resta metà |
| resta sotto Quasi | a sale del peso dello stato, in proporzione ai giorni se sono meno di 5 |
| è almeno Quasi (tiene o risale) | si perdona fino al 30% della difficoltà in più, tutto se la tenuta prevista era già scesa sotto l'85% |

Un Pronto scende a Quasi e poi sotto: per lui il tempo vale 1/1,5. *a* resta tra 0,3 e 2,5. Voti a memoria, voti dati da uniti e mezzi punti tra due voti in decimi non muovono la memoria. Niente si salva per passaggio: tutto si ricalcola dai voti.

**Dalla memoria alla pausa:** k = 1,5 per Pronto, 1 per Quasi, 0,8 per Lento, 0,3 per Sufficiente. Lento sta tra 6 e 10 giorni, Sufficiente non supera 4, Non regge torna il giorno dopo. Massimo 30 giorni (si cambia), 21 finché il passaggio non ha tenuto una volta dopo almeno 7 giorni. Con una retention oltre il 90% il minimo di Lento si accorcia in proporzione.

Esempi con stabilità di partenza 9 giorni e retention 85% (tra parentesi la 5.0, con i suoi parametri):

| Storia, ritestando quando tocca | Pausa dopo l'ultimo voto |
|---|---|
| Quasi | 15 (21) |
| Lento, Quasi | 12 (21) |
| Non regge, Quasi | 7 (21) |
| Quasi, Quasi | 20 (25) |
| Quasi, Lento, Quasi | 7 (15) |
| Quasi, Lento, Quasi, Quasi | 10 (18) |

### 26.2 Taratura

`taraMemoria()` cerca i parametri che rendono più probabili i ritest dell'utente, tenuti vicino ai valori di partenza (massimo a posteriori, come l'ottimizzatore di FSRS): stabilità di un primo Quasi (σ 0,6 in logaritmo), peso di una caduta, di una conferma e di Pronto (σ 0,4), un fattore per brano (σ 0,4). I ritest pesano la metà ogni 90 giorni. Discesa per coordinate con sezione aurea: pochi centesimi di secondo.

Parte con 20 ritest da Quasi in su, si rifà da sola dopo 14 giorni e almeno 40 ritest nuovi, oppure con «Ricalibra» in Analisi › Carico. Quando cambia da sola lo dice, e le date spostate si ricalcolano. Si salva solo il risultato: `D.memoria = { v, d, n, s, cala, tiene, pronto, brani, prima }` (`prima` = tarature precedenti).

### 26.3 Da dove viene ogni parte

- **Da FSRS** ([algoritmo](https://expertium.github.io/Algorithm.html), [codice](https://github.com/open-spaced-repetition/fsrs-rs)): stabilità, difficoltà e tenuta; la curva di potenza; la stabilità che cresce di più quando la tenuta era già calata; il crollo dopo una caduta; la taratura con valori di partenza; la previsione del carico per simulazione. Non si usa FSRS-6 com'è: ha 21 parametri imparati da ripassi di flashcard, con poche decine di ripassi il suo ottimizzatore cambia al massimo le stabilità iniziali, e con i valori standard prevede peggio questi ritest (§ 26.4).
- **Dalla forma ridotta** proposta in [arXiv 2610.10548](https://arxiv.org/pdf/2610.10548): poche variabili, difficoltà nell'esponente della curva.
- **Dagli studi:** il ripasso adattato alla persona batte un intervallo uguale per tutti ([Lindsey 2014](https://home.cs.colorado.edu/~mozer/Research/Selected%20Publications/reprints/LindseyShroyerPashlerMozer2014Published.pdf), vocaboli). Le abilità motorie calano lentamente ([meta-analisi 2025](https://pubmed.ncbi.nlm.nih.gov/40455501/)), e nei pianisti la precisione tra una sessione e l'altra migliorava soprattutto dopo almeno una notte ([Simmons](https://core.ac.uk/download/5181004.pdf)). Non ho trovato studi che misurino quanto tiene un passaggio al pianoforte dopo giorni o settimane: la scala dei tempi viene quindi dai voti.
- **Dai voti:** la stabilità di partenza, il fattore del brano, l'esponente 0,5 (i passaggi sono molto diversi tra loro), il minimo di 6 giorni per Lento. Ritestato dopo almeno 6 giorni, un Lento saliva a Quasi più spesso che prima di 6 (log-odds +0,9 ± 0,45, a parità di primo voto, brano e tipo di voto). È un'osservazione, non un esperimento: chi andava peggio può essere stato ripreso prima.
- **Scelte di lavoro:** k, tetti, pesi degli stati, metà vita di 45 giorni, σ della taratura.
- **Provato e lasciato fuori:** quanto si studia dopo il voto (andate, Rep, minuti) e la lunghezza del passaggio non prevedono la tenuta oltre quello che dice già il modello.

### 26.4 Quanto è provato

Sorpresa per i ritest non usati nella taratura (−log verosimiglianza: più bassa è meglio). «A caso»: 152 ritest, con i passaggi divisi a caso in sei gruppi, tre volte. «Nel tempo»: si tara sui voti fino al 14 dicembre e si prevedono i 53 ritest dal 16 in poi.

| Regola | A caso | Nel tempo |
|---|---|---|
| FSRS-6, parametri standard | 70,5 | 31,3 |
| 5.0 | 67,1 | 32,0 |
| 4.9, pause fisse per stato | 66,9 | 32,0 |
| 4.9, con la scala tarata | 65,0 | 29,9 |
| 5.0, con la scala tarata | 65,0 | 29,8 |
| **5.1** | **64,9** | **29,5** |

- **Il guadagno sulla 5.0 viene quasi tutto dalla scala**, cioè da pause più corte. Le tre regole con la scala tarata prevedono quasi allo stesso modo.
- **Che la storia del singolo passaggio aiuti a prevedere non è ancora dimostrato.** Stimato direttamente dai voti: un voto sotto Quasi in passato accorcia la stabilità di circa un quarto (logaritmo −0,3 ± 0,45), una conferma dopo almeno 10 giorni la allunga di circa un terzo (+0,3 ± 0,6), una dopo pochi giorni no (−0,2 ± 0,4). È la direzione del modello, ma nessuna di queste stime si distingue da zero: c'è circa un ritest utile per passaggio. La storia conta perché lo ha chiesto Alessandro, perché è ciò che FSRS trova su molti più dati, e perché non peggiora la previsione.

Da riguardare a metà gennaio 2027: nel backup `esportato.memoria` porta parametri, taratura e i numeri di ogni passaggio.

### 26.5 Carico

- **Previsione** (30 e 60 giorni, passaggi che servono, foglio della retention): per ogni passaggio sei storie possibili, sempre le stesse a ogni apertura. A ogni ritest tiene con la probabilità R, sotto Quasi sale con la frequenza vista finora, e la pausa cambia di conseguenza. Un passaggio scaduto aspetta il primo giorno in cui di solito si fanno circuiti.
- **Massimo automatico:** un quarto sopra i passaggi previsti per giorno di circuiti (§ 25.2), ma non più di un quarto sopra quelli votati di solito. Così, se le pause si accorciano, gli arretrati si smaltiscono un po' al giorno.
- **Arretrati:** chi è indietro di due settimane si rimanda ancora solo se non c'è nessun altro da rimandare.
- Prova con il codice dell'app, tre mesi simulati (gli esiti seguono il modello, quindi vale solo se il modello è giusto): con retention 80% invece di 85% servono circa un quinto di voti in meno, e la quota di passaggi che in un giorno qualsiasi reggerebbero a freddo è quasi uguale (due punti in meno il primo mese, uguale dopo tre).

### 26.6 Interfaccia e dati

- **Pagina del passaggio:** stabilità, difficoltà (da 1 a 10: 4 · (a/0,5)^0,75, diviso la radice del fattore del brano) e tenuta di oggi; la pausa con il motivo; la pausa che darebbe ogni stato al prossimo test; ogni voto con la pausa che ne è uscita.
- **Analisi › Carico:** quanti passaggi servono e quanti se ne votano, «Taratura sui tuoi ritest», retention misurata con gli attesi del modello e brano per brano.
- La pausa di partenza degli stati non è più un dato di `voto.stati` (resta solo quella di Non regge).

## 27. Telefono e tablet sincronizzati, backup su Google Drive (app 5.2.0)

Chiesto da Alessandro il 24/12/2026: «vorrei che tablet e telefono si sincronizzassero e backup automatici su drive». Scelta sua: accesso Google dentro l'app (non tramite l'app Google Drive).

**Involucro Android 2.1** (`android/src`, progetto Gradle in `android/progetto`, `android/compila_involucro.sh`). Google non permette di accedere al proprio account da una WebView, quindi l'autorizzazione passa da Google Play Services (Google Identity Services, `AuthorizationClient`) con il solo ambito `drive.file`: l'app vede soltanto i file che crea lei. Il token resta nel codice nativo; JavaScript chiede le richieste HTTP con `AndroidApp.drive(id, metodo, url, intestazioni, corpo)` (solo `https://www.googleapis.com/`) e riceve `window.onDrive(id, stato, testo)`; un 401 fa chiedere un token nuovo senza finestra e riprovare una volta. Altri ponti: `googleDisponibile()`, `googleAccedi(id, interattivo)` → `window.onGoogle(id, ok, errore)`, `googleDimentica()`, `dispositivo()` («tablet» se la larghezza minima è almeno 600 dp, più il modello). L'involucro avvisa `window.onAndroidPausa` e `window.onAndroidRitorno`. Permesso INTERNET aggiunto; minSdk 23. Pacchetto, firma e chiave dei dati non cambiano. Configurazione su Google Cloud (a mano, una volta): Drive API attiva, schermata di consenso esterna in prova con Alessandro tra i tester, client OAuth Android con pacchetto `app.circuiti.studio` e SHA-1 della firma. Finché l'app resta in prova Google chiede di riconfermare l'accesso ogni 7 giorni (pulsante «Ricollega»).

**File su Drive.** Cartella «Summum Studium» con `sincronizzazione (non toccare).json` = `{ formato: 'summum-studium-sync', v: 1, app, dispositivo, nome, salvato, dati }` e i backup `summum-studium-backup-AAAA-MM-GG.json` nel formato del backup a mano (blocco `esportato` compreso, importabili da Impostazioni). Un backup al giorno, creato alla prima sincronizzazione del giorno e riscritto a fine di ogni sessione; quelli di più di 30 giorni prima vanno nel cestino di Drive, tranne il primo di ogni mese.

**Quando.** All'avvio, al ritorno nell'app, andando in secondo piano se c'è qualcosa da inviare, 15 secondi dopo un salvataggio (più salvataggi vicini fanno un solo invio), e a mano («Sincronizza ora»). Ad app chiusa non succede nulla.

**Unione a tre vie** (`12-unione.js`, `unisciDati(base, qui, altro, vince)`). La base è ciò che i due avevano in comune all'ultima sincronizzazione riuscita (salvata in `circuiti_studio_v2_sync_base`). Ciò che ha cambiato uno solo passa; ciò che hanno cambiato entrambi si unisce voce per voce: sessioni per id, voti per passaggio e ora, storia dei frammenti, rinvii, esiti dei nuovi, cestino, unioni rifiutate per identità; oggetti (stati, cicli, impostazioni, bilancio) chiave per chiave. Solo se entrambi hanno cambiato lo stesso valore in modo diverso vince il dispositivo salvato per ultimo (conteggio mostrato nella scheda). Una voce cancellata da una parte e modificata dall'altra resta. La prima volta, senza base, è la somma dei due. Restano del dispositivo e non viaggiano: sessione aperta, bozza, tema, testo, stile, versione vista, ultimo backup a mano.

**Protezioni.** Prima di ogni unione che cambia i dati la copia di prima va in `circuiti_studio_v2_prima_sync` («Annulla l'ultima unione», che ferma la sincronizzazione finché non la si ricollega). Se l'altro dispositivo ha una versione più nuova dell'app non si unisce nulla e si chiede di aggiornare. Senza rete o con Drive in errore i dati restano come sono e la modifica resta da inviare. Con un salvataggio illeggibile (`datiKO`) non si sincronizza. Se il file di sincronizzazione viene cestinato a mano, lo si ricrea con i dati del dispositivo. Durante una sessione o con un foglio aperto i dati arrivati non ridisegnano la schermata (solo un avviso).

**Collegare.** Primo dispositivo: crea cartella, file e backup. Dispositivo vuoto: prende i dati di Drive. Dispositivo con dati suoi: chiede «Unisci i due» (consigliato) o «Tieni solo quelli di Drive». «Scollega» lascia i dati dove sono. In Oggi il promemoria del backup a mano non compare se c'è un backup su Drive degli ultimi 7 giorni.

Prove: `tests/unione.js` (unione, anche su 400 sessioni e 4000 voti) e `tests/v520.js` (telefono e tablet con un Drive finto: collegamento, unione, conflitti, sessione aperta, rete assente, versione più nuova, permesso scaduto, backup e potatura, file cestinato, scollegare).

## 28. Gira pagine automatico (app 5.2.0)

Nuova scheda in basso, **Gira pagine**, tra Storico e Analisi. Una sola schermata: si carica uno spartito (PDF o foto) oppure si sceglie un brano che si sta studiando, e il leggio gira le pagine ascoltando dal microfono. Tutto avviene nel telefono, anche senza rete. Codice: `src/js/61-girapagine-rete.js` (pesi del rilevatore d'attacchi, 5.3), `src/js/62-girapagine-motore.js` (ascolto e inseguimento), `src/js/63-omr.js` (lettura delle note), `src/js/64-girapagine.js` (schermate e archivio).

**5.2.1:** con una sessione aperta, l'icona del gira pagine in alto (e «Gira pagine» nel menu della sessione) apre la sezione senza chiudere la sessione: il cronometro continua. Nel leggio il tasto «Sessione», con il tempo, riporta alla sessione; riaprendo lo stesso spartito si riparte dalla pagina a cui eri. La sezione non dipende dalla sessione: si può aprire qualsiasi spartito.

### 28.1 Da dove vengono le pagine

- **Brani che stai studiando:** quelli del catalogo con le pagine preparate (`leggio/<brano>/pNNN.webp` e `leggio.json`, fuori dal repository come le partiture: `build.py` quarto argomento). Non si ricarica niente.
- **Caricati da te:** PDF (pdf.js, ogni pagina a 1600 px in JPEG) o foto, salvati in IndexedDB `summum_leggio` (spartiti, pagine, note). Non entrano nel backup JSON: sono pesanti e si ricaricano dal file.

### 28.2 Come segue

**Riscritto nella 5.3.0**, dopo che Alessandro ha trovato che su un pianoforte vero non trovava il passaggio o ne prendeva un altro. Cause misurate su registrazioni vere: `tests/girapagine/reale/DIAGNOSI.md`.

- **Ascolto (5.3):** due FFT ogni 43 ms (4096 campioni a 24 kHz per i bassi, 2048 per il resto) → 192 bande da mezzo semitono → una rete piccola (14.378 pesi, `61-girapagine-rete.js`) che per ognuno degli 88 tasti dice quanto è probabile che la nota **cominci adesso** e che stia suonando. Prima si confrontava la chroma (12 classi, senza ottava) con una chroma sintetica: su un pianoforte vero con pedale somiglia a troppi punti del brano. La rete è addestrata su MAESTRO v3 (CC BY-NC-SA 4.0, uso non commerciale) in brani diversi da quelli del catalogo; F1 degli attacchi per fotogramma 0,77. Il livello è normalizzato sul picco recente, il rumore della stanza è il minimo visto finora, che risale di 4 dB al minuto. Fino alla 5.2.5 partiva da −70 dB: con un microfono più rumoroso per minuti nessuna pausa veniva riconosciuta (5.3). Gli zeri digitali con cui può partire il microfono non contano. I silenzi non muovono la posizione.
- **Riferimento:** dalle note, l'elenco degli attacchi attesi per fotogramma (niente suono sintetico). Le battute impossibili dell'OMR (più di 4 volte la mediana) si accorciano (`GPM.risana`). Senza note c'è la **prova**: suoni una volta girando tu. Le prove registrate prima della 5.3 hanno un altro formato e vanno rifatte (`v: 2`).
- **Inseguimento (5.3):** modello a stati nascosti su posizione × tempo: a ogni fotogramma tiene la probabilità delle posizioni a 13 tempi, da 0,24 a 3,5 volte quello di riferimento. Il tempo di riferimento dei brani del catalogo è quello mediano di esecuzioni vere (`tools/girapagine/tempi.py`), perché l'OMR metteva 100 dappertutto. Il tempo non si ricorda più da una volta all'altra (`D.leggio.tempi` resta ma non si usa).
- **Aderenza (5.3.1, chiesta da Alessandro):** i passaggi simili confondevano, perché l'app poteva saltare da sola. Ora ha due modi.
  - **Cerca:** solo quando premi «Ascolta» o «Trova» nella barra in basso. Guarda soprattutto la pagina aperta (99% del peso) e si aggancia quando un punto ha più del 95% della probabilità per 0,5 s e avanza (fuori dalla pagina aperta 4 s; dopo 6 s la soglia scende al 60%, per i passaggi uguali nella stessa pagina).
  - **Segue:** nessun salto. Le probabilità restano tra 4 s prima e 15 s dopo il cursore. Il cursore va solo avanti e ha una velocità sua: quella con cui stai suonando, corretta con dolcezza (costante 0,3 s) verso il punto stimato, quindi rallenta e accelera e non scatta. Una stima lontana oltre 2 s conta solo se avanza con regolarità da almeno 1 s; se la stima resta ferma mentre tu continui ad attaccare note, le note non sono state riconosciute e il cursore prosegue al tuo tempo. Il tempo di fondo cambia al massimo del 15% al secondo. Nel silenzio va avanti per 1 s, poi si ferma e aspetta.
  - **Se perde il filo si ritrova da solo (5.5.0, deciso da Alessandro il 26/12/2026; fino alla 5.4 non lo faceva, per sua scelta).** Solo sul brano intero, e solo mentre segue: una ricerca leggera su tutto lo spartito gira di fondo senza muovere niente. Il cursore si sposta quando quella è sicura al 99% per 4 s di un punto lontano e, sulle note degli ultimi 10 s circa, il punto in cui sei e i suoi dintorni spiegano meno del 45% di quello che spiega l'altro (`gQuota` 0,55): così un passaggio gemello, letto un po' meglio dall'OMR, non basta a spostarlo. Una seconda ricerca, solo attorno al cursore (12 s prima, 25 s dopo), lo riporta in pochi secondi se è rimasto indietro o è andato poco oltre. La pagina va con lui. Restano «Trova» e il giro a mano. Con un frammento noto è spenta.
  - Valori cambiati nella 5.5.0 sul brano intero: finestra 10 s avanti, stima lontana creduta dopo 0,5 s più 0,2 s per ogni secondo di distanza, fuori dalla pagina aperta serve il 99% per 7 s (la soglia non scende più).
  - Tempo di partenza (5.5.0): l'OMR non lo legge e mette 100. Con meno di 1,8 attacchi per semiminima (scherzi, valzer) si parte da più veloce, fino a 240 (`conTempo`).
- **Cursore (5.2.3):** mentre segue, sulla pagina si vede dove sei. Due stili, scelti da Alessandro tra sei proposte, a scelta nelle opzioni: «Riga e battuta» (riga appena colorata, battuta più forte, linea che avanza) e «Riga in evidenza» (il resto della pagina attenuato, linea); oppure nessuno. Serve la posizione di ogni battuta sulla pagina (`geo`: pagina, alto, basso, x inizio, x fine): per i brani del catalogo da `tools/girapagine/geometria.py` (sistemi e stanghette con `tools/partiture/detect.py`, battute assegnate al sistema delle loro note); per gli spartiti caricati dall'OMR nell'app (stanghette cercate come in detect.py). Se le stanghette di un sistema non sono quante le battute, il sistema si divide in parti uguali (Fantasia op. 28, foto: quasi sempre). Con la prova (senza note) il cursore non c'è.
- **Ritocchi al cursore (5.2.5, chiesti da Alessandro):** «Linea che avanza» si toglie e si rimette da sola nelle opzioni (`pref.linea`), i due modi restano. In «Riga e battuta» il colore va dalla prima all'ultima battuta del sistema, non più per tutta la larghezza della pagina. In «Riga in evidenza», quando sei all'ultima battuta di un sistema anche il seguente non è più attenuato; se il seguente è nella pagina dopo, è quello già comparso in alto con la pagina che scorre.
- **Pagina che scorre (5.2.4, chiesta da Alessandro):** prima la metà alta della pagina seguente compariva a 55% della pagina, con la linea fissa a metà, e poteva coprire il rigo che stava suonando. Ora, finito il primo sistema, la linea sta sopra il sistema che stai suonando (a metà tra il sistema di sopra e il tuo) e scende con te: sopra c'è già l'inizio della pagina seguente, dal tuo rigo in giù la pagina attuale, ferma dov'era. Al giro sei già in alto. Senza `geo` (prova registrata) la linea è stimata dal punto della pagina, un po' più in alto. Prova in `tests/v520gp.js`: il rigo seguito non è mai sotto la linea.
- **Ascolto sempre o solo col tasto (5.3.2, chiesta da Alessandro):** scelta «Ascolto» nelle opzioni (`pref.ascolto`, di partenza `tasto`, cioè il comportamento della 5.3.1). Con `sempre` l'ascolto si accende aprendo uno spartito che ha note o prova; un giro a mano non lo spegne, ma fa cercare nella pagina aperta; dopo 1,2 s di silenzio, quando ricominci a suonare cerca da dove riprendi, con un vantaggio per il punto in cui eri. Mentre suoni di fila non salta, come nell'altro modo. «Ferma» lo spegne fino alla prossima apertura o ad «Ascolta».
- **Frammento noto (5.4.0):** aperto da uno slot del circuito, il leggio sa quale frammento stai studiando e il motore riceve `passaggio(da, a)`: § 29.3. Fuori dai circuiti non cambia niente: `tests/v540motore.js` confronta fotogramma per fotogramma con il motore della 5.3.2.
- **Linea fluida (5.3.1):** tra un blocco di audio e l'altro la linea prosegue a ogni fotogramma dello schermo alla velocità attuale (`lgScorri`).
- **Giro (5.3.1):** la pagina segue il cursore, solo in avanti (con «Pagina che scorre» quando la seguente comincia, se no con l'anticipo scelto, 0-3 s al tuo tempo). In orizzontale due pagine affiancate, giro 1,5 s dentro la seguente. Mentre cerca non gira niente; appena si aggancia apre la pagina del punto trovato.
- **A mano, sempre:** tocco a sinistra o a destra, frecce, pedale Bluetooth, tasti del volume (nell'APK). **Dalla 5.3.1 girare a mano spegne l'ascolto** e resta la lettura normale: «Ascolta» lo riaccende e cerca dalla pagina aperta. Fa eccezione la prova, in cui i giri a mano servono a imparare.
- **Scriabin dai MIDI (5.3.1):** op. 9 e op. 28 non usano più l'OMR ma i MIDI scaricati da Alessandro, messi battuta per battuta sulle pagine (`tools/girapagine/note_scriabin.py`): 34 battute per l'op. 9 n. 1, 58 (con le cadenze divise per rigo) per la n. 2, 197 per la Fantasia, con il numero di battuta mostrato. Corretti due errori delle pagine: nell'op. 9 il ritaglio del PDF nascondeva il pentagramma in basso dell'ultimo sistema di ogni pagina; nella Fantasia le pagine delle bb. 131-149 e 150-160 erano scambiate.

### 28.3 Involucro Android

Prima l'APK usava il `classes.dex` della 1.0 senza sorgenti; ora il sorgente è in `android/src`, compilato con Gradle insieme all'accesso a Drive (§ 27, `android/compila_involucro.sh`). Stessi package, firma, chiave dati e origine `file://`. Aggiunti per il gira pagine: permessi microfono (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`), richiesta del permesso dalla WebView, scelta di PDF e foto multiple, tasti del volume e multimediali a `window.onAndroidKey`, schermo intero, e gli asset dell'APK serviti da `https://appassets.androidplatform.net/assets/` (servono a onnxruntime, che non legge `file://`).

### 28.4 Lettura delle note dentro l'app

Appena carichi uno spartito, l'app ne legge le note in sottofondo, pagina per pagina, e quando ha finito il leggio gira da solo senza prova. Mentre legge puoi già girare a mano.

- **Modello:** homr 1.0 (TrOMR, licenza AGPL-3.0), encoder quantizzato int8 e decoder, con onnxruntime-web (WASM, un thread). Circa 62 MB di modelli più 9 MB di runtime, nell'APK, non nel repository (`tools/girapagine/prepara_omr.py`).
- **Passi:** riconoscimento dei sistemi (come `tools/partiture/detect.py`), per ogni sistema gli ultimi due pentagrammi, decodifica dei simboli, note con altezza e durata, una pagina dopo l'altra.
- **Tempi misurati su server, non su telefono:** una pagina di Chopin op. 25 n. 7 in circa 60 s con un thread. Su un telefono può essere da due a cinque volte più lento (stima).
- **Errori:** il modello sbaglia una parte delle note. L'inseguimento lo tollera (§ 28.6). Se la lettura fallisce resta la prova.
- **Brani del catalogo:** le note sono già lette prima, con homr completo, e arrivano con le pagine (`leggio/<brano>/note.js`). Battute trovate contro quelle vere: Chopin 69/68, op. 111 I 160/158, Arietta 191/177, Rach. op. 23/6 43/43, op. 39/6 119/121, Mephisto 918/909 (solo le 26 pagine del brano, senza l'appendice), Nabucco 408 senza un conto vero; gli Scriabin dalla 5.3.1 vengono dai MIDI (§ 28.2). Il numero di battuta si mostra solo dove i conti tornano (per ora op. 23/6). Nella Fantasia la foto della pagina mancante (da b. 131) sta dopo la pagina che comincia a b. 121 (davvero così solo dalla 5.3.1).

### 28.5 Dati

`D.leggio = { tempi, pref: { meta, inverti, anticipo, cursore, linea } }`; `tempi` non si usa più dalla 5.3. In IndexedDB `note` = `{ tipo: 'note' | 'prova', … }`; una prova fatta da te non viene sostituita dalla lettura automatica.

### 28.6 Quanto è provato

**Tempo e punto d'attacco (motore della 5.2.2, `tests/girapagine_tempo.js`).** Riferimento dalle note al tempo scritto; esecuzioni sintetiche. Quota del tempo con la pagina giusta aperta: 0,35× 95%, 0,5× 98%, 0,6× con pause 100%, rubato 97%, 1,6× 99%, 2× 94%, tempo che va di continuo da 0,5× a 2× e ritorno 98%. Prima della 5.2.2 a 0,35× era 82%. Attacco a metà pagina: ritrovato in 2,5-3,5 s, anche con aperta un'altra pagina; dentro una ripresa identica (stesse note in due punti) solo quando la musica diverge, qui 8 s. Salto indietro ritrovato in 3,5 s, salto avanti in 4,4 s (prima 10 s). Il tempo da 0,35× a 2× è quello provato, non un limite noto: più lento o più veloce non è stato misurato.

**Su registrazioni vere (5.3.0, `tests/girapagine/reale`).** 16 esecuzioni di MAESTRO di 9 brani del catalogo, posizione vera nota dal MIDI. «Studio» = spezzoni di 4-14 s ripetuti, interrotti, con pause. Limiti e cause in `DIAGNOSI.md`. Nessuna misura viene da un telefono reale.

| | 5.2.5 | 5.3.0 |
|---|---|---|
| **Studio, audio pulito:** posizione entro due battute | 38% | 77% |
| pagina giusta | 65% | 84% |
| riprese ritrovate | 53-63% | 85-94% |
| giri sbagliati (32 prove da 2-4 minuti) | 80 | 71 |
| **Studio, stanza e telefono simulati:** entro due battute | 44% | 74% |
| **Studio, microfono rumoroso** (−54 dBFS): entro due battute | 33% | 70% |
| **Attacco a caso con aperta la prima pagina:** ritrovato entro 5 s | 45% | 81% |
| entro 10 s | 60% | 92% |
| **Brano intero:** pagina giusta | 84% | 93% |
| giri a tempo, su 156 | 109 | 129 |
| giri sbagliati | 61 | 45 |
| **Lento (0,4-0,7 volte) con il 7% di note sbagliate, pianoforte digitale:** pagina giusta | 70% | 94% |
| attacco a caso ritrovato entro 5 s | 31% | 85% |
| **Solo la mano destra, lento:** attacco a caso ritrovato entro 5 s | 19% | 50% |

**Aderenza (5.3.1), stesse registrazioni.** Qui chi suona apre la pagina e preme il tasto ogni volta che ricomincia da un altro punto: non è lo stesso scenario della tabella sopra, in cui l'app doveva capirlo da sola. I parametri sono stati scelti sulle stesse 16 esecuzioni.

| | 5.3.1 |
|---|---|
| **Brano intero:** pagina giusta / entro due battute | 98% / 97% |
| giri sbagliati | 2 (erano 45) |
| **Studio, audio pulito:** pagina giusta / entro due battute | 95% / 87% |
| **Studio, microfono rumoroso:** pagina giusta / entro due battute (12 esecuzioni, senza Scriabin) | 96% / 79% |
| **Lento con note sbagliate:** pagina giusta / entro due battute | 99% / 96% |
| **Attacco a caso, pagina giusta aperta:** agganciato entro 5 s / 10 s | 88% / 96% |
| **Attacco a caso, aperta la prima pagina:** entro 5 s / 10 s | 34% / 81% |
| **Solo la mano destra:** pagina giusta (4 esecuzioni) | 94-99% in tre, 6% nell'Arietta |

Limiti: attacco nel mezzo della cadenza dell'op. 9 n. 2; mano destra sola nell'Arietta; ritornelli (si gira a mano e si preme il tasto).

**Ascolto «Sempre» (5.3.2), stesse registrazioni.** Chi suona non preme mai: gira solo se la pagina aperta non è quella da cui ricomincia. Studio, audio pulito: pagina giusta 91%, entro due battute 78% (col tasto premuto a ogni ripartenza 95% e 87%; senza cercare dopo le pause 59%). Brano intero: pagina giusta 98%, entro due battute 95%, giri sbagliati 7 (col tasto 2). Pausa di 1,2, 2 o 3 s: entro due battute 78, 76, 71%.

**Prova sintetica (motore della 5.2).** Solo su audio sintetico (pianoforte di fluidsynth, brano di 60 battute e 7 pagine con ripresa; versioni a tempo, rubato, lento, veloce, da metà, con salto, con rumore). Giri entro −4/+1,5 s su 35: riferimento dalle note esatte 33, dalle note con il 12% di errori 34, dalla prova 29. Nessuna prova su un pianoforte vero né su un telefono reale.

## 29. Spartito nel circuito (app 5.4.0)

Chiesto da Alessandro: durante un circuito, un tasto che apre a schermo intero la pagina da suonare, con lo stesso leggio del gira pagine, e da lì passare al frammento dopo senza uscire. Codice: `src/js/65-spartito.js`; il leggio resta in `64-girapagine.js` (`lgApri(id, P)`: P è lo slot, `null` il gira pagine di sempre).

### 29.1 Schermata

- **«Spartito»** è in alto in ogni schermata dello slot (`spBtn` in `runHead`) e apre `#spartito`, che mostra sempre lo slot in corso, sulla pagina dove il frammento comincia (non sull'ultima vista).
- **Striscia in alto:** ‹ per tornare allo slot, battute e brano, tempo dello slot e della sessione (toccandolo si mette in pausa), «Fatto» con il frammento che viene dopo. Sta sopra la pagina e non copre mai la musica. «Fatto» fa quello che fa nella schermata normale: chiude la ripetizione o lo slot, chiede il voto quando serve, poi la pagina passa al frammento dopo. Il cronometro è quello della sessione e non si ferma.
- **Battute del frammento:** riquadro azzurro leggero con i bordi all'inizio e alla fine; nella ripetizione di contesto anche le due battute prima e dopo, tratteggiate. Un frammento su due pagine ha il riquadro su tutte e due.
- **Menu ⋯:** slot precedente, salta, drop-out, torna allo slot, e le opzioni del gira pagine.
- **In orizzontale** l'altezza è poca: i comandi del leggio stanno nella striscia.
- Brano senza pagine: un messaggio al posto della pagina, la striscia funziona lo stesso.

### 29.2 Dalla battuta alla pagina

`LEGGIO[brano].bat`, preparato da `tools/girapagine/battute.py` (`data/leggio_battute.json`): per ogni battuta del catalogo sistema, x e semiminima del riferimento. Il testo del frammento («12-15», «1, 3, 5») diventa un elenco di battute (`battuteElenco`). `tools/girapagine/correggi_battute.py` corregge gli errori trovati controllando le pagine (Chopin op. 25 n. 7 spostato di una battuta, Scriabin op. 9 n. 2 dalla 28, stanghette di 13 righi) e `build.py` prende la mappa da quel file. Una trentina di righi ha ancora le battute divise in parti uguali. Nel Nabucco il Concertato ha una numerazione sua (`c`); nella Sinfonia l'errore può essere di una battuta.

### 29.3 Ascolto

- Con «Ascolta» acceso nello slot, il motore cerca solo nel frammento e due battute intorno: bastano poche note. Mentre segue tiene una seconda ipotesi, «hai ricominciato», poco probabile mentre suoni di fila, di più alla fine del frammento e soprattutto dopo un silenzio. Se vince, cursore e pagina tornano indietro da soli (`ins.riprese`). Dopo circa 3,6 secondi di silenzio alla fine torna pronto all'inizio.
- A fine frammento la pagina non gira se non prosegui davvero.
- «Trova» e un giro a mano cercano di nuovo nel frammento; con le battute sparse e lontane fra loro (buchi di più di 8) il motore lavora come fuori dai circuiti.
- L'ascolto resta acceso passando al frammento dopo, anche se cambia brano.

### 29.4 Quanto è provato

Banco di § 28 (16 registrazioni vere di MAESTRO), con riverbero di stanza o rumore di fondo («fruscio») aggiunti al computer. «→»: prima e dopo la correzione delle ripartenze false (sotto). Il seme sceglie i frammenti; la correzione è tarata sul seme 1, il seme 3 non è mai servito per regolare niente.

| condizione, seme | suonando di fila (48 prove): ripartenze false | ±1 battuta | ripetendo il frammento (160 riprese): ripartenze false | agganciato entro 2 s | ±1 battuta | mai agganciato |
|---|---|---|---|---|---|---|
| stanza 1 | 4 → 2 | 96 → 96% | 2 → 1 | 95 → 94% | 95 → 95% | 2 → 2 |
| stanza 2 | 10 → 0 | 95 → 96% | 13 → 0 | 95 → 94% | 93 → 93% | 5 → 6 |
| stanza 3 | 11 → 5 | 92 → 92% | 1 → 0 | 89 → 89% | 90 → 91% | 4 → 4 |
| fruscio 1 | 34 → 11 | 90 → 93% | 3 → 1 | 94 → 93% | 95 → 95% | 2 → 2 |
| fruscio 2 | 30 → 6 | 91 → 94% | 31 → 3 | 93 → 93% | 91 → 93% | 4 → 5 |
| fruscio 3 | 34 → 11 | 88 → 91% | 2 → 0 | 86 → 86% | 89 → 89% | 9 → 9 |

- **Confronto con la 5.3.2** sugli stessi frammenti (semi 1 e 2): con «Sempre» ±1 battuta 81-84%, col tasto a ogni ripresa 93-95%; entro 2 secondi 0-1% in tutti e due i casi (l'aggancio arriva dopo circa 2,7 s).
- **Correzione delle ripartenze false.** Venivano quasi tutte dal ritorno all'inizio dopo 1 s di silenzio, che scattava anche nelle pause scritte e nei passaggi piano coperti dal rumore. Ora servono 3 s di silenzio cominciato vicino alla fine del frammento (`pAttesa`), e oltre la fine una ripartenza vuole prove più forti (`rVia`, `rSogliaVia`, `rConfVia`). In cambio, dopo una ripetizione il cursore torna all'inizio dopo circa 3,6 s di pausa invece di 1,6; se ricominci prima, torna appena suoni. Con il rumore le ripartenze false restano: 28 su 144 prove.
- **Pause con il fruscio del telefono (26/12/2026).** Con un fondo forte la pausa non risulta mai silenziosa, e il cursore restava oltre la fine del frammento. Ora 3 s senza attacchi vicino alla fine valgono come silenzio (`pQuiete`), e oltre la fine si può ricominciare anche dopo un vuoto di attacchi o se il cursore non cammina più (`rQuiete`, `rBloccato`). Vale solo con un frammento noto: altrove il motore dà gli stessi numeri. Su registrazioni di telefono vere: riprese mai agganciate 27 → 9 su 480 dove è stato regolato, 0 → 0 su 280 in quelle di verifica. Misure in `tests/girapagine/reale/RISULTATI.md`, § 9.
- **Pagina a fine frammento:** nel silenzio il cursore avanza da solo, quindi dopo una pausa la pagina gira solo dopo 1,5 s di musica (`A.sil` in `lgAuto`).
- **Senza un frammento noto** il motore è quello della 5.3.2: 3212 fotogrammi e 32 file di misura (brano intero e studio) identici, 48 schermate del gira pagine identiche.
- **Limiti trovati:** mano sinistra sola non affidabile (±1 battuta 58%); mano destra sola 87%; attacchi nella cadenza dell'op. 9 n. 2; se nello slot suoni un altro punto del brano non se ne accorge, serve «Trova».
- **Uso pratico**, in un browser che imita telefono e tablet: circuiti interi di 4 slot e 2 andate su 5 formati, con gli stessi dati salvati della schermata normale.
- **Non provato:** telefono e tablet veri, microfono vero, pedale vero, APK. Il telefono in orizzontale mostra due pagine troppo piccole per leggere dal leggio. Dei frammenti su tre o quattro pagine si vedono al massimo due pagine alla volta, senza avviso.

## 30. Registra nel circuito (app 5.5.0)
Chiesto da Alessandro il 26/12/2026: registrare quello che suona dentro il circuito, segnando il frammento, per regolare l'ascolto del gira pagine sulle sue prove. Il tasto forse verrà tolto o nascosto.

- **Tasto** (`src/js/67-registra.js`): un cerchio accanto a «Pausa» nello slot e nella striscia dello spartito. Un tocco parte, un altro ferma. Si ferma da solo quando la sessione finisce. Si nasconde da Impostazioni › Registrazioni per il gira pagine (`D.impostazioni.no_registra`).
- **Audio:** `MediaRecorder`, Opus a 128 kbit/s, senza cancellazione dell'eco né controllo del volume, come l'ascolto. Circa 60 MB l'ora. Pezzi di 10 s in IndexedDB `summum_registrazioni` (`reg`, `pezzi`): se l'app si chiude si perde solo l'ultimo pezzo. Fuori dal backup e da Drive.
- **File:** `summum-registrazione-AAAA-MM-GG-HHMM.zip` con l'audio e `report.json`. Tempi in secondi dall'inizio dell'audio.
  - `eventi`: a ogni cambiamento circuito, andata, slot, Rep, frammento, brano, battute, contesto, cronometro, schermata, voto; `chiuso` = voce dello storico dello slot, senza le note scritte; `app` = nascosta o visibile.
  - `ascolto`: una riga al secondo mentre il gira pagine ascolta (`legenda_ascolto`). `circuiti`: la composizione. `pezzi`: secondo di arrivo e byte.
- **Limiti:** il report dice quale frammento è aperto, non quando lo ricominci: quello si ricava dall'audio. In secondo piano Android può fermare il microfono.
- **Involucro 2.2:** `fileApri`, `fileScrivi`, `fileChiudi` scrivono il file a pezzi. Con un involucro più vecchio la registrazione resta nell'app e un messaggio chiede l'aggiornamento.
- **Prove:** `tests/v550.js`, con il microfono finto di Chromium. Non provato su telefono e tablet veri.
