#!/usr/bin/env python3
"""Porta l'audio MAESTRO (sala da concerto, microfoni da studio) a quello che sente un telefono o un tablet appoggiato sul
leggio del pianoforte in una stanza. Tutto sintetico e riproducibile (seme fisso): NON sostituisce una registrazione vera
dal telefono di Alessandro (vedi DIAGNOSI § C).
Catene (--cond):
  stanza     riverbero di stanza RT60 0,8 s (risposta all'impulso sintetica a tre bande, prime riflessioni), rapporto
             diretto/riverbero +6 dB (telefono a 40-60 cm dalla tavola armonica), passa-alto 150 Hz e passa-basso 7 kHz
             (microfono MEMS e filtri di Android), ventola/strada (rumore rosa+marrone) a 40 dB sotto il pianoforte,
             livello -32 dBFS efficace (microfono senza AGC).
  sala       come stanza ma RT60 1,2 s, diretto/riverbero 0 dB, rumore a 35 dB sotto (aula di conservatorio, più lontano).
  agc        stanza + controllo automatico del guadagno (se Android/Samsung ignorasse autoGainControl:false): obiettivo
             -20 dBFS, attacco 10 ms, rilascio 0,5 s, guadagno massimo +30 dB (alza il rumore nelle pause, comprime).
  digitale   pianoforte digitale dagli altoparlanti: --wav deve essere il MIDI reso con un piano campionato (rendi_midi.sh);
             altoparlanti 80 Hz-10 kHz con risonanza a 200 Hz, stanza RT60 0,6 s, diretto/riverbero +3 dB.
  fruscio    stanza con il rumore a 22 dB sotto (circa -54 dBFS: microfono di telefono rumoroso, ventola, finestra aperta).
  rumore     solo rumore forte (25 dB sotto) e passa-alto, senza riverbero.
Uso: python3 degrada.py <ingresso_24k.wav> <uscita.wav> --cond stanza [--seme 1]"""
import sys, argparse
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, oaconvolve

ap = argparse.ArgumentParser()
ap.add_argument('inp'); ap.add_argument('out')
ap.add_argument('--cond', default='stanza'); ap.add_argument('--seme', type=int, default=1)
ap.add_argument('--t0', type=float, default=None); ap.add_argument('--t1', type=float, default=None)
a = ap.parse_args()
x, sr = sf.read(a.inp, dtype='float32')
if a.t0 is not None:
    x = x[int(a.t0 * sr): int(a.t1 * sr) if a.t1 else None]
rng = np.random.default_rng(a.seme)

C = {
    'stanza':   dict(rt60=0.8, drr=6, hp=150, lp=7000, snr=40, livello=-32, agc=False),
    'sala':     dict(rt60=1.2, drr=0, hp=150, lp=7000, snr=35, livello=-32, agc=False),
    'agc':      dict(rt60=0.8, drr=6, hp=150, lp=7000, snr=40, livello=-32, agc=True),
    'digitale': dict(rt60=0.6, drr=3, hp=80, lp=10000, snr=40, livello=-30, agc=False, altoparlanti=True),
    'fruscio':  dict(rt60=0.8, drr=6, hp=150, lp=7000, snr=22, livello=-32, agc=False),
    'rumore':   dict(rt60=0.0, drr=99, hp=150, lp=7000, snr=25, livello=-32, agc=False),
}[a.cond]


