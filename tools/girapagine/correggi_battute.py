#!/usr/bin/env python3
"""Correzioni a mano della mappa delle battute (5.4.0), viste sulle pagine dopo battute.py. Riscrive data/leggio_battute.json, da cui
build.py prende `bat`. Si può rilanciare: se una correzione c'è già non cambia niente.
- Chopin op. 25 n. 7: la mappa contava l'introduzione come battuta 1, quindi tutto era avanti di uno rispetto ai numeri stampati
  (e al catalogo). L'introduzione ora sta con la battuta 1; l'ultimo rigo ha cinque battute (64-68), non quattro.
- Scriabin op. 9 n. 2: la cadenza (b. 27) occupa due righi ed era contata come 27 e 28.
- Righi in cui le stanghette non erano riconosciute (battute divise in parti uguali) e un frammento comincia o finisce lì dentro.
- Mephisto, pagina 24: l'altezza di quattro sistemi comprendeva quello dopo.
Uso: python3 tools/girapagine/correggi_battute.py"""
import json, os
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'leggio_battute.json')
L = json.load(open(F, encoding='utf-8'))
r = lambda x: round(x, 4)

B = L['chopin25-7']['bat']['b']
if len(B) == 68 and B[3][0] == 1 and B[2][0] == 0:   # non ancora corretta: la terza voce è la battuta 2 stampata
    X, Q = [.065, .3906, .6005, .7729, .89, .9637], [204.417, 207.417, 210.417, 213.417, 216.417]   # semiminime da note.js
    L['chopin25-7']['bat']['b'] = [[0, B[0][1], B[1][2], 0]] + B[2:64] + [[19, X[i], X[i + 1], Q[i]] for i in range(5)]
B = L['scriabin9-2']['bat']['b']
if len(B) == 58:
    assert B[26][0] == 8 and B[27][0] == 9
    B[26] = B[26][:4] + [9]; del B[27]
# (brano, voce, sistema): stanghette in 1500esimi della larghezza della pagina
STANGHETTE = {
    ('mephisto', 'b', 35): [128, 338, 459, 566, 723, 850, 962, 1059, 1131, 1252, 1371],
    ('mephisto', 'b', 40): [128, 338, 451, 554, 627, 734, 807, 906, 961, 1015, 1077, 1130, 1184, 1246, 1301],
    ('mephisto', 'b', 52): [128, 326, 387, 447, 507, 568, 591.5, 615, 638.5, 662, 832, 938, 1029, 1122, 1272, 1371],   # quattro di pausa
    ('mephisto', 'b', 118): [128, 427, 654, 864, 1163, 1371],
    ('mephisto', 'b', 124): [128, 1018, 1175, 1253, 1343],
    ('mephisto', 'b', 127): [128, 374, 513, 651, 792, 929, 1067, 1205, 1343],
    ('nabucco', 'b', 20): [107, 443, 687, 933, 1010, 1188, 1324],
    ('nabucco', 'b', 39): [104, 357, 517, 668, 829, 977, 1150, 1324],
    ('nabucco', 'b', 43): [105, 365, 524, 685, 846, 1007, 1166, 1322],
    ('nabucco', 'c', 57): [107, 617, 936, 1332],
    ('op111', 'b', 0): [238, 797, 1369],
    ('op111-2', 'b', 0): [213, 563, 739, 875, 1041, 1190, 1360],
    ('op111-2', 'b', 7): [139, 808, 1360],
}
for (k, c, s), X in STANGHETTE.items():
    V = [v for v in L[k]['bat'][c] if v and v[0] == s]; assert len(V) == len(X) - 1, (k, s, len(V))
    for i, v in enumerate(V): v[1], v[2] = r(X[i] / 1500), r(X[i + 1] / 1500)
for i, (a, b) in {115: (.0941, .202), 117: (.4434, .5513), 118: (.6188, .7262), 119: (.7947, .9054)}.items(): L['mephisto']['bat']['s'][i][1:] = [a, b]
json.dump(L, open(F, 'w', encoding='utf-8', newline='\n'), separators=(',', ':'), ensure_ascii=False)
