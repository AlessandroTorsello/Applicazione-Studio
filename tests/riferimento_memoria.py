#!/usr/bin/env python3
"""Il modello della memoria (SPEC § 26) riscritto dalla descrizione, senza guardare src/js/46-memoria.js.
tests/v510.js gli passa percorsi a caso e confronta: se le due versioni non concordano, una delle due è sbagliata.
Uso: python3 tests/riferimento_memoria.py            (stampa i percorsi tipici)
     python3 tests/riferimento_memoria.py --json     (legge da stdin [{"voti": [[giorno, stato], ...], "s0": ..., "r": ...}, ...])"""
import json
import math
import sys

CURVA, MEZZA, RESTA, PERDONA, PIENO, FERMO = .5, 45, .5, .3, .15, 5
VOTO = dict(P=-.1, Q=0, L=.15, S=.35, N=.5)      # Pronto, Quasi, Lento, Sufficiente, Non regge
QUOTA = dict(Q=1, L=.8, S=.3)
MINIMO = dict(L=6)      # con retention oltre il 90% si accorcia come la pausa di un ricordo che cala in modo esponenziale
TETTO = dict(L=10, S=4)


def finestra(r, a):
    return r ** (-1 / a) - 1


def percorso(voti, s0=14, r=.9, massimo=30, cala=.7, tiene=1, pronto=1.5):
    """voti = [(giorno, stato), ...]; per ogni voto: pausa, stabilità, tenuta prevista quel giorno (solo da Quasi in su)."""
    b0 = s0 / finestra(.9, CURVA)
    a = b = None
    confermato = False
    out = []
    for i, (g, s) in enumerate(voti):
        R = None
        if i == 0:
            a, b = CURVA + VOTO[s], b0
        else:
            g0, s0_ = voti[i - 1]
            giorni = g - g0
            t = giorni / pronto if s0_ == 'P' else giorni
            tenuta = (1 + t / b) ** -a
            sfuma = .5 ** (giorni / MEZZA)
            piu_a, piu_b = (a - CURVA) * sfuma, (b - b0) * sfuma
            era, ora = s0_ in 'PQ', s in 'PQ'
            if era:
                R = tenuta
            if ora:
                if piu_a > 0:
                    piu_a *= 1 - PERDONA * min(1, (1 - tenuta) / PIENO)
                if era:
                    piu_b += t * tiene
                piu_a += VOTO[s]
            elif era:
                piu_a += cala + VOTO[s] - VOTO['L']
                piu_b *= RESTA
            else:
                piu_a += VOTO[s] * min(1, giorni / FERMO)
            a, b = min(2.5, max(.3, CURVA + piu_a)), b0 + piu_b
            confermato = confermato or (era and ora and giorni >= 7)
        k = pronto if s == 'P' else QUOTA.get(s)
        if s == 'N':
            pausa = 1
        else:
            pausa = max(1, math.floor(k * b * finestra(r, a) + .5))
            pausa = max(pausa, math.floor(MINIMO.get(s, 1) * min(1, math.log(r) / math.log(.9)) + .5))
            pausa = min(pausa, TETTO.get(s, 999), massimo, 999 if confermato else 21)
        out.append((pausa, round(b * finestra(.9, a) * (pronto if s == 'P' else 1), 4), None if R is None else round(R, 6)))
    return out


def scrivi(titolo, casi, **k):
    print(titolo)
    for nome, voti in casi.items():
        print('  ', nome.ljust(12), ', '.join('%d g (S %.1f%s)' % (p, st, '' if R is None else ', tenuta %.0f%%' % (R * 100)) for p, st, R in percorso(voti, **k)))


if __name__ == '__main__':
    if '--json' in sys.argv:
        print(json.dumps([percorso(**c) for c in json.load(sys.stdin)]))
        sys.exit()
    primi = {s: [(0, s)] for s in 'PQLSN'}
    casi = {
        'L Q': [(0, 'L'), (8, 'Q')], 'S Q': [(0, 'S'), (2, 'Q')], 'N Q': [(0, 'N'), (1, 'Q')],
        'Q Q': [(0, 'Q'), (14, 'Q')], 'Q Q presto': [(0, 'Q'), (3, 'Q')], 'Q Q tardi': [(0, 'Q'), (28, 'Q')],
        'Q Q Q': [(0, 'Q'), (14, 'Q'), (31, 'Q')], 'Q L': [(0, 'Q'), (14, 'L')], 'Q L Q': [(0, 'Q'), (14, 'L'), (18, 'Q')],
        'Q L Q Q': [(0, 'Q'), (14, 'L'), (18, 'Q'), (25, 'Q')], 'Q Q Q L Q': [(0, 'Q'), (14, 'Q'), (31, 'Q'), (52, 'L'), (57, 'Q')],
        'Q N Q': [(0, 'Q'), (14, 'N'), (15, 'Q')], 'L L Q': [(0, 'L'), (8, 'L'), (15, 'Q')], 'P Q': [(0, 'P'), (21, 'Q')], 'Q P': [(0, 'Q'), (14, 'P')],
    }
    scrivi('primo voto, 90%', primi)
    scrivi('percorsi, 90%', casi)
    tarato = dict(s0=9, r=.85, cala=.68, tiene=.93)
    scrivi('primo voto, tarato (9 giorni), 85%', primi, **tarato)
    scrivi('percorsi, tarato (9 giorni), 85%', casi, **tarato)
    scrivi('un brano a 0,7', dict(primi, **{'Q Q': casi['Q Q'], 'Q L Q': casi['Q L Q']}), s0=9 * .7, r=.85, cala=.68, tiene=.93)
