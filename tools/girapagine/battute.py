#!/usr/bin/env python3
"""Battute vere sulle pagine del leggio (5.4.0): dice in quale pagina, sistema e punto sta ogni battuta del catalogo.

I numeri di battuta di note.js vengono dalla lettura automatica e non sempre tornano (Arietta: 191 al posto di 177), quelli dei
ritagli (partiture.json) sono stati letti sulla partitura. Qui si mettono insieme: per ogni brano scrive in leggio.json
  bat: { s: [[pagina, alto, basso], ...]            sistemi, in frazioni della pagina
         b: [[sistema, x0, x1, q, fino?], ...] }    una voce per battuta (indice = numero - 1); q = semiminima di note.js in cui comincia;
                                              fino = ultimo sistema, se la battuta ne occupa più d'uno (cadenze)
Nabucco ha due numerazioni: b = Sinfonia, c = Concertato (contato a mano sulle pagine). Nella Sinfonia il catalogo conta una battuta
in più dalla 13 alla 148: la mappa segue la numerazione del catalogo.
Inoltre completa in note.js la posizione (geo) delle battute che non l'avevano: senza, il cursore spariva.
Uso: python3 battute.py <leggio> <ritagli/partiture.json>      (riscrive leggio.json e i note.js)"""
import json, os, sys, glob, bisect
from multiprocessing import Pool
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'partiture'))
import detect

SALTA = {'mephisto': {(13, 0)}}           # sistemi spuri del riconoscimento (pagina, sistema), da 0
# Concertato di Nabucco: battute di ogni sistema, pagina per pagina (dalla nona), contate sulla partitura per canto e pianoforte
CONCERTATO = [[3, 4, 3, 3], [4, 3, 2], [3, 4, 3], [3, 3], [3, 3], [3], [3], [3], [2], [3], [2], [3]]


def candidate(a, s):
    """Stanghette del sistema con soglie via via meno severe, sul sistema intero e sui soli due righi del pianoforte: {quante battute: x}"""
    import numpy as np
    out = {}; sp = s['sp']; h = a.shape[0]
    for righi in (s['staves'], s['staves'][-2:]):
        t, u = int(righi[0][0]), int(righi[-1][1]); band = a[max(0, t):min(h, u + 1)]
        if band.shape[0] < 10: continue
        b2 = band.copy(); b2[:, 1:] |= band[:, :-1]; b2[:, :-1] |= band[:, 1:]; frac = b2.mean(0)
        for thr in (.93, .9, .86, .82, .78, .74):
            xs = np.where(frac > thr)[0]; g = []
            for x in xs:
                if g and x - g[-1][1] <= 2: g[-1][1] = int(x)
                else: g.append([int(x), int(x)])
            m = []
            for q in (q for q in g if q[1] - q[0] <= sp * 0.9 and s['x0'] - sp <= q[0] <= s['x1'] + sp):
                if m and q[0] - m[-1][1] < sp * 1.3: m[-1][1] = q[1]
                else: m.append(q)
            B = [(q[0] + q[1]) / 2 for q in m]
            if not B or B[0] - s['x0'] > 2 * sp: B.insert(0, s['x0'])
            if s['x1'] - B[-1] > 2 * sp: B.append(s['x1'])
            out.setdefault(len(B) - 1, B)
    return out


def sistemi(p):
    im, S = detect.analyse(p); W, H = im.size
    import numpy as np
    g = np.asarray(im); a = g < min(200, detect.otsu(g) + 10)
    return [[(s['staves'][0][0] - 2 * s['sp']) / H, (s['staves'][-1][1] + 2 * s['sp']) / H, s['x0'] / W, s['x1'] / W, {n: [x / W for x in v] for n, v in candidate(a, s).items()}] for s in S]


def leggi(f):
    s = open(f).read(); i = s.index('={', s.index('LEGGIO_NOTE[')) + 1
    return s[:i], json.loads(s[i:].rstrip().rstrip(';'))


CONTA = [0, 0]


def parti(s, n):
    """n battute dentro un sistema: le stanghette trovate se tornano, se no parti uguali"""
    y0, y1, x0, x1, bars = s
    CONTA[n in bars] += 1
    return bars[n] if n in bars else [x0 + (x1 - x0) * j / n for j in range(n + 1)]


