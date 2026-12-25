#!/usr/bin/env python3
"""Studio LENTO con errori su pianoforte DIGITALE: prende il MIDI vero di MAESTRO (dinamica, pedale e agogica del pianista),
lo rallenta (×0,4-0,7), sbaglia note (3% spostate di 1-2 semitoni, 2% saltate, 2% aggiunte, attacchi imprecisi di ±25 ms),
lo rende con fluidsynth (FluidR3 GM, pianoforte campionato) e passa per degrada.py --cond digitale (altoparlanti + stanza).
Scrive <dati>/audio_degradato/<caso>_<cond>.wav e <dati>/verita/<caso>_<cond>.json (letti da prova.js --audio <cond>).
Uso: python3 rendi_lento.py <dati> <cond: lento|normale|destra|sinistra> <casi...>   (normale = stessa catena senza rallentare e senza errori;
destra = come lento, ma solo le note da Do4 in su: circa la mano destra da sola; sinistra = le note sotto)"""
import json, os, subprocess, sys, zlib
import numpy as np, pretty_midi
QUI = os.path.dirname(os.path.abspath(__file__)); D, COND = sys.argv[1:3]
corpus = {e['nome']: e for e in json.load(open(QUI + '/corpus.json'))['esecuzioni']}
SF = next(p for p in ['/usr/share/sounds/sf2/FluidR3_GM.sf2', '/usr/share/sounds/sf2/default-GM.sf2'] if os.path.exists(p))
for nome in sys.argv[3:]:
    e = corpus[nome]; V = json.load(open(f'{D}/verita/{nome}.json')); r = np.random.default_rng(zlib.crc32(nome.encode()))
    v = float(r.uniform(0.4, 0.7)) if COND != 'normale' else 1.0
    dur = min(V['t_fine'] - V['t_inizio'], 200 if COND != 'normale' else 1e9); a = V['t_inizio'] + (V['t_fine'] - V['t_inizio'] - dur) * r.uniform(0.1, 0.8); b = a + dur
    m = pretty_midi.PrettyMIDI(f"{D}/midi/{os.path.basename(e['audio'])[:-4]}.midi"); o = pretty_midi.PrettyMIDI(); i = pretty_midi.Instrument(0); T = lambda t: (t - a) / v + 0.5
    err = 1 if COND != 'normale' else 0
    for n in (n for x in m.instruments for n in x.notes):
        if n.start < a or n.start > b or r.random() < 0.02 * err or (COND == 'destra' and n.pitch < 60) or (COND == 'sinistra' and n.pitch >= 60): continue
        s, f, p = T(n.start) + err * r.uniform(-.025, .025), T(n.end), n.pitch
        if r.random() < 0.03 * err: p += int(r.choice([-2, -1, 1, 2]))
        i.notes.append(pretty_midi.Note(n.velocity, p, max(0, s), max(s + 0.05, f)))
        if r.random() < 0.02 * err: i.notes.append(pretty_midi.Note(max(20, n.velocity - 15), p + int(r.choice([-2, -1, 1, 2, 3, 12])), max(0, s + 0.05), s + 0.35))
    i.control_changes = [pretty_midi.ControlChange(c.number, c.value, T(c.time)) for x in m.instruments for c in x.control_changes if a <= c.time <= b]
    o.instruments.append(i); t = f'/tmp/rl_{os.getpid()}'; o.write(t + '.mid')
    subprocess.run(['fluidsynth', '-ni', '-g', '0.6', '-r', '24000', '-F', t + '.wav', SF, t + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t + '.wav', '-ac', '1', '-ar', '24000', t + '_m.wav'], check=True)
    out = f'{D}/audio_degradato/{nome}_{COND}.wav'; subprocess.run([sys.executable, QUI + '/degrada.py', t + '_m.wav', out, '--cond', 'digitale'], check=True)
    F = V['fps']; n = int(((b - a) / v + 3) * F); idx = np.round(((np.arange(n) / F - 0.5) * v + a) * F).astype(int); W = dict(nome=nome, brano=e['brano'], fps=F, velocita=v, t_inizio=0.5, t_fine=(b - a) / v + 0.5)
    for k in ('pos_q', 'battuta', 'pagina'): W[k] = [V[k][q] if 0 <= q < len(V[k]) and a <= q / F <= b else -1 for q in idx]
    json.dump(W, open(f'{D}/verita/{nome}_{COND}.json', 'w')); print(nome, COND, f'×{v:.2f}', f'{W["t_fine"]:.0f} s')
    for s in ('.mid', '.wav', '_m.wav'): os.remove(t + s)
