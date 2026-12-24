#!/usr/bin/env python3
"""Pagine e note di Scriabin dai MIDI (5.3.1), al posto di quelle lette con l'OMR.

- op. 9: il PDF ha un ritaglio (CropBox) che nasconde il rigo in basso di ogni pagina: qui si rende la pagina intera.
  Un solo MIDI contiene Preludio (prime 102 semiminime) e Notturno.
- op. 28: il MIDI è un'esecuzione scritta con battute in più (corone e rubati): BATT dice da quale battuta del MIDI comincia
  ognuna delle 197 battute stampate (allineate con le note dell'OMR). Le posizioni sono i secondi del MIDI, quindi i cambi di
  tempo della partitura sono già nel riferimento. La foto con le battute 131-149 va dopo la pagina che comincia da 121.
Le stanghette (SIS) sono lette a occhio, in millesimi della larghezza; le y delle foto in pixel su pagine larghe 1000.
Uso: python3 -I note_scriabin.py <partiture> <cartella dei MIDI> <vecchio leggio> <nuovo leggio>"""
import json, os, shutil, sys
import mido
import pypdfium2 as pdfium
from PIL import Image

PART, MID, VECCHIO, NUOVO = sys.argv[1:5]

def leggi(f):
    m = mido.MidiFile(os.path.join(MID, f)); tpq = m.ticks_per_beat; note, tempi = [], []
    for t in m.tracks:
        k, aperte = 0, {}
        for x in t:
            k += x.time
            if x.type == 'set_tempo': tempi.append((k, x.tempo))
            elif x.type == 'note_on' and x.velocity: aperte.setdefault((x.channel, x.note), []).append(k)
            elif x.type in ('note_on', 'note_off') and aperte.get((x.channel, x.note)):
                a = aperte[(x.channel, x.note)].pop(0); note.append((a, k, x.note))
    return sorted(set(note)), sorted(tempi), tpq

def secondi(tempi, tpq):
    def f(tk):
        s, p, c = 0, 0, 500000
        for k, v in tempi:
            if k >= tk: break
            s += (k - p) * c / tpq / 1e6; p, c = k, v
        return s + (tk - p) * c / tpq / 1e6
    return f

def scrivi(b, note, misure, fine, geo, tempo, n, dim):
    assert len(geo) == len(misure), (b, len(geo), len(misure))
    r = lambda x: round(x, 3)
    pagine = [next(i for i, g in enumerate(geo) if g[0] == p) for p in range(n)]
    C = {'tempo': tempo, 'fine': r(fine), 'misure': [r(x) for x in misure], 'numeri': [str(i + 1) for i in range(len(misure))], 'pagine': pagine,
         'note': [y for q, d, p in note for y in (r(q), r(max(d, .05)), p)], 'geo': [[g[0]] + [r(x) for x in g[1:]] for g in geo]}
    d = os.path.join(NUOVO, b); os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'note.js'), 'w') as f:
        f.write(f'window.LEGGIO_NOTE=window.LEGGIO_NOTE||{{}};window.LEGGIO_NOTE[{json.dumps(b)}]={json.dumps(C, separators=(",", ":"))};\n')
    INFO[b] = {'n': n, 'w': dim[0], 'h': dim[1], 'note': True}
    print(b, len(note), 'note', len(misure), 'battute', pagine)

def geometria(sis):
    """sis: per pagina [(y0, y1, [stanghette])] -> [pagina, y0, y1, x0, x1] per battuta"""
    return [[p, y0, y1, a, z] for p, righe in enumerate(sis) for y0, y1, x in righe for a, z in zip(x, x[1:])]

INFO = json.load(open(os.path.join(VECCHIO, 'leggio.json')))

# ---- op. 9 ----
S91 = [[(.275, .394, [152, 463, 693, 935]), (.428, .546, [71, 402, 636, 936]), (.580, .701, [71, 427, 685, 935]), (.735, .861, [72, 417, 669, 936]), (.905, 1.027, [72, 417, 700, 938])],
       [(.205, .327, [85, 410, 582, 660, 948]), (.388, .508, [86, 342, 558, 752, 948]), (.567, .688, [86, 363, 532, 734, 948]), (.747, .867, [86, 433, 711, 948]), (.925, 1.045, [86, 390, 617, 820, 945])]]
