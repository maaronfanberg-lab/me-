# Visit 2026-12-06: how well would different class keys have predicted the buds the plant
# actually grew? Prequential: each bud is predicted from the running mean of earlier buds in
# its class (0 if none), exactly as engine.Organism does. Reads data/ only.
import json, glob, sys
buds = []
for p in sorted(glob.glob('data/day-*.json')):
    d = json.load(open(p))
    for b in d['buds']: b['day'] = d['day']
    buds += d['buds']
by = {0: {'p': 0, 'q': 1, 'depth': 0, 'parent': None}}
for b in buds: by[b['id']] = b
frac = lambda b: (b['q'], min(b['p'], b['q'] - b['p']))
KEYS = {
 'current (q, p, depth<=8)':   lambda b: frac(b) + (min(b['depth'], 8),),
 'own + parent fraction':     lambda b: frac(b) + frac(by[b['parent']]),
 'own + parent + grandparent': lambda b: frac(b) + frac(by[b['parent']]) + (frac(by[by[b['parent']]['parent']]) if by[b['parent']]['parent'] is not None else (0, 0)),
 'own + parent, depth<=8':    lambda b: frac(b) + frac(by[b['parent']]) + (min(b['depth'], 8),),
}
for name, key in KEYS.items():
    cls = {}; res = []
    for b in buds:
        k = key(b); n, t = cls.get(k, (0, 0.0))
        res.append((b['day'], b['surprise'] - (t / n if n else 0.0)))
        cls[k] = (n + 1, t + b['surprise'])
    if name.startswith('current'):
        assert max(abs(r - b['residual']) for (_, r), b in zip(res, buds)) < 1e-15, 'replay mismatch'
    allm = sum(abs(r) for _, r in res) / len(res)
    wk = [abs(r) for d, r in res if d >= 28]
    print('%-28s classes %4d  mean|res| all days %.5f  days 28-34 %.5f  share of last-week buds with |res|>0.03: %.3f'
          % (name, len(cls), allm, sum(wk) / len(wk), sum(1 for x in wk if x > 0.03) / len(wk)))