def main(leg, rit):
    L = json.load(open(f'{leg}/leggio.json')); R = json.load(open(rit))
    with Pool() as pool:
        for b in L:
            pre, J = leggi(f'{leg}/{b}/note.js'); mis, geo, pag = J['misure'], J['geo'], J['pagine'] + [len(J['misure'])]
            fine = J['fine']; qd = lambda i: mis[i] if i < len(mis) else fine
            det = pool.map(sistemi, sorted(glob.glob(f'{leg}/{b}/p*.webp')))
            det = [[s for k, s in enumerate(S) if (p, k) not in SALTA.get(b, set())] for p, S in enumerate(det)]
            # sistemi con le loro battute vere: [pagina, sistema trovato, prima battuta, ultima]
            S = []; bat = {}
            daGeo = []
            for i, g in enumerate(geo):
                if g and (not daGeo or daGeo[-1][0] != (g[0], g[1])): daGeo.append([(g[0], g[1]), i, i + 1])
                elif g: daGeo[-1][2] = i + 1
            if J.get('numeri') and b.startswith('scriabin') or b == 'rach23-6':   # le note hanno già le battute giuste
                S = [[g[0][0], None, g[1] + 1, g[2], 'b'] for g in daGeo]
            elif b == 'nabucco':
                S = [[g[0][0], None, g[1] + 1, g[2], 'b'] for g in daGeo if g[0][0] < 8]
                n = 1
                for k, righe in enumerate(CONCERTATO):
                    D = det[8 + k]
                    if k >= 5:   # una sola riga per pagina: voci, coro e pianoforte
                        D = [[D[0][0], D[-1][1], D[0][2], D[0][3], next((x[4] for x in D[::-1] if righe[0] in x[4]), {})]]
                    assert len(D) == len(righe), (k, len(D))
                    for s, m in zip(D, righe): S.append([8 + k, s, n, n + m - 1, 'c']); n += m
                assert n == 64
            else:
                rs = R[b]['s']; tutti = [(p, s) for p, D in enumerate(det) for s in D]
                if len(tutti) != len(rs):
                    assert len(daGeo) == len(rs), (b, len(tutti), len(daGeo), len(rs)); tutti = [(g[0][0], None, g) for g in daGeo]
                S = [[t[0], t[1], r[1], r[2], 'b'] for t, r in zip(tutti, rs)]
            # posizione sulla pagina
            for x in S:
                p, s, a, z, _ = x
                if s is None:
                    if b == 'nabucco' or J.get('numeri'): g = geo[a - 1]
                    else: g = geo[next(q[1] for q, y in zip(daGeo, S) if y is x)]
                    vic = min(det[p], key=lambda d: abs((d[0] + d[1]) - (g[1] + g[2])), default=None)
                    gg = [h for h in geo if h and h[0] == p and h[1] == g[1]]
                    if vic and abs(vic[0] - g[1]) < 0.02: x[1] = [g[1], g[2], min(h[3] for h in gg), max(h[4] for h in gg), vic[4]]
                    else: x[1] = [g[1], g[2], min(h[3] for h in gg), max(h[4] for h in gg), {}]
                    if J.get('numeri') or b == 'nabucco': x.append([geo[i][3] for i in range(a - 1, z)] + [geo[z - 1][4]])
            # semiminime: ancora ai sistemi con geo, in mezzo si divide in proporzione alle battute
            chiave = lambda p, y: min((k for k, x in enumerate(S) if x[0] == p), key=lambda k: abs(S[k][1][0] - y))
            m0 = {}
            for (p, y), i, _ in daGeo:
                k = chiave(p, y)
                if abs(S[k][1][0] - y) < 0.03: m0.setdefault(k, i)
            for p in range(len(pag) - 1):   # il primo sistema di ogni pagina comincia con la prima battuta della pagina
                k = next((k for k, x in enumerate(S) if x[0] == p), None)
                if k is not None: m0[k] = pag[p]
            ks = sorted(m0); ks = [k for j, k in enumerate(ks) if j == 0 or m0[k] > m0[ks[j - 1]]]
            for u, v in zip(ks, ks[1:] + [len(S)]):
                qa, qb = qd(m0[u]), qd(m0[v]) if v < len(S) else fine; tot = sum(S[k][3] - S[k][2] + 1 for k in range(u, v)); fatte = 0
                nm = (m0[v] if v < len(S) else len(mis)) - m0[u]
                for k in range(u, v):
                    n = S[k][3] - S[k][2] + 1; S[k] = S[k][:6] if len(S[k]) > 5 else S[k][:5] + [None]
                    S[k].append([qd(m0[u] + fatte + j) if nm == tot else qa + (qb - qa) * (fatte + j) / tot for j in range(n + 1)]); fatte += n
            voci = {}
            for k, (p, s, a, z, sez, xs, qs) in enumerate(S):
                n = z - a + 1; xs = xs or parti(s, n)
                if a in voci.get(sez, {}): voci[sez][a][4:] = [k]   # cadenza su più sistemi: la battuta arriva fino a questo
                for j in range(n): voci.setdefault(sez, {}).setdefault(a + j, [k, round(xs[j], 4), round(xs[j + 1], 4), round(qs[j], 3)])
            if b == 'nabucco':   # numerazione del catalogo
                V = voci['b']; voci['b'] = {n: V[n - 1 if 13 <= n <= 148 else n] for n in V}
            bat = {'s': [[x[0], round(x[1][0], 4), round(x[1][1], 4)] for x in S]}
            for sez, V in voci.items():
                assert sorted(V) == list(range(1, len(V) + 1)), (b, sez, [n for n in range(1, max(V)) if n not in V])
                bat[sez] = [V[n] for n in sorted(V)]
                assert all(x[3] <= y[3] + 1e-6 for x, y in zip(bat[sez], bat[sez][1:])), (b, 'q')
            L[b]['bat'] = bat
            # geo mancanti: dalla battuta vera in cui cade la semiminima
            tutte = sorted((v for sez in voci for v in voci[sez].values()), key=lambda v: (v[3], v[0], v[1])); qq = [v[3] for v in tutte]; nn = 0
            for i, g in enumerate(geo):
                if g: continue
                v = tutte[max(0, bisect.bisect_right(qq, mis[i] + 1e-6) - 1)]; s = bat['s'][v[0]]; geo[i] = [s[0], s[1], s[2], v[1], v[2]]; nn += 1
            for i in range(len(pag) - 1): assert all(g[0] == i for g in geo[pag[i]:pag[i + 1]]), (b, i, 'pagina')
            open(f'{leg}/{b}/note.js', 'w').write(pre + json.dumps(J, separators=(',', ':')) + ';')
            print(b, {k: len(v) for k, v in bat.items()}, 'geo aggiunte', nn, 'sistemi divisi a occhio', CONTA[0], 'su', sum(CONTA), flush=True); CONTA[:] = [0, 0]
    json.dump(L, open(f'{leg}/leggio.json', 'w'), separators=(',', ':'))


if __name__ == '__main__': main(*sys.argv[1:3])
