#!/usr/bin/env python3
"""Scarica audio (mono 24 kHz) e MIDI delle esecuzioni in elenco.json. Uso: python3 -I scarica.py <elenco.json> <maestro-midi.zip> <uscita>"""
import io, json, os, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from remotezip import RemoteZip
from scipy.signal import resample_poly
URL = 'https://storage.googleapis.com/magentadata/datasets/maestro/v3.0.0/maestro-v3.0.0.zip'
el = json.load(open(sys.argv[1])); mz = zipfile.ZipFile(sys.argv[2]); out = sys.argv[3]
os.makedirs(out + '/audio', exist_ok=True); os.makedirs(out + '/midi', exist_ok=True)
def uno(e):
    b = os.path.basename(e['audio_filename'])[:-4]
    open(f'{out}/midi/{b}.midi', 'wb').write(mz.read('maestro-v3.0.0/' + e['midi_filename']))
    d = f'{out}/audio/{b}_24k.wav'
    if os.path.exists(d): return
    for prova in range(3):
        try:
            data = RemoteZip(URL).read('maestro-v3.0.0/' + e['audio_filename']); break
        except Exception as ex: print('riprovo', b, ex, flush=True)
    else: print('PERSO', b, flush=True); return
    x, sr = sf.read(io.BytesIO(data), dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    g = int(np.gcd(int(sr), 24000))
    sf.write(d + '.tmp.wav', resample_poly(x, 24000 // g, int(sr) // g).astype(np.float32), 24000, subtype='PCM_16'); os.rename(d + '.tmp.wav', d)
    print('ok', b, flush=True)
with ThreadPoolExecutor(2) as ex: list(ex.map(uno, el))
