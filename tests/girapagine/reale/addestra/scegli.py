#!/usr/bin/env python3
"""Sceglie le esecuzioni MAESTRO per addestrare il rilevatore d'attacchi (addestra.py): split «train» di MAESTRO v3, brani
DIVERSI da quelli del banco di prova (corpus.json), compositori e anni (quindi pianoforti e sale) vari. Scrive elenco.json.
Uso: python3 -I scegli.py <maestro-midi.zip> <elenco.json>"""
import csv, io, json, re, sys, zipfile, random
z = zipfile.ZipFile(sys.argv[1])
nome = [x for x in z.namelist() if x.endswith('.csv')][0]
R = list(csv.DictReader(io.TextIOWrapper(z.open(nome), 'utf8')))
VIA = re.compile(r'op\.? ?111|no\.? ?32|mephisto|op\.? ?23|op\.? ?39|op\.? 28|op\.? ?9|op\.? ?25', re.I)
random.seed(5)
quote = {'Ludwig van Beethoven': 7, 'Frédéric Chopin': 8, 'Franz Liszt': 7, 'Sergei Rachmaninoff': 5, 'Alexander Scriabin': 4,
         'Johann Sebastian Bach': 3, 'Claude Debussy': 3, 'Franz Schubert': 3, 'Robert Schumann': 3, 'Johannes Brahms': 1, 'Wolfgang Amadeus Mozart': 2, 'Joseph Haydn': 2}
sc = []; anni = {}
for comp, n in quote.items():
    c = [r for r in R if r['canonical_composer'] == comp and r['split'] == 'train' and 100 < float(r['duration']) < 620 and not VIA.search(r['canonical_title'])]
    random.shuffle(c); titoli = set()
    for _ in range(n):
        c2 = [r for r in c if r['canonical_title'] not in titoli]
        if not c2: break
        r = min(c2, key=lambda r: anni.get(r['year'], 0))
        titoli.add(r['canonical_title']); anni[r['year']] = anni.get(r['year'], 0) + float(r['duration'])
        sc.append({k: r[k] for k in ('canonical_composer', 'canonical_title', 'year', 'midi_filename', 'audio_filename', 'duration')})
json.dump(sc, open(sys.argv[2], 'w'), indent=1, ensure_ascii=False)
print(len(sc), 'esecuzioni', round(sum(float(x['duration']) for x in sc) / 3600, 2), 'ore', {k: round(v) for k, v in anni.items()})
for x in sc: print(x['year'], x['canonical_composer'][-12:], x['canonical_title'][:60], x['duration'][:5])
