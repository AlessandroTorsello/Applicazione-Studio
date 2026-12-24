#!/usr/bin/env python3
"""Prepara la verità a terra: per ogni esecuzione di corpus.json allinea le note del catalogo (note.js) al MIDI MAESTRO
(allinea.py) e scrive <out>/verita/<nome>.json: posizione in semiminime del catalogo ogni 0,1 s, battuta e pagina vere.
Per le esecuzioni con annotazioni ASAP controlla anche il metodo: allinea la partitura esatta di ASAP (midi_score) al MIDI
dell'esecuzione e confronta gli inizi di battuta trovati con quelli annotati a mano.
Uso: python3 prepara.py <leggio> <midi> <asap> <out> [nomi...]"""
import json, os, re, sys
import numpy as np
import pretty_midi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from allinea import allinea, FPS

QUI = os.path.dirname(os.path.abspath(__file__))
LEGGIO, MIDI, ASAP, OUT = sys.argv[1:5]
solo = set(sys.argv[5:])
os.makedirs(os.path.join(OUT, 'verita'), exist_ok=True)
corpus = json.load(open(os.path.join(QUI, 'corpus.json')))


def nota_js(brano):
    s = open(os.path.join(LEGGIO, brano, 'note.js')).read()
    j = json.loads(s[s.index('={', s.index('LEGGIO_NOTE[')) + 1:].rstrip().rstrip(';'))
    n = np.array(j['note'], float).reshape(-1, 3)
    return j, n


def midi_note(path):
    m = pretty_midi.PrettyMIDI(path)
    return np.array([[n.start, n.end, n.pitch] for i in m.instruments for n in i.notes], float)


def annotazioni(path):
    db = []
    for r in open(path):
        x = r.split('\t')
        if len(x) >= 3 and x[2].startswith('db'): db.append(float(x[0]))
    return np.array(db)


for e in corpus['esecuzioni']:
    if solo and e['nome'] not in solo: continue
    P, sn = nota_js(e['brano'])
    pn = midi_note(os.path.join(MIDI, os.path.basename(e['audio']).replace('.wav', '.midi')))
    t0, t1 = (e.get('seg') or [None, None])
    r = allinea(sn, P['misure'], P['fine'], pn, t0, t1)
    pos = r['pos_q']
    mis = np.array(P['misure'])
    bat = np.where(pos >= 0, np.searchsorted(mis, np.maximum(pos, 0), side='right') - 1, -1)
    pag_b = np.array(P['pagine'])
    pag = np.where(bat >= 0, np.searchsorted(pag_b, np.maximum(bat, 0), side='right') - 1, -1)
    out = {'nome': e['nome'], 'brano': e['brano'], 'fps': FPS, 't_inizio': r['t_inizio'], 't_fine': r['t_fine'],
           'qps': r['qps'], 'costo': r['costo'], 'salti': r['salti'], 'pos_q': [round(float(x), 3) for x in pos],
           'battuta': bat.tolist(), 'pagina': pag.tolist()}
    # controllo del metodo con ASAP
    if e.get('asap'):
        d = os.path.join(ASAP, os.path.dirname(e['asap']).replace('/', '_'))
        b = os.path.basename(e['asap'])
        sc = midi_note(os.path.join(d, 'midi_score.mid'))
        sdb = annotazioni(os.path.join(d, 'midi_score_annotations.txt'))
        pdb = annotazioni(os.path.join(d, b + '_annotations.txt'))
        sc_q = np.stack([sc[:, 0], sc[:, 1] - sc[:, 0], sc[:, 2]], 1)
        ra = allinea(sc_q, list(sdb), float(sc[:, 1].max()), pn, t0, t1)
        pa = ra['pos_q']
        stimati = []
        for s in sdb:
            k = np.nonzero(pa >= s - 1e-6)[0]
            stimati.append(k[0] / FPS if len(k) else np.nan)
        stimati = np.array(stimati)
        n = min(len(stimati), len(pdb))
        err = np.abs(stimati[:n] - pdb[:n])
        out['asap'] = {'battute': int(n), 'err_mediano_s': float(np.nanmedian(err)), 'entro_0_3s': float(np.nanmean(err < 0.3)),
                       'entro_1s': float(np.nanmean(err < 1.0)), 'db_perf': pdb.tolist(), 'db_score_s': sdb.tolist()}
        # coerenza: per ogni inizio pagina del catalogo, la battuta ASAP (annotata) più vicina al momento allineato
        pt = []
        for kb in P['pagine'][1:]:
            k = np.nonzero(bat == kb)[0]
            if len(k):
                t = k[0] / FPS; i = int(np.argmin(np.abs(pdb - t))); pt.append([kb, round(t, 1), i + 1, round(float(pdb[i] - t), 2)])
        out['asap']['pagine_vs_battute_asap'] = pt
    json.dump(out, open(os.path.join(OUT, 'verita', e['nome'] + '.json'), 'w'))
    msg = f"{e['nome']:18s} brano {r['t_inizio']:7.1f}-{r['t_fine']:7.1f} s  qps {r['qps']:.2f} costo {r['costo']:.3f} salti {[(round(a),round(b),round(c)) for a,b,c in r['salti']][:12]}"
    if 'asap' in out: msg += f"\n   ASAP: {out['asap']['battute']} battute, errore mediano {out['asap']['err_mediano_s']:.3f} s, entro 0,3 s {100*out['asap']['entro_0_3s']:.0f}%, entro 1 s {100*out['asap']['entro_1s']:.0f}%\n   pagine catalogo -> battuta ASAP: {out['asap']['pagine_vs_battute_asap']}"
    print(msg, flush=True)
