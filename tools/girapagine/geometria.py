#!/usr/bin/env python3
"""Dove sta ogni battuta sulle pagine dei brani del catalogo, per il cursore del gira pagine (5.2.3).

Per ogni pagina (<lavoro>/<brano>/pNNN.png e pNNN.musicxml di omr_catalogo.py) trova sistemi e stanghette con
tools/partiture/detect.py e scrive <lavoro>/<brano>/pNNN.geo.json: per ogni battuta del MusicXML
[0, alto, basso, x inizio, x fine] in frazioni della pagina. Ogni battuta va al sistema in cui cadono le sue note
(le posizioni che homr scrive nel MusicXML); dentro un sistema le battute si prendono dalle stanghette trovate, se
sono quante servono, altrimenti il sistema si divide in parti uguali.
Uso: /tmp/homrenv/bin/python tools/girapagine/geometria.py <lavoro> [brano ...]"""
import glob, json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'partiture'))
import detect

lav = sys.argv[1]
brani = sys.argv[2:] or sorted(d for d in os.listdir(lav) if os.path.isdir(os.path.join(lav, d)))
for b in brani:
    ok = tot = 0
    for png in sorted(glob.glob(f'{lav}/{b}/p[0-9][0-9][0-9].png')):
        xml = png[:-4] + '.musicxml'
        if not os.path.exists(xml): continue
        im, S = detect.analyse(png); W, H = im.size
        ms = re.findall(r'<measure\b[^>]*>(.*?)</measure>', open(xml).read(), re.S)
        if not S or not ms: continue
        mid = [(s['staves'][0][0] + s['staves'][-1][1]) / 2 for s in S]
        # sistema di ogni battuta: quello più vicino alla mediana delle y delle sue note; senza note, quello della precedente
        sis, prec = [], 0
        for m in ms:
            ys = sorted(int(y) for y in re.findall(r'imgpos: \d+, (\d+)', m))
            k = min(range(len(S)), key=lambda i: abs(mid[i] - ys[len(ys) // 2])) if ys else prec
            k = max(k, prec); sis.append(k); prec = k
        geo = [None] * len(ms)
        for k, s in enumerate(S):
            idx = [i for i, x in enumerate(sis) if x == k]
            if not idx: continue
            sp = s['sp']; y0 = (s['staves'][0][0] - 2 * sp) / H; y1 = (s['staves'][-1][1] + 2 * sp) / H
            bars = [x for x in s['bars'] if s['x0'] - sp <= x <= s['x1'] + sp]
            if len(bars) == len(idx) + 1: xs = bars; ok += 1
            else: xs = [s['x0'] + (s['x1'] - s['x0']) * j / len(idx) for j in range(len(idx) + 1)]
            tot += 1
            for j, i in enumerate(idx): geo[i] = [0, round(y0, 4), round(y1, 4), round(xs[j] / W, 4), round(xs[j + 1] / W, 4)]
        json.dump(geo, open(png[:-4] + '.geo.json', 'w'))
    print(b, f'sistemi con le stanghette giuste: {ok} su {tot}', flush=True)
