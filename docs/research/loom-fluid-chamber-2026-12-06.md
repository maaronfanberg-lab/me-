# LOOM Fluid — cloud chamber in the swirling cloud (2026-12-06)

Alex: "Think about what a swirling cloud looks like when using visuals and equations from CERN."

Charged particles cross the thermal-turbulence cloud as in a bubble/cloud chamber; droplets condense on their ionization, then ride the swirling gas and evaporate. Equations per 0.5 cm step:
- Lorentz force: turn κ ds, κ = 0.3qB/p (r[cm] = p[MeV]/3B)
- Bethe–Bloch (PDG) with T_max; electrons also lose E·ds/X₀ (bremsstrahlung)
- Highland multiple scattering
- knock-on δ electrons, dN/dx = ½K(Z/A)ρ z²/β² (1/T_min − 1/T_max), PDG kinematics
- γ → e⁺e⁻ conversions at scattered points (Bethe–Heitler sharing, opening ~ mₑ/E): two-prong V, never a star
- decays at rest: π⁺ → μ⁺ (4.12 MeV), μ± → e± (Michel x²(3−2x), 52.8 MeV max); π⁻ captured
- field follows the cloud: B = B₀·exp(½s·ω/ω_rms) (never reverses); tracks' lost energy heats the gas (feeds convection)
- bubbles nucleate at random points along each step (Poisson along the path)

## Checks
| check | number | result |
|---|---|---|
| Bethe–Bloch minimum, muon, ρ=1 | 4.101 MeV cm²/g at βγ 3.55 (PDG liquid H₂ 4.034 at ≈3.5; no density-effect term) | pass (1.7%) |
| Lorentz radius, 60 MeV/c, 1.5 T | 13.33 cm vs p/3B = 13.33 | pass |
| test harness divided by removed "points per frame" → black renders | fixed in render.js | fixed |
| field sign flip unwound spirals | fixed: exp form | fixed |
| old droplets smeared into hatched streaks | fixed: trail fade 0.7, not drifted by Flow | fixed |
| regular bead spacing | fixed: Poisson along the step | fixed |
| near-black (mean 0.01–0.02) | fixed: 2×2-px droplets, glow ratio 1.2:0.45 → 0.026–0.05 | fixed |
| browser errors / fluid resets | 0 / 0 | pass |
| fps (dev machine only): default 56, presets 50–57, Storm 34 (grid 128) | | n/a on phone |
