# Period-doubling cascade test (visit 2026-11-29). Run from experiments/perennial/.
# Grows the chain seed -> 1/2 -> 1/2 -> ... with engine.grow and reports, per level n
# (period 2^n): centre c_n, radius r_n, the law's surprise S_n for the child,
# D_n = ln(r_n / |dc/dlambda_n(-1)|) (a property of the parent alone),
# and delta_n = (c_{n-1} - c_{n-2}) / (c_n - c_{n-1}) from the centres.
# Identity checked per level: S_{n+1} = ln(4 r_{n+1}/r_n) + D_n.
import sys, math, cmath
sys.path.insert(0, '.')
import engine as E

DELTA = 4.669201609102990671853  # Feigenbaum delta (published, OEIS A006890)

seed = E.Organism().buds[0]
chain = [seed]
while True:
    try:
        b = E.grow(chain[-1], 1, 2)
    except E.NoConvergence as err:
        print("# stopped at period", chain[-1]["period"] * 2, ":", err)
        break
    b["id"] = len(chain)
    chain.append(b)

def D_of(bud):
    """ln(r / |dc/dlambda at lambda=-1|) for this component, using the engine's own solvers."""
    c0, P, r = complex(*bud["c"]), bud["period"], bud["radius"]
    z, c = E.walk(c0, P, -1 + 0j, r, steps=24)
    return math.log(r / abs(E.dc_dlambda(z, c, P)))

rows = []
for n, b in enumerate(chain):
    rows.append(dict(n=n, P=b["period"], c=b["c"][0], r=b["radius"],
                     S=b["surprise"] if n else float("nan"), D=D_of(b)))
print("n  period  c_n                    r_n          S_n        D_n        ln(4r_n/r_{n-1})  delta_n   ident.err")
for i, x in enumerate(rows):
    lr = math.log(4 * x["r"] / rows[i - 1]["r"]) if i else float("nan")
    dn = ((rows[i - 1]["c"] - rows[i - 2]["c"]) / (x["c"] - rows[i - 1]["c"])) if i >= 2 else float("nan")
    ie = (x["S"] - (lr + rows[i - 1]["D"])) if i else float("nan")
    x["lr"], x["dn"] = lr, dn
    print("%-2d %-7d %+.17f %.6e %+.7f %+.7f %+.7f        %.6f  %.1e" % (x["n"], x["P"], x["c"], x["r"], x["S"], x["D"], lr, dn, ie))

def aitken(seq):
    a, b, c = seq[-3:]
    den = c - 2 * b + a
    return c - (c - b) ** 2 / den if den else c

S = [x["S"] for x in rows[1:]]
Dd = [x["D"] for x in rows]
dl = [x["dn"] for x in rows[2:]]
lr = [x["lr"] for x in rows[1:]]
print()
print("successive S differences:", ["%.2e" % (S[i + 1] - S[i]) for i in range(len(S) - 1)])
print("successive D differences:", ["%.2e" % (Dd[i + 1] - Dd[i]) for i in range(len(Dd) - 1)])
for name, seq in (("S", S), ("D", Dd), ("delta", dl), ("ln4r/r", lr)):
    a1, a0 = aitken(seq), aitken(seq[:-1])
    print("%-7s last=%.7f  Aitken(last3)=%.7f  Aitken(prev3)=%.7f  spread=%.1e" % (name, seq[-1], a1, a0, abs(a1 - a0)))
S_inf, S_err = aitken(S), abs(aitken(S) - aitken(S[:-1]))
D_inf, D_err = aitken(Dd), abs(aitken(Dd) - aitken(Dd[:-1]))
derived = math.log(4 / DELTA) + D_inf
print()
print("ln(4/delta) published      = %.7f" % math.log(4 / DELTA))
print("direct limit S_inf         = %.7f +- %.1e" % (S_inf, S_err))
print("derived ln(4/delta)+D_inf  = %.7f +- %.1e" % (derived, D_err))
print("difference                 = %.1e" % abs(S_inf - derived))
print("delta from centres (Aitken)= %.7f vs published %.7f" % (aitken(dl), DELTA))
