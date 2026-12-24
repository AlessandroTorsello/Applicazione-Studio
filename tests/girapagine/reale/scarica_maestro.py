#!/usr/bin/env python3
"""Scarica dal pacchetto MAESTRO v3 (registrazioni vere di Yamaha Disklavier, con MIDI allineato al campione) solo i file
che servono al banco di prova del gira pagine, con richieste HTTP a intervalli (remotezip), senza scaricare i 101 GB.
L'audio viene ridotto a mono 24 kHz 16 bit: con l'estrattore dell'app (N=2048 sotto 32 kHz) dà esattamente gli stessi
bin (11,72 Hz) e lo stesso passo (42,7 ms) di un telefono a 48 kHz con N=4096 (verificato in banco.js, voce «sr»).
Uso: python3 scarica_maestro.py <cartella>   (legge corpus.json accanto a questo file)
Dipendenze: pip install remotezip numpy scipy soundfile"""
import json, os, sys, io
import numpy as np
from remotezip import RemoteZip
import soundfile as sf
from scipy.signal import resample_poly

URL = 'https://storage.googleapis.com/magentadata/datasets/maestro/v3.0.0/maestro-v3.0.0.zip'
QUI = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/gp/audio'
os.makedirs(out, exist_ok=True)
corpus = json.load(open(os.path.join(QUI, 'corpus.json')))
solo = set(sys.argv[2:])
z = RemoteZip(URL)
fatti = set()
for voce in corpus['esecuzioni']:
    if solo and voce['nome'] not in solo: continue
    a = voce['audio']
    if a in fatti: continue
    fatti.add(a)
    dest = os.path.join(out, os.path.basename(a).replace('.wav', '_24k.wav'))
    if os.path.exists(dest):
        print('già presente', dest); continue
    print('scarico', a, flush=True)
    data = z.read('maestro-v3.0.0/' + a)
    x, sr = sf.read(io.BytesIO(data), dtype='float32')
    del data
    if x.ndim > 1: x = x.mean(axis=1)
    g = np.gcd(int(sr), 24000)
    y = resample_poly(x, 24000 // g, int(sr) // g).astype(np.float32)
    sf.write(dest, y, 24000, subtype='PCM_16')
    print('  ->', dest, f'{len(y)/24000:.0f} s', flush=True)
