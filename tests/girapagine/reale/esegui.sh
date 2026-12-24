#!/bin/bash
# Esegue banco.js su più esecuzioni in parallelo (4 processi) e unisce i risultati.
# Uso: esegui.sh <etichetta> <casi separati da virgola|tutti> [altri argomenti di banco.js...]
QUI=$(cd "$(dirname "$0")" && pwd)
DATI=${DATI:-/tmp/gp}
ET=$1; shift; CASI=$1; shift
if [ "$CASI" = tutti ]; then CASI=$(python3 -c "import json;print(','.join(e['nome'] for e in json.load(open('$QUI/corpus.json'))['esecuzioni']))"); fi
mkdir -p $DATI/ris/$ET
echo "$CASI" | tr ',' '\n' | xargs -P ${P:-4} -I{} sh -c "node $QUI/banco.js --dati $DATI --casi {} --uscita $DATI/ris/$ET/{}.json $* > $DATI/ris/$ET/{}.txt 2>&1"
cat $DATI/ris/$ET/*.txt
