# Visit 2026-12-06 test-suspicion check: recompute radius (child) and dc/dlambda at the
# parent's root at 60 digits with verify.py's decimal arithmetic, for six sampled buds.
import sys, math
sys.path.insert(0, '.')
import engine as E
import importlib.util
from decimal import Decimal as D
# Pull the decimal helpers out of verify.py without running its checks.
src = open('verify.py').read().split('org = E.Organism()')[0]
ns = {}; exec(compile(src, 'verify_helpers', 'exec'), ns)
C, dec_centre, dec_radius_and_period, ONE, TWO = ns['C'], ns['dec_centre'], ns['dec_radius_and_period'], ns['ONE'], ns['TWO']
def dec_mult(c1, P, w):
    for _ in range(30):
        z, a = w, ONE
        for _ in range(P): a, z = TWO * z * a, z * z + c1
        w = w - (z - w) / (a - ONE)
    z, a = w, ONE
    for _ in range(P): a, z = TWO * z * a, z * z + c1
    return a, w
seed = E.Organism().buds[0]
def chain(fr):
    b = dict(seed)
    for i, (p, q) in enumerate(fr): b = E.grow(b, p, q); b['id'] = i + 1
    return b
cases = [[(1,3)], [(1,4),(1,2)], [(2,5),(1,4)], [(1,3),(1,2),(1,5)], [(1,3),(1,2),(1,2),(1,2),(2,7)], [(1,2),(1,3),(1,4)]]
for anc in cases:
    par = chain(anc); kid = E.grow(par, 1, 2)
    P, Pp = kid['period'], par['period']
    cm = dec_centre(complex(*kid['c']), P)
    r, first = dec_radius_and_period(cm, P)
    # parent cycle point near the root: from engine walk, then decimal refine
    cr = complex(*kid['root']); zr, _ = E.walk(complex(*par['c']), Pp, -1 + 0j, par['radius'], steps=24)
    h = C(D(10) ** -20)
    crd = C(cr.real, cr.imag); w = C(zr.real, zr.imag)
    a1, _ = dec_mult(crd + h, Pp, w); a2, _ = dec_mult(crd - h, Pp, w)
    dcdl = float((TWO * h).abs() / (a1 - a2).abs())
    S_dec = math.log(float(r) / (dcdl / 4))
    print('anc %-40s period %5d  radius rel.diff %.1e  predicted rel.diff %.1e  S engine %+.7f  S decimal %+.7f  period ok %s'
          % (anc, P, abs(float(r) / kid['radius'] - 1), abs(dcdl / 4 / kid['predicted'] - 1), kid['surprise'], S_dec, first == P))
