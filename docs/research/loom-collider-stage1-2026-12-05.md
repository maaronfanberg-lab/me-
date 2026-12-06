# LOOM Fluid → collider + bubble chamber, stage 1 (2026-12-05)
Alex approved the plan: remove real gas + mixture, Weymouth, Nernst, Allen–Cahn and Euler's curve. Add collider physics,
combined with the fluid. Combination chosen: a bubble chamber (the chamber liquid is the fluid).
## Physics and sources
- Collision energy: √s from four-momenta, E=γmc², p=γmv; uses the centre-of-mass kinetic energy √s−(m₁+m₂)c² (special relativity).
- Running coupling: one-loop α_s(Q²)=12π/((33−2n_f)ln(Q²/Λ²)), n_f=5. Λ=0.0878 GeV fixed so α_s(M_Z)=0.1180 (PDG world average).
- Parton shower: angular-ordered final-state branching with Altarelli–Parisi splitting functions P_qq, P_gg, P_gq
  (Altarelli & Parisi 1977; Marchesini & Webber 1984 angular ordering). Uses α_s at k⊥=z(1−z)Eθ and cutoff k⊥≥Q₀.
- Lorentz force in B∥z: r = p_T/(0.3|q|B) (m, GeV, T). Integrated as an exact rotation, symmetric Strang step.
- Energy loss: Bethe–Bloch mean dE/dx with Z/A=0.5, I=80 eV, no density effect (PDG review, "Passage of particles through matter").
- Bubbles ∝ energy deposited. Lost momentum → force density in the liquid; vorticity source = curl. Bubbles advected by the fluid (RK2).
- Stage-1 stand-in, stated plainly: each final parton becomes one pion (quarks ±1 by flavour sign, gluons neutral). Stage 2 = Lund strings.
## Checks (tools/loom-fluid/colcheck.js, colstats.js)
α_s(M_Z)=0.1180 ✓ · √s boost-invariant to 1e-9 ✓ · √s → ½μv² for c→∞ ✓ · helix radius error 1.6e-5 m in 1.67 m ✓ (fixed:
first-order step drifted 0.7%) · dE/dx minimum 1.83 MeV cm²/g (expected ~2 for Z/A=0.5) ✓ · tracked range 1.194 m vs ∫dE/(dE/dx)
1.188 m ✓ · shower energy conservation 7e-15 ✓ · Sudakov no-emission 0.294 vs analytic 0.284±0.007 ✓.
Controls, by noticeable chamber statistics vs a 3-seed floor (block-image comparison is invalid for random events: its floor was 84%):
collisions/s → event rate 122%; c → particles per event 38%; energy scale → particles per event 61%; Q₀ → particles per event 43%;
B → median curvature 302%; density → energy deposited per event 96%; light speed → live tracks 457%; bubble life → bubbles 292%;
push → bubble drift 65%. All ≥3× seed sd and ≥25%.
Errors no check caught, now with checks: (1) machine-trail persistence turned drifting bubbles into hatched "sheets", so bubbles
got their own per-frame layer (live-page screenshot check). (2) exposure re-lifted the dimmed copies, so the fade is now applied after
exposure.
Headless browser: 32–42 fps, no errors. Detector view is dark by design (mean brightness ~0.01, tracks lit), never fully black.

## Look revision (2026-12-05, after "Don't like the look so far"; permission to study ChatGPT's builds)
Studied ChatGPT's loom-silk-cloud/open/smooth, Pulse Current, OMEF Silk. Shared language: thousands of fine strokes laid along
a flow, form from density, organic and asymmetric, restrained colour. Taste notes also on file: no star shapes, no symmetry.
Changes (drawing only; physics untouched, colcheck still 8/8):
- Each bubble is drawn as a strand: a short streamline traced back along the liquid's flow (4 steps of `strand`/4 seconds),
  tapering, brightness ∝ local flow speed² (SILK's rule).
- A strand brightens as it ages, (age/0.45·life)^1.6·(1−age/life), so the raw radial burst of a fresh shower stays dim and the
  liquid-bent memory of tracks dominates (removes the star look). Strands fade within 12% of the wall (no hard rectangle).
- Chamber views ease face-on under Flow, as the Fluid view did. Defaults: bubble life 6 s, strand 0.7 s, palette Ice,
  tracks push the liquid ×1 (was 0.25).
Headless: 26 fps (21.5 before skipping strands too faint to see), no errors, min brightness 0.018.

## Pace (2026-12-05, "It's very fast")
The chamber and the liquid used P.dt·P.sub per frame, which Flow drifts across 0.006–0.06 (10×). They now advance a steady
0.024·pace per frame. New control: Pace (default 0.3; Flow leaves it alone).
Measured on-screen speed (tools/loom-fluid/pace.js), track advance per frame: default 116 → 39 mm. Across Flow's extremes
29–271 mm before vs 31–39 mm now. Collisions per 300 frames 15 → 6. Pace 0.1 → 1.0 changes track speed 14 → 116 mm/frame.

## Currents (2026-12-05, "I'd like to see more of what's in the background")
The faint background lines are the formula's ~2,000 copies: each sits at its fluid tracer, so their trails trace the liquid's
currents. The chamber views had them at 8% after exposure. New: Currents brightness (default 0.4, was 0.08; Flow leaves it alone)
and a Chamber shows chip: Both / Currents (copies at full strength, no bubble strands) / Tracks (strands only).
Live check: Currents 0.043, Both 0.027, Tracks 0.013 mean brightness. Scripts parse, no errors.
