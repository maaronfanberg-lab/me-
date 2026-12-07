# Visit 2026-12-06: does a bud's surprise depend only on its last two fractions?
# Run from experiments/perennial/. Uses engine.grow only; never touches data/.
import sys, json, itertools, statistics as st
sys.path.insert(0, '.')
import engine as E
seed = E.Organism().buds[0]
def chain(fracs):
    b = dict(seed)
    for i, (p, q) in enumerate(fracs):
        b = E.grow(b, p, q); b['id'] = i + 1
    return b
ANC = [[], [(1,2)], [(1,3)], [(2,5)], [(1,4)], [(1,3),(1,2)], [(1,2),(1,3)], [(2,3),(1,4)],
       [(1,3),(1,3)], [(1,2),(1,2),(1,3)], [(1,4),(1,2),(2,5)], [(1,3),(1,2),(1,2),(1,2)],
       [(3,5),(1,3),(1,2),(1,3),(1,2)]]
PAR = [(1,2),(1,3),(1,4),(2,5),(1,5),(2,7)]
KID = [(1,2),(1,3)]
out = []
for anc in ANC:
    for par in PAR:
        try:
            pb = chain(anc + [par])
        except E.NoConvergence as e:
            continue
        for kid in KID:
            try:
                b = E.grow(pb, *kid)
            except E.NoConvergence as e:
                continue
            out.append({'anc': anc, 'par': par, 'kid': kid, 'depth': len(anc) + 2,
                        'period': b['period'], 'S': b['surprise'], 'c': b['c'], 'radius': b['radius'],
                        'predicted': b['predicted']})
json.dump(out, open(sys.argv[1], 'w'))
for kid in KID:
    means = []
    print('child', kid)
    for par in PAR:
        v = [o for o in out if tuple(o['par']) == par and tuple(o['kid']) == kid]
        S = [o['S'] for o in v]
        base = [o['S'] for o in v if o['depth'] == 2][0]
        means.append(st.mean(S))
        print('  parent %d/%d n=%2d mean %+.5f sd %.5f  depth2 %+.5f  max|dev from depth2| %.5f' %
              (par[0], par[1], len(S), st.mean(S), st.pstdev(S), base, max(abs(s - base) for s in S)))
        for o in v: print('      depth %d period %5d S %+.6f anc %s' % (o['depth'], o['period'], o['S'], o['anc']))
    within = st.mean([st.pstdev([o['S'] for o in out if tuple(o['par']) == par and tuple(o['kid']) == kid]) for par in PAR])
    print('  mean within-class sd %.5f, between-class sd %.5f, ratio %.3f' % (within, st.pstdev(means), within / st.pstdev(means)))
