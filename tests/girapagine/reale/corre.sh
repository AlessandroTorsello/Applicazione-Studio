#!/bin/bash
# prova.js su più esecuzioni in parallelo (P processi). Uso: corre.sh <etichetta> <tutti|taratura|verifica|a,b,c> [argomenti di prova.js]
QUI=$(cd "$(dirname "$0")" && pwd); export DATI="${DATI:-/tmp/gp}"; ET=$1; CASI=$2; shift 2
TUTTI="arietta_2014 arietta_2018 mephisto_2009 mephisto_2014 op111_2014 op111_2018 op111_2009 scriabin28_2011 scriabin28_2014 scriabin9-2_2008 chopin25-7_2004a chopin25-7_2004b rach39-6_2008 rach39-6_2017 rach23-6_2008 scriabin9-1_2008"
TAR="arietta_2014 mephisto_2009 scriabin28_2011 chopin25-7_2004a rach39-6_2008"
case $CASI in tutti) L=$TUTTI;; taratura) L=$TAR;; verifica) L=$(for x in $TUTTI; do echo " $TAR " | grep -q " $x " || echo $x; done);; *) L=$(echo $CASI | tr ',' ' ');; esac
O="$DATI/ris/$ET"; rm -rf "$O"; mkdir -p "$O"
printf '%s\n' "$@" > "$O/argomenti.txt"
echo $L | tr ' ' '\n' | xargs -P ${P:-4} -I{} sh -c 'c={}; o=$1; d=$2; shift 2; node "$d/prova.js" --dati "$DATI" --casi $c --uscita "$o/$c.json" "$@" > "$o/$c.txt" 2>&1' _ "$O" "$QUI" "$@"
node "$QUI/riassunto.js" "$ET=$O"
