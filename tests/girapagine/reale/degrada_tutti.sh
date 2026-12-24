#!/bin/bash
# Degrada tutti i file audio del corpus con una condizione (degrada.py). Uso: degrada_tutti.sh <cond> [DATI=/tmp/gp]
QUI=$(cd "$(dirname "$0")" && pwd); DATI=${DATI:-/tmp/gp}; C=$1
mkdir -p $DATI/audio_degradato
for f in $DATI/audio/*_24k.wav; do b=$(basename $f .wav); o=$DATI/audio_degradato/${b}_$C.wav; [ -f $o ] || python3 $QUI/degrada.py $f $o --cond $C; done
