#!/usr/bin/env python3
"""Dati per addestra.py: per ogni esecuzione di <dir>/audio (24 kHz) fa 1 copia pulita e 2 copie degradate A CASO (stanza, equalizzazione,
rumore, AGC, intonazione ±35 cent: parametri estratti a sorte, diversi dalle condizioni fisse di degrada.py), calcola gli spettri con
il codice JS dell'app (spettri.js) e le etichette dal MIDI. Uscita: <dir>/npz/<nome>_<v>.npz  (x uint8 [T,192], on [n,2], att [n,3])
Uso: python3 dati.py <dir> <motore.js>"""
import glob, os, subprocess, sys, zlib
from multiprocessing import Pool
import numpy as np, soundfile as sf, pretty_midi
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
QUI = os.path.dirname(os.path.abspath(__file__)); D, MOT = sys.argv[1:3]
SR = 24000
def rms(v): return float(np.sqrt(np.mean(v.astype(np.float64) ** 2)) + 1e-12)
def degrada(x, r):
    y = x.astype(np.float32)
    if r.random() < 0.85:                                  # stanza
        rt = r.uniform(0.25, 1.4); n = int(SR * rt * 1.1); t = np.arange(n) / SR
        h = np.zeros(n, np.float32)
        for lo, hi, k in [(None, 300, r.uniform(0.9, 1.6)), (300, 3000, 1.0), (3000, None, r.uniform(0.4, 0.8))]:
            z = r.standard_normal(n).astype(np.float32)
            s = butter(2, [lo, hi], 'band', fs=SR, output='sos') if lo and hi else butter(2, hi or lo, 'low' if hi else 'high', fs=SR, output='sos')
            h += sosfilt(s, z) * np.exp(-6.91 * t / (rt * k))
        h[: int(0.004 * SR)] = 0
        for _ in range(6): h[int(r.uniform(0.002, 0.04) * SR)] += r.uniform(-0.6, 0.6)
        rev = fftconvolve(y, h)[: len(y)].astype(np.float32)
        y = y + rms(y) / rms(rev) * 10 ** (-r.uniform(-2, 12) / 20) * rev
    # equalizzazione a caso: tre campane e due pendenze
    for _ in range(3):
        f = np.exp(r.uniform(np.log(100), np.log(5000))); bw = r.uniform(0.3, 1.0)
        s = butter(1, [f * 2 ** (-bw / 2), min(11500, f * 2 ** (bw / 2))], 'band', fs=SR, output='sos')
        y = y + (10 ** (r.uniform(-9, 9) / 20) - 1) * sosfilt(s, y)
    y = sosfilt(butter(r.integers(1, 3), r.uniform(40, 280), 'high', fs=SR, output='sos'), y)
    y = sosfilt(butter(r.integers(1, 3), r.uniform(3500, 11000), 'low', fs=SR, output='sos'), y)
    n = len(y); W = np.fft.rfft(r.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); f[0] = 1
    rum = np.fft.irfft(W / f ** r.uniform(0.2, 1.0), n); rum = sosfilt(butter(2, 60, 'high', fs=SR, output='sos'), rum)
    y = y + (rum / rms(rum) * rms(y) * 10 ** (-r.uniform(18, 50) / 20)).astype(np.float32)
    if r.random() < 0.35:                                  # AGC / compressione
        m = 256; p = np.maximum(1e-9, (y[: n // m * m].reshape(-1, m).astype(np.float64) ** 2).mean(1)); e = np.empty(len(p)); v = p[0]
        rel = np.exp(-m / SR / r.uniform(0.2, 1.5))
        for i, q in enumerate(p): v = max(q, rel * v + (1 - rel) * q); e[i] = v
        g = np.clip(-10 * np.log10(e / e.max()) * r.uniform(0.3, 1.0), 0, 30); g = 10 ** (np.interp(np.arange(n), np.arange(len(p)) * m, g) / 20); y = y * g
    return (y / max(1e-6, np.abs(y).max()) * 10 ** (r.uniform(-30, -1) / 20)).astype(np.float32)
def uno(arg):
    f, v = arg; b = os.path.basename(f)[:-8]; o = f'{D}/npz/{b}_{v}.npz'
    if os.path.exists(o): return
    r = np.random.default_rng(zlib.crc32(f'{b}{v}'.encode()))
    x, sr = sf.read(f, dtype='float32'); k = 1.0
    if v > 0:
        up = int(r.integers(-20, 21)); x = resample_poly(x, 1000 + up, 1000).astype(np.float32); k = (1000 + up) / 1000   # intonazione e tempo ±2% (±35 cent)
        x = degrada(x, r)
    t = f'{D}/npz/tmp_{os.getpid()}'; sf.write(t + '.wav', x, SR, subtype='PCM_16')
    subprocess.run(['node', QUI + '/spettri.js', MOT, t + '.u8', t + '.wav'], check=True)
    X = np.fromfile(t + '.u8', np.uint8).reshape(-1, 192); os.remove(t + '.wav'); os.remove(t + '.u8')
    m = pretty_midi.PrettyMIDI(f'{D}/midi/{b}.midi'); N = [(n.start * k, n.end * k, n.pitch, n.velocity) for i in m.instruments for n in i.notes]
    ped = [(c.time * k, c.value >= 50) for i in m.instruments for c in i.control_changes if c.number == 64]
    np.savez(o, x=X, note=np.array(N, np.float32), ped=np.array(ped, np.float32).reshape(-1, 2))
    print(b[-40:], v, X.shape, flush=True)
if __name__ == '__main__':
    os.makedirs(D + '/npz', exist_ok=True)
    F = sorted(glob.glob(D + '/audio/*_24k.wav'))
    with Pool(4) as p: p.map(uno, [(f, v) for v in range(3) for f in F], chunksize=1)
