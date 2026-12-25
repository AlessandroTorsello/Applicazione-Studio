#!/bin/bash
# Degrada tutti i file audio del corpus con una condizione (degrada.py). Uso: degrada_tutti.sh <cond> [DATI=/tmp/gp]
QUI=$(cd "$(dirname "$0")" && pwd); DATI=${DATI:-/tmp/gp}; C=$1   # P = processi in parallelo
mkdir -p "$DATI/audio_degradato"
for f in "$DATI"/audio/*_24k.wav "$DATI"/audio/*_fram*.wav; do [ -f "$f" ] || continue; b=$(basename "$f" .wav); case $b in *_24k) o="$DATI/audio_degradato/${b}_$C.wav";; *) o="$DATI/audio_degradato/${b%%_fram*}_${C}_fram${b#*_fram}.wav";; esac; [ -f "$o" ] || printf '%s\0%s\0' "$f" "$o"; done |
  xargs -0 -r -n 2 -P "${P:-4}" sh -c 'python3 "$0/degrada.py" "$2" "$3" --cond "$1"' "$QUI" "$C"
