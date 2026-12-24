#!/usr/bin/env python3
"""Pagine e note dei brani del catalogo per il gira pagine (5.2).

Per ogni brano: rende le pagine dei PDF in /mnt/project-files/circuiti/partiture (fuori dal repository: edizioni
protette), salva le immagini da mostrare (<uscita>/<brano>/pNNN.webp, grigio, 1600 px) e passa ogni pagina a homr
(OMR, https://github.com/liebharc/homr, AGPL-3.0) che scrive un MusicXML per pagina in <lavoro>/<brano>/pNNN.musicxml.
Poi unisci_note.py li unisce. Uso (con homr installato in un venv):
  /tmp/homrenv/bin/python tools/girapagine/omr_catalogo.py <uscita> <lavoro> [brano ...]"""
import os, subprocess, sys
import pypdfium2 as pdfium
from PIL import Image, ImageOps

P = '/mnt/project-files/circuiti/partiture/'
# brano: [(file, prima pagina, ultima pagina)] in ordine; immagini singole con pagina None
BRANI = {
    'chopin25-7': [('Chopin op. 25 n. 7.pdf', 1, 4)],
    'rach23-6': [('Rachmaninov op. 23 n. 6.pdf', 1, 4)],
    'rach39-6': [('Rachmaninov op. 39 n. 6.pdf', 1, 6)],
    # gli Scriabin si completano con note_scriabin.py (note dai MIDI; op. 9 senza il ritaglio del PDF, che taglia il quinto sistema)
    'scriabin9-1': [('Scriabin op. 9.pdf', 4, 5)],
    'scriabin9-2': [('Scriabin op. 9.pdf', 6, 9)],
    'op111': [('Beethoven op. 111 I.pdf', 1, 8)],
    'op111-2': [('Beethoven op. 111 II.pdf', 1, 14)],
    'nabucco': [('Verdi Nabucco - Sinfonia (pp. 7-14).pdf', 1, 8), ('Verdi Nabucco - concertato (pp. 146-157).pdf', 1, 12)],
    # la foto della pagina mancante comincia dalla battuta 131: va tra la pagina che comincia da 121 e quella da 150
    'scriabin28': [('Scriabin Fantasia op. 28.pdf', 1, 9), ('Scriabin Fantasia op. 28 - pagina mancante.jpg', None, None),
                   ('Scriabin Fantasia op. 28.pdf', 10, 13)],
    'mephisto': [('Liszt Mephisto Valzer n. 1 (Henle).pdf', 17, 42)],   # da 43 in poi: appendice (versione semplificata) e note critiche
}
out, lavoro = sys.argv[1], sys.argv[2]
scelti = sys.argv[3:] or list(BRANI)
for b in scelti:
    os.makedirs(f'{out}/{b}', exist_ok=True); os.makedirs(f'{lavoro}/{b}', exist_ok=True)
    n = 0
    for f, a, z in BRANI[b]:
        if a is None:
            pagine = [lambda f=f: ImageOps.exif_transpose(Image.open(P + f)).convert('L')]
        else:
            d = pdfium.PdfDocument(P + f)
            pagine = [lambda i=i, d=d: d[i].render(scale=2480 / d[i].get_width()).to_pil().convert('L') for i in range(a - 1, z)]   # circa 300 dpi su A4
        for pagina in pagine:
            n += 1
            png = f'{lavoro}/{b}/p{n:03d}.png'
            im = pagina()
            im.save(png)
            v = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
            v.save(f'{out}/{b}/p{n:03d}.webp', 'WEBP', quality=55, method=6)
            if not os.path.exists(png[:-4] + '.musicxml'):
                r = subprocess.run([os.path.join(os.path.dirname(sys.executable), 'homr'), png], capture_output=True, text=True, cwd=f'{lavoro}/{b}')
                print(b, n, 'ok' if r.returncode == 0 else 'ERRORE ' + r.stderr[-300:], flush=True)
