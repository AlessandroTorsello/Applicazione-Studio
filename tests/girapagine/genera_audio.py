#!/usr/bin/env python3
"""Audio sintetico per provare il gira pagine (tests/girapagine_motore.js e tests/v520.js).

Un «brano» di pianoforte generato a caso ma riproducibile, con tessiture da virtuoso (arpeggi veloci su più ottave,
accordi ribattuti, ottave, trilli, melodia accompagnata, pedale) e una ripresa letterale (come una ripresa di sonata),
reso con fluidsynth in più versioni: riferimento e esecuzioni «dal vivo» con rubato, altro pianoforte (altro soundfont),
rumore, note sbagliate, pause, partenza da metà, salto indietro.
Uso: python3 tests/girapagine/genera_audio.py <cartella di uscita>   (servono fluidsynth, i soundfont FluidR3_GM e TimGM6mb,
pretty_midi, numpy, scipy). Scrive anche pagine.json con l'inizio di ogni pagina in secondi per ogni versione."""
import json, os, subprocess, sys, tempfile
import numpy as np, pretty_midi
from scipy.io import wavfile

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
SR = 22050
SF_DIR = os.environ.get('SF2_DIR', '/usr/share/sounds/sf2')   # su Windows: la cartella dei soundfont
SF = {'fluid': SF_DIR + '/FluidR3_GM.sf2', 'tim': SF_DIR + '/TimGM6mb.sf2'}
rng = np.random.default_rng(7)
BEAT = 0.5          # secondi per beat a tempo 1 (♩ = 120), 4 beat per battuta
BAR = 4

# --- il brano: eventi (beat, durata in beat, nota, velocity) battuta per battuta ---
SCALE = [0, 2, 4, 5, 7, 9, 11]
def accordo(rad, minore=False):
    return [rad, rad + (3 if minore else 4), rad + 7]
PROGR = [(48, False), (53, False), (55, False), (45, True), (50, True), (52, True), (43, False), (57, True),
         (49, False), (54, True), (56, False), (47, True)]

