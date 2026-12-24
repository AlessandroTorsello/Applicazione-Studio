#!/usr/bin/env python3
"""Verità a terra per il banco di prova del gira pagine: allinea le note della partitura del catalogo (note.js, dall'OMR,
in semiminime, ripetizioni NON espanse) al MIDI dell'esecuzione MAESTRO (note vere, al campione con l'audio).
Allineamento simbolico offline (non in linea, vede tutto il brano): DTW su chroma di attacchi e di note tenute, con
- inizio e fine liberi nell'esecuzione (un file MAESTRO può contenere più brani),
- salti nella partitura con penalità (ripetizioni suonate due volte: ritornelli della op. 111, dell'Arietta, ecc.).
Uscita: per ogni fotogramma di 0,1 s dell'esecuzione la posizione in semiminime della partitura del catalogo (-1 fuori dal
brano) e l'inizio di ogni battuta del catalogo (anche più volte, se ripetuta).
Uso come modulo: allinea(note_partitura, misure, note_midi) ; come script: vedi prepara.py."""
import numpy as np
from numba import njit

FPS = 10.0


def feat_perf(notes, T):
    """notes: array (n,3) [inizio s, fine s, midi]. Restituisce (T, 24): chroma degli attacchi (±0,15 s) e delle note tenute."""
    F = np.zeros((T, 24), np.float32)
    for on, off, p in notes:
        pc = int(p) % 12
        a = int(round(on * FPS))
        w = 1.0
        for k in range(max(0, a - 1), min(T, a + 2)):
            F[k, pc] += w * (1.0 if k == a else 0.5)
        b = min(T, int(round(off * FPS)) + 1)
        for k in range(max(0, a), b):
            F[k, 12 + pc] += 0.5 * np.exp(-(k - a) / FPS / 1.5)
    return F


def feat_score(notes_q, qpf, S):
    """notes_q: (n,3) [inizio q, durata q, midi]; qpf = semiminime per fotogramma."""
    F = np.zeros((S, 24), np.float32)
    for on, du, p in notes_q:
        pc = int(p) % 12
        a = int(round(on / qpf))
        for k in range(max(0, a - 1), min(S, a + 2)):
            F[k, pc] += (1.0 if k == a else 0.5)
        b = min(S, int(round((on + du) / qpf)) + 1)
        for k in range(max(0, a), b):
            F[k, 12 + pc] += 0.5 * np.exp(-(k - a) / FPS / 1.5)
    return F


def norm(F):
    n = np.linalg.norm(F, axis=1, keepdims=True)
    return F / np.maximum(n, 1e-6), (n[:, 0] > 1e-6)


@njit(cache=True)
def jdtw(C, jumpok, P, delta, margine, premio):
    """C: (T,S) costi. Passi: (1,1) c ; (1,0) c+delta (partitura ferma) ; (0,1) c+delta (esecuzione ferma);
    salto all'indietro (ripetizione) da una cella k >= j+margine del fotogramma precedente verso un inizio di battuta j
    (jumpok) con penalità P. Inizio libero nell'esecuzione (j=0 a qualsiasi t), fine libera (min su t di D[t,S-1])."""
    T, S = C.shape
    D = np.empty((T, S), np.float32)
    B = np.zeros((T, S), np.uint8)
    J = np.zeros((T, S), np.int32)
    sm = np.empty(S + 1, np.float32)
    sa = np.empty(S + 1, np.int64)
    for t in range(T):
        if t > 0:
            sm[S] = np.float32(1e30); sa[S] = S - 1
            for k in range(S - 1, -1, -1):
                if D[t - 1, k] < sm[k + 1]:
                    sm[k] = D[t - 1, k]; sa[k] = k
                else:
                    sm[k] = sm[k + 1]; sa[k] = sa[k + 1]
        for j in range(S):
            c = C[t, j] - premio
            cv = C[t, j] + delta
            if t == 0:
                if j == 0:
                    D[t, j] = c; B[t, j] = 4
                else:
                    D[t, j] = D[t, j - 1] + cv; B[t, j] = 2
                continue
            best = D[t - 1, j] + c + delta; bb = 1
            if j > 0:
                v = D[t - 1, j - 1] + c
                if v < best:
                    best = v; bb = 0
                v = D[t, j - 1] + cv
                if v < best:
                    best = v; bb = 2
            else:
                if c < best:
                    best = c; bb = 4
            if jumpok[j] and j + margine < S:
                v = sm[j + margine] + c + P
                if v < best:
                    best = v; bb = 3; J[t, j] = sa[j + margine]
            D[t, j] = best; B[t, j] = bb
    return D, B, J


