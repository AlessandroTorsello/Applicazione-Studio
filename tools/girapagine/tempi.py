#!/usr/bin/env python3
"""Tempo di riferimento (semiminime al minuto) dei brani del catalogo, scritto in <leggio>/<brano>/note.js: l'OMR non legge le
indicazioni di tempo e metteva 100 dappertutto. Valori mediani delle esecuzioni MAESTRO del banco di prova; il motore segue comunque
da circa un quinto al triplo. Uso: tempi.py <leggio>"""
import os, re, sys
TEMPI = {'op111-2': 32, 'chopin25-7': 46, 'rach23-6': 65, 'mephisto': 130, 'rach39-6': 150, 'scriabin9-1': 37, 'scriabin9-2': 45}
for b, t in TEMPI.items():
    f = os.path.join(sys.argv[1], b, 'note.js'); s = open(f).read(); n = re.sub(r'"tempo":[\d.]+', f'"tempo":{t}', s, count=1)
    open(f, 'w').write(n); print(b, t)