S92 = [[(.274, .385, [152, 462, 669, 935]), (.426, .543, [71, 417, 669, 936]), (.585, .702, [71, 380, 675, 936]), (.754, .869, [71, 378, 659, 936]), (.911, 1.028, [72, 431, 712, 937])],
       [(.207, .336, [77, 392, 674, 942]), (.395, .522, [78, 430, 681, 943]), (.581, .709, [79, 423, 696, 944]), (.768, .895, [79, 371, 552, 943]), (.953, 1.075, [78, 943])],
       [(.208, .320, [65, 379, 630, 931]), (.389, .500, [67, 408, 679, 932]), (.568, .685, [67, 371, 679, 932]), (.747, .863, [67, 372, 661, 932]), (.924, 1.040, [68, 444, 729, 932])],
       [(.205, .323, [83, 418, 697, 947]), (.390, .509, [84, 406, 664, 948]), (.576, .700, [85, 359, 527, 948]), (.753, .865, [86, 503, 949]), (.925, 1.043, [84, 523, 737, 876, 946])]]
ALTO, BASSO = 752, 160          # ritaglio nuovo, in punti del PDF (quello del file va da 811 a 220 e taglia il quinto sistema)
d = pdfium.PdfDocument(os.path.join(PART, 'Scriabin op. 9.pdf'))
def pagina9(b, i, n):
    g = d[i]; x0, y0, x1, y1 = g.get_cropbox(); g.set_cropbox(x0, BASSO, x1, ALTO)
    im = g.render(scale=2480 / (x1 - x0)).to_pil().convert('L'); im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
    os.makedirs(os.path.join(NUOVO, b), exist_ok=True); im.save(os.path.join(NUOVO, b, f'p{n:03d}.webp'), 'WEBP', quality=55, method=6)
    return im.size, (lambda f: (ALTO - y1 + f * (y1 - y0)) / (ALTO - BASSO))
note, tempi, tpq = leggi("Scriabin's_Nocturne_for_the_left_hand.mid")
Q = [(a / tpq, (z - a) / tpq, p) for a, z, p in note]
for b, primo, S, a, z, inizi in (
        ('scriabin9-1', 3, S91, 0, 102, [3 * i for i in range(34)]),
        ('scriabin9-2', 5, S92, 102, 303, [102 + 3 * i for i in range(26)] + [180, 190] + [206.5 + 3 * i for i in range(23)] + [275.5, 278.5, 281.5, 290, 294, 297, 300])):
    sis = []
    for n, righe in enumerate(S):
        dim, y = pagina9(b, primo + n, n + 1)
        sis.append([(y(u), y(v), [x / 1000 for x in xs]) for u, v, xs in righe])
    scrivi(b, [(q - a, dd, p) for q, dd, p in Q if a <= q < z], [x - a for x in inizi], z - a, geometria(sis), 60, len(S), dim)

# ---- op. 28 ----
INIZI = {1: 1, 46: 47, 47: 48, 48: 50, 49: 52, 50: 54, 51: 56, 52: 58, 53: 60, 54: 62, 55: 64, 68: 79, 69: 83, 75: 89, 76: 91, 77: 93, 78: 94, 79: 96, 80: 97, 81: 99,
         92: 110, 93: 112, 120: 139, 121: 141, 125: 145, 126: 147, 127: 149, 145: 167, 146: 170, 147: 174, 164: 191, 165: 193, 172: 200, 173: 202, 181: 210, 182: 213, 183: 218,
         185: 220, 186: 222, 187: 227, 189: 229, 190: 231, 194: 235, 195: 243, 196: 245, 197: 246}
BATT, m = [], 0
for i in range(1, 198):
    m = INIZI.get(i, m + 1); BATT.append(m)