def battuta(tipo, rad, minore, b0):
    ev = []
    ch = accordo(rad, minore)
    if tipo == 'arpeggi':      # sestine su quattro ottave
        notes = [n + 12 * o for o in range(0, 4) for n in ch]
        seq = notes + notes[::-1][1:-1]
        for k in range(24):
            ev.append((b0 + k / 6, 1 / 6, seq[k % len(seq)] + 12, 70 + int(20 * np.sin(k / 4))))
        ev.append((b0, 4, rad - 12, 80))
    elif tipo == 'ribattuti':  # accordi ribattuti in crome, basso in ottave
        for k in range(8):
            for n in ch: ev.append((b0 + k / 2, 0.45, n + 24, 95))
            ev.append((b0 + k / 2, 0.45, rad - 12 + (12 if k % 2 else 0), 90))
    elif tipo == 'ottave':     # scala in ottave alle due mani
        base = rad + 12
        for k in range(16):
            n = base + SCALE[k % 7] + 12 * (k // 7)
            ev += [(b0 + k / 4, 0.25, n, 100), (b0 + k / 4, 0.25, n + 12, 100), (b0 + k / 4, 0.25, n - 24, 95)]
    elif tipo == 'trillo':     # trillo nella destra, accordi lenti nella sinistra
        top = ch[2] + 24
        for k in range(32): ev.append((b0 + k / 8, 1 / 8, top + (2 if k % 2 else 0), 65))
        for k in range(2):
            for n in ch: ev.append((b0 + 2 * k, 2, n - 12, 60))
    else:                      # melodia accompagnata (Alberti)
        mel = [ch[2] + 24, ch[1] + 24, ch[0] + 24 + 12, ch[2] + 24 + 2]
        for k, n in enumerate(mel): ev.append((b0 + k, 1, n, 85))
        alb = [ch[0], ch[2], ch[1], ch[2]]
        for k in range(16): ev.append((b0 + k / 4, 0.25, alb[k % 4], 55))
    return ev

TIPI = ['melodia', 'arpeggi', 'ribattuti', 'ottave', 'trillo']
# sezioni: A (8 bb.) B (8) C (8) D (8) A' (= A, ripresa letterale) E (8) F (8) coda (4)
sez = {}
for nome, seme in [('A', 1), ('B', 2), ('C', 3), ('D', 4), ('E', 5), ('F', 6), ('coda', 8)]:
    r = np.random.default_rng(seme)
    nb = 4 if nome == 'coda' else 8
    sez[nome] = [(TIPI[r.integers(len(TIPI))], *PROGR[r.integers(len(PROGR))]) for _ in range(nb)]
FORMA = ['A', 'B', 'C', 'D', 'A', 'E', 'F', 'coda']
BATTUTE = [b for s in FORMA for b in sez[s]]
NB = len(BATTUTE)                         # 52 battute
PAGINE = [0, 8, 16, 24, 32, 40, 48]        # battuta d'inizio di ogni pagina (7 pagine)

def eventi():
    ev = []
    for i, (t, rad, mi) in enumerate(BATTUTE): ev += battuta(t, rad, mi, i * BAR)
    return ev

def tempo_map(kind, nbeats):
    """Restituisce secondi per beat a ogni beat (lista) per una versione."""
    b = np.arange(nbeats)
    if kind == 'rif':
        return np.full(nbeats, BEAT)
    if kind == 'rubato':      # tra 0,85 e 1,15 del tempo, onde lente + ritardando a fine frase
        f = 1 + 0.12 * np.sin(b / 9) + 0.05 * np.sin(b / 2.3 + 1)
        f += 0.25 * ((b % 32) > 28)
        return BEAT * f
    if kind == 'lento':       # studio lento: 0,6 del tempo
        return np.full(nbeats, BEAT / 0.6)
    if kind == 'veloce':
        return np.full(nbeats, BEAT / 1.25)
    if kind.startswith('x'):  # 5.2.1: tempo costante a un fattore qualsiasi del tempo scritto (x0.35 = molto lento)
        return np.full(nbeats, BEAT / float(kind[1:]))
    if kind == 'accel':       # 5.2.1: da metà del tempo al doppio e di nuovo giù, in modo continuo
        f = 0.5 + 1.5 * (0.5 - 0.5 * np.cos(2 * np.pi * b / max(1, nbeats - 1)))
        return BEAT / f
    raise ValueError(kind)

def rendi(nome, kind, sf, rumore_db=None, sbagliate=0.0, pause=(), da_battuta=0, ripeti=None, vel_jit=8, gain=0.6):
    """ripeti=(a, b): dopo la battuta b torna alla battuta a (salto indietro, o avanti se a > b) e prosegue."""
    ordine = list(range(da_battuta, NB))
    if ripeti:
        a, bb = ripeti; k = ordine.index(bb)
        ordine = ordine[:k + 1] + list(range(a, NB))
    ev_bar = {i: battuta(*BATTUTE[i], 0) for i in range(NB)}
    spb = tempo_map(kind, len(ordine) * BAR + 8)
    beat_t = np.concatenate([[0], np.cumsum(spb)])
    t_of = lambda x: np.interp(x, np.arange(len(beat_t)), beat_t)
    pm = pretty_midi.PrettyMIDI(); ins = pretty_midi.Instrument(0)
    inizio_bar = []; extra = 0.0; pausa_dopo = dict(pause)
    lead = 1.0
    r = np.random.default_rng(abs(hash(nome)) % 2**32)
    for pos, i in enumerate(ordine):
        b0 = pos * BAR
        inizio_bar.append((i, lead + extra + t_of(b0)))
        for (bt, du, n, v) in ev_bar[i]:
            if sbagliate and r.random() < sbagliate: n += int(r.choice([-1, 1, 2]))
            s = lead + extra + t_of(b0 + bt) + r.normal(0, 0.008)
            e = lead + extra + t_of(b0 + bt + du)
            ins.notes.append(pretty_midi.Note(int(np.clip(v + r.normal(0, vel_jit), 20, 127)), int(n), max(0, s), max(s + 0.05, e)))
        # pedale: giù a inizio battuta, su poco prima della seguente
        ins.control_changes.append(pretty_midi.ControlChange(64, 100, lead + extra + t_of(b0) + 0.02))
        ins.control_changes.append(pretty_midi.ControlChange(64, 0, lead + extra + t_of(b0 + BAR) - 0.03))
        if i in pausa_dopo and pos < len(ordine) - 1: extra += pausa_dopo[i]
    pm.instruments.append(ins)
    tmp = tempfile.mkdtemp(); mid = os.path.join(tmp, 'x.mid'); wav = os.path.join(tmp, 'x.wav')
    pm.write(mid)
    subprocess.run(['fluidsynth', '-ni', '-g', str(gain), '-r', str(SR), '-F', wav, SF[sf], mid], check=True, capture_output=True)
    sr, x = wavfile.read(wav); x = x.astype(np.float32) / 32768
    if x.ndim > 1: x = x.mean(axis=1)
    if rumore_db is not None:
        x = x + (10 ** (rumore_db / 20)) * rng.normal(0, 1, len(x)).astype(np.float32)
    x = np.clip(x, -1, 1)
    wavfile.write(os.path.join(OUT, nome + '.wav'), sr, (x * 32767).astype(np.int16))
    # inizio di ogni pagina (in ordine di esecuzione): prima volta che si suona la battuta d'inizio pagina
    pagine = []
    for (i, t) in inizio_bar:
        if i in PAGINE: pagine.append({'pagina': PAGINE.index(i), 't': round(float(t), 3)})
    return {'durata': round(len(x) / sr, 2), 'pagine': pagine, 'battute': [[int(i), round(float(t), 3)] for (i, t) in inizio_bar]}

info = {'battute': NB, 'pagine_battuta': PAGINE, 'versioni': {}}
V = info['versioni']
V['rif'] = rendi('rif', 'rif', 'fluid', vel_jit=4)
V['rubato'] = rendi('rubato', 'rubato', 'tim', rumore_db=-40, sbagliate=0.02)
V['lento'] = rendi('lento', 'lento', 'fluid', rumore_db=-45, pause=[(13, 4.0), (30, 2.5)])
V['veloce'] = rendi('veloce', 'veloce', 'tim', rumore_db=-40)
V['da_meta'] = rendi('da_meta', 'rubato', 'fluid', da_battuta=24, rumore_db=-40)
V['salto'] = rendi('salto', 'rif', 'tim', ripeti=(8, 21), rumore_db=-40)
V['sporco'] = rendi('sporco', 'rubato', 'tim', rumore_db=-28, sbagliate=0.06, vel_jit=15)
# 5.2.1: tempo molto diverso da quello scritto, e attacchi da punti qualsiasi senza dire dove
V['x035'] = rendi('x035', 'x0.35', 'tim', rumore_db=-40)
V['x05'] = rendi('x05', 'x0.5', 'fluid', rumore_db=-40)
V['x16'] = rendi('x16', 'x1.6', 'fluid', rumore_db=-40)
V['x20'] = rendi('x20', 'x2.0', 'tim', rumore_db=-40)
V['accel'] = rendi('accel', 'accel', 'tim', rumore_db=-40)
V['da_b13'] = rendi('da_b13', 'x0.6', 'tim', da_battuta=13, rumore_db=-40)
V['da_b37'] = rendi('da_b37', 'rubato', 'fluid', da_battuta=37, rumore_db=-40)
V['da_b50'] = rendi('da_b50', 'x1.4', 'tim', da_battuta=50, rumore_db=-40)
V['salto_av'] = rendi('salto_av', 'x0.7', 'fluid', ripeti=(44, 20), rumore_db=-40)
json.dump(info, open(os.path.join(OUT, 'pagine.json'), 'w'), indent=1)
print(json.dumps({k: v['durata'] for k, v in V.items()}))

# --- la partitura in MusicXML (per il riferimento costruito dalle note), anche in una versione «da OMR» con errori ---
STEPS = [('C', 0), ('C', 1), ('D', 0), ('E', -1), ('E', 0), ('F', 0), ('F', 1), ('G', 0), ('A', -1), ('A', 0), ('B', -1), ('B', 0)]
DIV = 24

def musicxml(errori=0.0, seme=3):
    r = np.random.default_rng(seme)
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">']
    for i, b in enumerate(BATTUTE):
        ev = sorted(battuta(*b, 0), key=lambda e: (e[0], -e[2]))
        if errori:
            ev = [e for e in ev if r.random() > errori]                      # note perse
            ev = [(e[0], e[1], e[2] + (int(r.choice([-1, 1, 12, -12])) if r.random() < errori else 0), e[3]) for e in ev]   # note sbagliate
        out.append(f'<measure number="{i + 1}">')
        if i in PAGINE and i > 0: out.append('<print new-page="yes"/>')
        if i == 0: out.append(f'<attributes><divisions>{DIV}</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>')
        # voci: ogni nota (o accordo, stesso inizio e durata) nella prima voce libera
        voci = []
        for e in ev:
            s, d = round(e[0] * DIV), max(1, round(e[1] * DIV))
            for v in voci:
                if v[-1][0] == s and v[-1][1] == d: v[-1][2].append(e[2]); break
                if v[-1][0] + v[-1][1] <= s: v.append([s, d, [e[2]]]); break
            else: voci.append([[s, d, [e[2]]]])
        for vi, v in enumerate(voci):
            cur = 0
            for (s, d, ps) in v:
                if s > cur: out.append(f'<forward><duration>{s - cur}</duration></forward>')
                for k, p in enumerate(ps):
                    st, al = STEPS[p % 12]
                    out.append('<note>' + ('<chord/>' if k else '') + f'<pitch><step>{st}</step>' + (f'<alter>{al}</alter>' if al else '') + f'<octave>{p // 12 - 1}</octave></pitch><duration>{d}</duration><voice>{vi + 1}</voice></note>')
                cur = s + d
            if vi < len(voci) - 1: out.append(f'<backup><duration>{cur}</duration></backup>')
        out.append('</measure>')
    out.append('</part></score-partwise>')
    return '\n'.join(out)

open(os.path.join(OUT, 'partitura.musicxml'), 'w').write(musicxml())
open(os.path.join(OUT, 'partitura_omr.musicxml'), 'w').write(musicxml(errori=0.12))

# --- versione corta per la prova dell'app con il microfono finto (tests/v520.js): 12 battute, una pagina ogni 4 ---
NB_INTERO, PAG_INTERO = NB, PAGINE
BATTUTE = BATTUTE[:12]; NB = 12; PAGINE = [0, 4, 8]
info['corto'] = rendi('corto', 'rubato', 'tim', rumore_db=-45)
open(os.path.join(OUT, 'corto.musicxml'), 'w').write(musicxml())
json.dump(info, open(os.path.join(OUT, 'pagine.json'), 'w'), indent=1)
