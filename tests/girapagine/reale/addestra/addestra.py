#!/usr/bin/env python3
"""Addestra il rilevatore d'attacchi del motore (circa 15 mila pesi, uguale per tutti gli 88 tasti) e scrive rete.js.
Uso: python3 addestra.py <dir con npz/> <rete.js> [--minuti 12]   Dipendenze: torch numpy"""
import argparse, base64, glob, json, os, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('out'); ap.add_argument('--minuti', type=float, default=12); ap.add_argument('--h1', type=int, default=32); ap.add_argument('--h2', type=int, default=24)
a = ap.parse_args(); torch.manual_seed(1); rng = np.random.default_rng(1); torch.set_num_threads(4)
HOP, SR, NL = 1024, 24000, 4096
OFF1 = [-39, -38, -37, -25, -24, -23, -4, -3, -2, -1, 0, 1, 2, 3, 4, 23, 24, 25, 37, 38, 39, 47, 48, 49, 55, 56, 57, 61, 62, 63, 66, 67, 68, 71, 72, 73]
OFF2 = [0, -1, 1, -5, 5, -7, 7, -12, 12, -19, 19, -24, 24]
TAU = [-2, -1, 0, 1, 2]; H1, H2, C2 = a.h1, a.h2, 16
def etichette(z):
    T = len(z['x']); on = np.zeros((T, 88), np.float32); won = np.ones((T, 88), np.float32); at = np.zeros((T, 88), np.float32); wat = np.ones((T, 88), np.float32)
    fr = lambda s: (s * SR + NL / 2) / HOP - 1         # centro del fotogramma n: ((n+1)*HOP - NL/2)/SR
    ped = z['ped']; su = lambda t: False
    for s, e, p, v in z['note']:
        p = int(p) - 21; k = int(round(fr(s))); f = int(round(fr(e)))
        if k < 0 or k >= T: continue
        on[k, p] = 1; won[k, p] = 1
        for q in (k - 1, k + 1):
            if 0 <= q < T and on[q, p] == 0: won[q, p] = 0
        at[k:max(k + 1, f), p] = 1; wat[f:f + 45, p] = np.where(at[f:f + 45, p] > 0, 1, 0)     # dopo il tasto: forse pedale, non si giudica
    wat = np.where(at > 0, 1, wat)
    return on, won, at, wat
files = sorted(glob.glob(a.dir + '/npz/*.npz')); nomi = sorted({f.rsplit('_', 1)[0] for f in files})
val = set(nomi[::12]); print('validazione:', [os.path.basename(v)[-45:] for v in val])
TR, VA = [], []
for f in files:
    z = np.load(f); d = (torch.from_numpy(z['x'].copy()), *[torch.from_numpy(q) for q in etichette(z)])
    (VA if f.rsplit('_', 1)[0] in val else TR).append(d)
print(len(TR), len(VA), 'file', sum(len(d[0]) for d in TR), 'fotogrammi')
class Rete(nn.Module):
    def __init__(s):
        super().__init__()
        s.l1 = nn.Linear(len(OFF1) * len(TAU), H1); s.b1 = nn.Parameter(torch.zeros(88, H1)); s.p1 = nn.Linear(H1, C2)
        s.l2 = nn.Linear(len(OFF2) * C2, H2); s.l3 = nn.Linear(H2, 2); s.b3 = nn.Parameter(torch.zeros(88, 2))
        i1 = torch.tensor([[2 * p + o for o in OFF1] for p in range(88)]); s.register_buffer('i1', torch.where((i1 < 0) | (i1 > 191), torch.tensor(192), i1))
        i2 = torch.tensor([[p + o for o in OFF2] for p in range(88)]); s.register_buffer('i2', torch.where((i2 < 0) | (i2 > 87), torch.tensor(88), i2))
        s.l3.bias.data = torch.tensor([-4.0, -2.0])
    def forward(s, x):                                   # x (B, T, 192) in 0..1 -> (B, T-4, 88, 2) logit
        B, T, _ = x.shape; g = F.pad(x, (0, 1))[:, :, s.i1]                    # B,T,88,36
        g = torch.cat([g[:, 2 + t:T - 2 + t] for t in TAU], -1)
        h = torch.relu(s.l1(g) + s.b1); c = torch.relu(s.p1(h))                 # B,T',88,C2
        c = F.pad(c, (0, 0, 0, 1))[:, :, s.i2].flatten(-2)
        return s.l3(torch.relu(s.l2(c))) + s.b3