def rir(rt60, sr):
    n = int(sr * rt60 * 1.2)
    t = np.arange(n) / sr
    h = np.zeros(n, np.float32)
    # tre bande con decadimento diverso (bassi più lunghi, acuti più corti)
    for (lo, hi, k) in [(None, 300, 1.25), (300, 3000, 1.0), (3000, None, 0.6)]:
        z = rng.standard_normal(n).astype(np.float32)
        if lo and hi: sos = butter(2, [lo, hi], 'band', fs=sr, output='sos')
        elif hi: sos = butter(2, hi, 'low', fs=sr, output='sos')
        else: sos = butter(2, lo, 'high', fs=sr, output='sos')
        z = sosfilt(sos, z)
        h += z * np.exp(-6.91 * t / (rt60 * k))
    h[: int(0.005 * sr)] = 0          # il riverbero arriva dopo 5 ms
    # prime riflessioni (pavimento, pareti, coperchio)
    for d, g in [(0.004, 0.5), (0.009, 0.35), (0.015, 0.3), (0.023, 0.25), (0.031, 0.2)]:
        h[int(d * sr)] += g * (1 if rng.random() > 0.3 else -1)
    return h


def rms(v):
    return float(np.sqrt(np.mean(v.astype(np.float64) ** 2)) + 1e-12)


y = x.astype(np.float32)
if C.get('altoparlanti'):
    sos = butter(2, [80, 10000], 'band', fs=sr, output='sos'); y = sosfilt(sos, y)
    # risonanza del mobile a 200 Hz (+6 dB circa)
    sos = butter(2, [170, 240], 'band', fs=sr, output='sos'); y = y + 1.0 * sosfilt(sos, y)
if C['rt60'] > 0:
    h = rir(C['rt60'], sr)
    rev = oaconvolve(y, h)[: len(y)].astype(np.float32)   # a blocchi: su un'ora di audio la FFT intera chiede 6 GB
    # rapporto diretto/riverbero in energia
    g = rms(y) / rms(rev) * 10 ** (-C['drr'] / 20)
    y = y + g * rev
sos = butter(2, C['hp'], 'high', fs=sr, output='sos'); y = sosfilt(sos, y)
sos = butter(2, C['lp'], 'low', fs=sr, output='sos'); y = sosfilt(sos, y)
# livello: efficace dei passaggi suonati (fotogrammi sopra -50 dB rispetto al massimo)
fr = y[: len(y) // 2048 * 2048].reshape(-1, 2048)
e = np.sqrt((fr.astype(np.float64) ** 2).mean(1)) + 1e-12
att = e[e > e.max() * 10 ** (-50 / 20)]
liv = float(np.sqrt(np.mean(att ** 2)))
y = y * (10 ** (C['livello'] / 20) / liv)
# rumore di fondo: rosa (ventola) + marrone (traffico), stazionario
n = len(y)
w = rng.standard_normal(n).astype(np.float32)
W = np.fft.rfft(w).astype(np.complex64); f = np.fft.rfftfreq(n, 1 / sr).astype(np.float32); f[0] = 1; del w
rosa = np.fft.irfft(W / np.sqrt(f), n).astype(np.float32); marrone = np.fft.irfft(W / f, n).astype(np.float32); del W, f
rum = rosa / rms(rosa) + 0.7 * marrone / rms(marrone)
sos = butter(2, C['hp'], 'high', fs=sr, output='sos'); rum = sosfilt(sos, rum)
rum = rum / rms(rum) * 10 ** ((C['livello'] - C['snr']) / 20)
y = y + rum.astype(np.float32)
if C['agc']:
    # AGC semplice a inviluppo efficace
    env = np.empty(n, np.float32); a_at = np.exp(-1 / (0.01 * sr)); a_rel = np.exp(-1 / (0.5 * sr))
    p = 1e-4; y2 = y * y
    for i in range(0, n, 64):
        v = float(y2[i:i + 64].mean())
        p = a_at * p + (1 - a_at) * v if v > p else a_rel * p + (1 - a_rel) * v
        env[i:i + 64] = p
    gdb = np.clip(-20 - 10 * np.log10(env + 1e-12), -20, 30)
    y = y * (10 ** (gdb / 20)).astype(np.float32)
y = np.clip(y, -1, 1)
sf.write(a.out, y, sr, subtype='PCM_16')
print(a.out, f'{len(y)/sr:.0f} s', a.cond)