assert BATT == sorted(set(BATT))
S28 = [
    [(215, 335, [160, 377, 540, 742, 931]), (400, 540, [90, 427, 695, 940]), (630, 770, [85, 263, 530, 692, 948]), (845, 980, [80, 380, 551, 728, 958]), (1070, 1210, [75, 348, 655, 962])],
    [(135, 258, [155, 390, 513, 722, 910]), (338, 470, [150, 448, 675, 922]), (560, 680, [145, 383, 560, 738, 940]), (775, 890, [140, 366, 570, 775, 952]), (1015, 1138, [135, 373, 574, 757, 963])],
    [(160, 285, [108, 336, 508, 716, 898]), (370, 500, [92, 355, 530, 709, 907]), (605, 733, [78, 375, 624, 913]), (848, 998, [63, 361, 641, 919]), (1095, 1230, [57, 365, 667, 923])],
    [(90, 215, [98, 312, 505, 718, 920]), (312, 420, [88, 295, 473, 610, 790, 932]), (532, 655, [80, 315, 517, 748, 945]), (775, 910, [70, 336, 483, 624, 773, 927]), (1037, 1180, [70, 363, 660, 967])],
    [(190, 310, [130, 412, 625, 912]), (405, 525, [120, 375, 626, 922]), (645, 755, [105, 392, 658, 930]), (870, 1003, [97, 386, 651, 937]), (1115, 1250, [88, 387, 670, 942])],
    [(130, 250, [95, 490, 872]), (348, 485, [92, 499, 920]), (565, 715, [88, 519, 940]), (820, 965, [88, 526, 957]), (1080, 1215, [90, 572, 971])],
    [(190, 300, [135, 546, 922]), (388, 500, [125, 554, 932]), (605, 720, [118, 550, 943]), (820, 942, [108, 526, 893]), (1070, 1180, [103, 571, 961])],
    [(165, 270, [88, 524, 898]), (382, 490, [85, 541, 915]), (605, 730, [80, 531, 931]), (850, 965, [70, 563, 945]), (1085, 1195, [75, 590, 957])],
    [(215, 305, [110, 512, 865]), (405, 500, [100, 521, 872]), (620, 735, [95, 536, 878]), (855, 955, [82, 512, 882]), (1105, 1215, [70, 522, 888])],
    [(200, 310, [125, 571, 862]), (415, 510, [120, 343, 511, 690, 867]), (615, 710, [120, 357, 541, 689, 873]), (815, 915, [120, 317, 467, 656, 876]), (1020, 1140, [120, 357, 514, 625, 725, 833])],
    [(140, 245, [110, 357, 646, 898]), (345, 460, [98, 499, 902]), (545, 675, [95, 523, 907]), (790, 920, [88, 503, 908]), (1035, 1170, [75, 513, 910])],
    [(125, 245, [92, 505, 875]), (345, 460, [85, 508, 890]), (580, 705, [83, 382, 640, 900]), (815, 935, [80, 395, 648, 914]), (1050, 1160, [82, 522, 922])],
    [(180, 285, [105, 508, 895]), (370, 480, [97, 515, 902]), (580, 700, [93, 487, 908]), (825, 948, [90, 388, 639, 912]), (1080, 1205, [75, 436, 917])],
    [(165, 295, [115, 588, 905]), (400, 520, [110, 468, 925]), (620, 740, [110, 577, 940]), (835, 960, [110, 462, 756, 955]), (1055, 1180, [110, 399, 663, 813, 908, 965])]]
VOLTE = list(range(1, 10)) + [11, 10] + [12, 13, 14]     # nel vecchio leggio le pagine 10 e 11 erano scambiate
os.makedirs(os.path.join(NUOVO, 'scriabin28'), exist_ok=True)
for n, v in enumerate(VOLTE, 1): shutil.copy(os.path.join(VECCHIO, 'scriabin28', f'p{v:03d}.webp'), os.path.join(NUOVO, 'scriabin28', f'p{n:03d}.webp'))
ALT = [(lambda i: i.height * 1000 / i.width)(Image.open(os.path.join(NUOVO, 'scriabin28', f'p{n:03d}.webp'))) for n in range(1, 15)]
note, tempi, tpq = leggi('Scriabin_-_Fantasy_in_B_minor,_Op_28.mid')
f = secondi(tempi, tpq); mis = [f((x - 1) * 3 * tpq) for x in BATT]
scrivi('scriabin28', [(f(a), f(z) - f(a), p) for a, z, p in note], mis, max(f(z) for a, z, p in note),
       geometria([[(u / h, v / h, [x / 1000 for x in xs]) for u, v, xs in r] for r, h in zip(S28, ALT)]), 60, 14, (1600, 2265))
json.dump(INFO, open(os.path.join(NUOVO, 'leggio.json'), 'w'), indent=1)