R = Rete(); print('pesi', sum(p.numel() for p in R.parameters()))
def loss(o, d):
    on, won, at, wat = d; l = F.binary_cross_entropy_with_logits
    return (l(o[..., 0], on, reduction='none') * won).mean() + 0.15 * (l(o[..., 1], at, reduction='none') * wat).mean()
def valuta():
    R.eval(); th = torch.arange(-4, 2.1, 0.5); S = torch.zeros(len(th), 3); L = n = 0
    with torch.no_grad():
        for d in VA:
            for i in range(0, min(len(d[0]), 3000) - 260, 256):
                o = R(d[0][None, i:i + 260].float() / 255); e = [q[None, i + 2:i + 258] for q in d[1:]]
                L += float(loss(o, e)); n += 1; y, w = e[0], e[1]
                for k, t in enumerate(th): s = o[..., 0] > t; S[k, 0] += (s & (y > 0)).sum(); S[k, 1] += (s & (y == 0) & (w > 0)).sum(); S[k, 2] += ((y > 0) & ~s).sum()
    R.train(); f1 = 2 * S[:, 0] / (2 * S[:, 0] + S[:, 1] + S[:, 2]); k = int(f1.argmax())
    return L / n, float(f1[k]), float(th[k])
def salva():
    P = {k: v.detach().numpy() for k, v in R.state_dict().items() if k not in ('i1', 'i2')}; meta = {}; buf = b''
    for k, v in P.items(): s = float(np.abs(v).max() / 32767); meta[k] = [len(buf) // 2, list(v.shape), s]; buf += np.round(v / s).astype('<i2').tobytes()
    J = dict(off1=OFF1, off2=OFF2, tau=TAU, pesi=meta, dati=base64.b64encode(buf).decode())
    open(a.out, 'w').write('/* Rilevatore d\'attacchi del gira pagine: pesi int16, da tests/girapagine/reale/addestra/addestra.py (audio MAESTRO v3, CC BY-NC-SA 4.0). */\nconst GP_RETE = ' + json.dumps(J, separators=(',', ':')) + ';\n')
opt = torch.optim.Adam(R.parameters(), 3e-3); t0 = time.time(); fine = a.minuti * 60; it = 0; lung = np.array([len(d[0]) for d in TR]); pr = lung / lung.sum(); m = 0
while time.time() - t0 < fine:
    fr = (time.time() - t0) / fine
    for g in opt.param_groups: g['lr'] = 3e-3 * (min(1, it / 100) if fr < .1 else 0.5 * (1 + np.cos(np.pi * fr)) + 0.01)
    B = []
    for j in rng.choice(len(TR), 12, p=pr): i = rng.integers(0, lung[j] - 36); B.append([TR[j][0][i:i + 36].float() / 255] + [q[i + 2:i + 34] for q in TR[j][1:]])
    b = [torch.stack(q) for q in zip(*B)]; l = loss(R(b[0]), b[1:]); opt.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(R.parameters(), 1.0); opt.step(); it += 1; m = 0.98 * m + 0.02 * float(l.detach())
    if it % 500 == 0: print(it, f'{time.time()-t0:.0f}s loss {m:.5f}  val loss {valuta()[0]:.5f} F1 attacchi (fotogramma) {valuta()[1]:.3f} soglia {valuta()[2]}' if it % 2000 == 0 else f'{it} {time.time()-t0:.0f}s loss {m:.5f}', flush=True); salva()
salva(); print('FINE', it, valuta())
