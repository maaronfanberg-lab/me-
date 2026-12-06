# LOOM Fluid — thermal turbulence engine (2026-12-05, late)

Alex: "Needs more layers of turbulence. Stop using pens and chain… use fluid force and system energy and thermodynamics."

## What changed
The formula machine (cart, striker, triple pendulum, point vortices, Boltzmann/info terms, heat of the machine) is gone. Every copy is a speck of liquid (midpoint advection). The liquid is 2-D Boussinesq flow, pseudo-spectral, periodic:

- ∂ω/∂t + u·∇ω = ν∇²ω − αω + ∂b/∂x + F,   ψ̂ = ω̂|k|^−a
- ∂b/∂t + u·∇b = κ∇²b + N²v − b/τ   (heating from below = homogeneous Rayleigh–Bénard, Borue & Orszag 1997; Newtonian cooling τ)
- Energy: dK/dt = ⟨vb⟩ + ε_stir − 2αK − ν⟨ω²⟩, shown live in Settings.
- **Layers of turbulence:** stirring rings at k_j = k₀·r^j (Ornstein–Uhlenbeck in time, memory 1.43/k_j; ε_j ∝ k_j^−1.5); α = 1.2(ε₀k₀²)^⅓ arrests the inverse cascade at the largest layer (Boffetta & Ecke 2012).
- Elevator modes (ky = 0, exact runaway columns of periodic convection) get friction/cooling 2N² — a tank's floor and lid stop them. Zero without heating.
- Colours from the liquid itself: Temperature, Swirl, Speed, Heat → motion (v·b).

## Checks
| check | number | result |
|---|---|---|
| convective growth vs dispersion relation (σ+α+νk²)(σ+1/τ+κk²) = N²kx²/k² | rel err 1.7e-5 (growth), 7e-8 (decay) | pass |
| inviscid, no heat: energy / enstrophy drift (low modes, 0.2 time) | −1.2e-4 / −1.9e-4 (old engine same test −1.0e-3 / −1.9e-3) | pass |
| heated: K − ⟨b²⟩/2N² conserved while K moves 9% | 6.9e-4 of K | pass |
| elevator friction broke the no-heat check | fixed: scales with N², off at N²=0 | fixed |
| hair from white-in-time stirring | fixed: OU stirring | fixed |
| dotted trails at high speed | fixed: points per frame rise so ≤ 2 px between points | fixed |
| browser 390×780@2x: errors / fluid resets | 0 / 0 | pass |
| fps (dev machine only): default, Convection, Calm | 60 (grid 64) | n/a on phone |
| fps (dev machine only): Storm / Lace (grid 128) | 39 / 46 | n/a on phone — the costliest presets |
