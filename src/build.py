"""Compila l'app in un unico index.html (catalogo incorporato) più i file della PWA.
Uso: python3 src/unisci_catalogo.py && python3 src/build.py data/catalogo.json <cartella di uscita> [cartella dei ritagli] [cartella del leggio]

4.0: i ritagli delle partiture (partiture.json + una cartella di immagini per brano) non stanno nel repository
(sono scansioni di edizioni protette); se si indica la cartella, o se c'è la variabile PARTITURE, vengono copiati
in <uscita>/partiture/ e la mappa delle battute entra in index.html. Senza ritagli l'app funziona e la freccetta non compare.

5.2: il leggio del gira pagine (pagine e note dei brani del catalogo, tools/girapagine) sta fuori dal repository per lo
stesso motivo; quarto argomento o variabile LEGGIO: <cartella>/leggio.json + una cartella per brano, copiati in <uscita>/leggio/.
Quinto argomento o variabile OMR: la cartella di tools/girapagine/prepara_omr.py (modelli TrOMR e onnxruntime-web,
circa 75 MB), copiata in <uscita>/omr/; senza, gli spartiti caricati si seguono solo con la prova.
src/vendor (pdf.js per leggere i PDF caricati) va sempre in <uscita>/vendor/."""
import json, sys, os, shutil, hashlib, glob, base64
src = os.path.dirname(os.path.abspath(__file__)); cat = sys.argv[1]; out = sys.argv[2]
part = sys.argv[3] if len(sys.argv) > 3 else os.environ.get('PARTITURE')
leg = sys.argv[4] if len(sys.argv) > 4 else os.environ.get('LEGGIO')
omr = sys.argv[5] if len(sys.argv) > 5 else os.environ.get('OMR')
os.makedirs(out, exist_ok=True)
rd = lambda p: open(p, encoding='utf-8').read()
catalog = json.load(open(cat, encoding='utf-8'))
cj = json.dumps(catalog, ensure_ascii=False).replace('</', '<\\/')
js = '\n'.join(rd(p).strip('\n') for p in sorted(glob.glob(f'{src}/js/*.js')))
# font incorporati (l'app deve funzionare offline e da un solo file); licenze in src/fonts/LICENZE.txt
FONTS = [('Inter', 'inter-latin-wght-normal.woff2', '100 900'), ('Source Serif 4', 'source-serif-4-latin-wght-normal.woff2', '200 900'),
         ('Manrope', 'manrope-latin-wght-normal.woff2', '200 800'), ('Fraunces', 'fraunces-latin-wght-normal.woff2', '100 900')]
fonts = '\n'.join('@font-face{font-family:"%s";font-style:normal;font-weight:%s;font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}'
                  % (n, w, base64.b64encode(open(f'{src}/fonts/{f}', 'rb').read()).decode()) for n, f, w in FONTS)
pj = '{}'
if part and os.path.isfile(f'{part}/partiture.json'):
    pmap = json.load(open(f'{part}/partiture.json', encoding='utf-8'))
    # 5.4: nei ritagli di Chopin op. 25 n. 7 l'introduzione era contata come battuta 1: numeri avanti di uno rispetto a quelli stampati
    c = pmap.get('chopin25-7', {}).get('s') if isinstance(pmap.get('chopin25-7'), dict) else None
    if c and c[0][2] == 3 and c[1][1] == 4 and c[-1][1:3] == [65, 68]:
        for x in c: x[1], x[2] = max(1, x[1] - 1), x[2] - 1
        c[0][5] = [c[0][5][0]] + c[0][5][2:]; c[-1][2] = 68; c[-1][5] = c[-1][5] + [c[-2][5][-1]]
    pj = json.dumps(pmap, separators=(',', ':'))
    shutil.rmtree(f'{out}/partiture', ignore_errors=True)
    for b in pmap: shutil.copytree(f'{part}/{b}', f'{out}/partiture/{b}')
    print('partiture:', ', '.join(pmap))
lj = '{}'
if leg and os.path.isfile(f'{leg}/leggio.json'):
    lmap = json.load(open(f'{leg}/leggio.json', encoding='utf-8'))
    f = os.path.join(os.path.dirname(os.path.abspath(cat)), 'leggio_battute.json')   # 5.4: la mappa delle battute corretta è quella del repository
    if os.path.isfile(f):
        for b, v in json.load(open(f, encoding='utf-8')).items():
            if b in lmap and all(lmap[b].get(x) == v[x] for x in 'nwh'): lmap[b]['bat'] = v['bat']
    lj = json.dumps(lmap, separators=(',', ':'))
    shutil.rmtree(f'{out}/leggio', ignore_errors=True)
    for b in lmap: shutil.copytree(f'{leg}/{b}', f'{out}/leggio/{b}')
    print('leggio:', ', '.join(lmap))
oj = 'null'
shutil.rmtree(f'{out}/omr', ignore_errors=True)
if omr and os.path.isfile(f'{omr}/vocab.json'):   # 5.2: note dai PDF dentro l'app (tools/girapagine/prepara_omr.py)
    shutil.copytree(omr, f'{out}/omr'); oj = 'true'; print('omr: sì')
shutil.rmtree(f'{out}/vendor', ignore_errors=True)
shutil.copytree(f'{src}/vendor', f'{out}/vendor')
t = rd(f'{src}/template.html').replace('/*FONTS*/', fonts).replace('/*CSS*/', rd(f'{src}/app.css') + rd(f'{src}/stili.css')).replace('/*CATALOGO*/', cj).replace('/*JS*/', js).replace('/*PARTITURE*/', pj).replace('/*LEGGIO*/', lj).replace('/*OMR*/', oj)
open(f'{out}/index.html', 'w', encoding='utf-8', newline='\n').write(t)
ver = hashlib.sha1(t.encode()).hexdigest()[:10]
open(f'{out}/sw.js', 'w', encoding='utf-8', newline='\n').write(rd(f'{src}/sw.js').replace('__VER__', ver))
shutil.copy(f'{src}/manifest.webmanifest', out)
for f in os.listdir(f'{src}/icons'):
    shutil.copy(f'{src}/icons/{f}', out)
print('ok', ver, len(t))