def allinea(score_notes, misure, fine, perf_notes, t0=None, t1=None, P=None, delta=0.15, premio=0.35):
    """score_notes (n,3) [q, durq, midi] ; misure: inizio di ogni battuta (q) ; perf_notes (m,3) [on s, off s, midi].
    Restituisce dict: pos_q (T,) posizione in semiminime per fotogramma (-1 fuori), t_fine, t_inizio, costo medio."""
    perf = np.asarray(perf_notes, float)
    if t0 is not None:
        perf = perf[(perf[:, 0] >= t0) & (perf[:, 0] < (t1 if t1 is not None else 1e9))]
    T = int(np.ceil(perf[:, 1].max() * FPS)) + 2
    sn = np.asarray(score_notes, float)
    # stima del tempo (semiminime al secondo) dalla densità di note
    dur_perf = perf[:, 0].max() - perf[:, 0].min()
    qps = (len(perf) / max(1.0, dur_perf)) / (len(sn) / fine)
    qps = float(np.clip(qps, 0.05, 20))
    qpf = qps / FPS
    S = int(np.ceil(fine / qpf)) + 1
    Fp, okp = norm(feat_perf(perf, T))
    Fs, oks = norm(feat_score(sn, qpf, S))
    C = 1.0 - Fp @ Fs.T
    # silenzio contro note: 1 ; silenzio contro silenzio: neutro (vedi sotto)
    C[~okp, :] = 1.0
    C[:, ~oks] = 1.0
    C[np.ix_(~okp, ~oks)] = premio     # neutro: le pause non attirano il percorso
    C = C.astype(np.float32)
    jumpok = np.zeros(S, np.bool_)
    for q in misure:
        j = int(round(q / qpf))
        if 0 <= j < S: jumpok[j] = True
    if P is None: P = 40.0          # circa 4 s di musica che non combacia affatto
    D, B, J = jdtw(C, jumpok, np.float32(P), np.float32(delta), int(round(4 * FPS)), np.float32(premio))
    tend = int(np.argmin(D[:, S - 1]))
    # indietro
    pos = np.full(T, -1.0)
    t, j = tend, S - 1
    path = []
    while True:
        path.append((t, j))
        b = B[t, j]
        if b == 4: break
        if b == 0: t -= 1; j -= 1
        elif b == 1: t -= 1
        elif b == 2: j -= 1
        elif b == 3: j = J[t, j]; t -= 1
        if t < 0 or j < 0: break
    path.reverse()
    for (t, j) in path:
        if pos[t] < 0: pos[t] = j * qpf
    tstart = path[0][0]
    costo = float(np.mean([C[t, j] for t, j in path]))
    # inizi di battuta (anche ripetuti)
    return {'pos_q': pos, 't_inizio': tstart / FPS, 't_fine': tend / FPS, 'qps': qps, 'costo': costo, 'fps': FPS,
            'salti': [(path[i][0] / FPS, path[i - 1][1] * qpf, path[i][1] * qpf) for i in range(1, len(path)) if path[i][1] < path[i - 1][1] - 1 or path[i][1] > path[i - 1][1] + 2]}
