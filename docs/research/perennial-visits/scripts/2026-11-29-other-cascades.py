# Preregistered universality test (visit 2026-11-29). Run from experiments/perennial/.
# Prediction: every period-doubling chain (1/2 of 1/2 of ...) has child surprises tending to
# S_inf = ln(4/delta) + D_inf = -0.0799282, whatever component the chain starts from.
# Refuted if any chain's last well-resolved value, extrapolated with ratio delta, differs by > 1e-5.
import sys, math
sys.path.insert(0, '.')
import engine as E
DELTA, S_INF = 4.669201609102991, -0.0799282020
seed = E.Organism().buds[0]
def g(par, p, q):
    b = E.grow(par, p, q); b["id"] = -1; return b
starts = {
    "cardioid 1/3 (period 3)": g(seed, 1, 3),
    "cardioid 2/5 (period 5)": g(seed, 2, 5),
    "cardioid 1/7 (period 7)": g(seed, 1, 7),
    "disc 1/3 (period 6)": g(g(seed, 1, 2), 1, 3),
    "1/3 of 1/3 (period 9)": g(g(seed, 1, 3), 1, 3),
}
worst = 0
for name, b in starts.items():
    S = []
    while True:
        try:
            b = g(b, 1, 2)
        except E.NoConvergence:
            break
        if b["radius"] < 1e-7: break    # stay one level above the 1e-8 floor
        S.append((b["period"], b["surprise"]))
    ext = S[-1][1] + (S[-1][1] - S[-2][1]) / (DELTA - 1)
    worst = max(worst, abs(ext - S_INF))
    print("%-26s " % name + " ".join("%d:%+.7f" % x for x in S[-4:]),
          " extrap %+.7f  diff %.1e" % (ext, ext - S_INF))
print("worst |diff| = %.1e  -> %s" % (worst, "REFUTED" if worst > 1e-5 else "survives"))
