# LOOM Fluid 3D — research record (2026-12-03)

## Observed problem
LOOM Fluid (`apps/loom-fluid.html`) runs a 2-D vorticity fluid (128², pseudo-spectral) on the CPU in a Web Worker.
Alex asked for a live 3-D fluid on the phone, as detailed as possible. He wanted visible spinning vortices that
interact, collide and do strange things, spectral/prismatic colour, and real equations (fluid dynamics, particle physics,
statistical models, and his own formulas remixed). It should evolve slowly and never stop.

He ruled out two alternatives along the way. A GitHub-rendered film or slow GitHub-hosted run was rejected: it would take
minutes per frame. The 2-D 512² GPU port was superseded by the 3-D request.

## Research question
Which 3-D incompressible-flow method gives true equations and runs live in WebGL2 fragment shaders on a phone GPU
(no compute shaders), and how can it be verified against an independent reference?

## Sources (primary where possible)
- Stam, *Stable Fluids*, SIGGRAPH 1999: semi-Lagrangian advection and pressure projection.
- Fedkiw, Stam & Jensen, *Visual Simulation of Smoke*, SIGGRAPH 2001: vorticity confinement f = ε h (N × ω).
- Selle, Fedkiw, Kim, Liu & Rossignac, *An Unconditionally Stable MacCormack Method*, J. Sci. Comput. 2008: MacCormack advection with a clamp limiter.
- Govindaraju et al., *High Performance Discrete Fourier Transforms on Graphics Processors*, SC 2008: Stockham radix-2 GPU FFT.
- Allen & Cahn 1979 (phase field); Butler–Volmer kinetics with the Nernst potential (electrochemistry texts); van der Waals reduced equation of state.
- Wyman, Sloan & Shirley, *Simple Analytic Approximations to the CIE XYZ Color Matching Functions*, JCGT 2(2), 2013, multi-lobe fit (coefficients checked against a published implementation).
- Airy thin-film reflectance (standard optics); Cauchy dispersion n(λ) = A + B/λ².
- Jimenez, *Next Generation Post Processing in Call of Duty: Advanced Warfare*, SIGGRAPH 2014: bloom down/up-sampling filters.
- Narkowicz 2015: ACES filmic tone-curve fit.
- Taylor–Green Re = 1600 benchmark (HiOCFD case C3.5; Brachet et al., JFM 130, 1983). It was considered for a spectral variant, which was dropped when the method changed.

## Findings and decisions
- **Pressure.** On a periodic box the discrete Poisson equation for central differences has the exact symbol −Σ sin²(k_a h)/h².
  A GPU FFT solve therefore projects to round-off. This is better than Jacobi iteration and costs about as many passes
  (2·Σlog₂n_a + 1).
- **Advection.** MacCormack with RK2 back-trace and clamping is unconditionally stable and much less diffusive than plain semi-Lagrangian.
- **Coriolis.** The term −2Ω×u with Ω ∥ ŷ is applied as an exact rotation of (u_x, u_z) by 2Ωdt, so it can't add energy. Explicit Euler would add it.
- **Buoyancy.** Buoyancy comes from the van der Waals density of the local state relative to the environment gas at the same height
  (environment T falls with height by the "lapse" setting). The molar volume comes from Cardano, the same formula LOOM's `cardano(n)` uses,
  with the trigonometric form when there are three roots. The liquid root is used where φ > 0 and the gas root where φ < 0.
- **Condensation.** The saturation temperature uses ln p_r ≈ 4(1 − 1/T_r). **This is an approximation, stated as such.**
  It is not a Maxwell construction.
- **Storms.** The storms are the exact Lagrangian equations of a planar triple pendulum, integrated with RK4. Each bob moves a storm from a
  home position, spins the fluid by its angular velocity, tilts the spin axis along its motion, and heats the fluid at a rate set by the
  Weymouth law exponent 0.555.
- **Particles.** The particle update is the exact Ornstein–Uhlenbeck step for Stokes drag in a locally frozen flow. Its Maxwell–Boltzmann
  jitter has variance T. Particles are reborn inside the storms (streaklines) or uniformly.
- **Colour.** Spectral colour is an imaginary mapping: wavelength comes from the particle's storm of birth plus age drift, or from local
  helicity. The colour of each wavelength is real CIE colour. Thin-film colour is real Airy interference over the spectrum.

## Contradictory / limiting evidence
- Central-difference projection leaves Nyquist checkerboard modes untouched (sin = 0 there). That is standard for collocated grids.
  MacCormack's clamp damps them, but a staggered MAC grid would remove them.
- Explicit diffusion has a stability limit. Viscosity, heat diffusion and phase mobility are capped in code at 80% of the limit.
- The periodic vertical axis means "up" wraps. The buoyancy reference is the local environment, so the mean force is near zero,
  and drag bounds any drift.
- Device performance can't be inferred from the development machine (SwiftShader on CPU). Auto detail measures frame time on the device
  itself and picks the grid, particle count and volume resolution.

## 10-level gate (summary)
1. **Observed:** the user's request, plus the current 2-D app's limits.
2–3. **Foundational and current methods:** listed above.
4. **Natural behaviour:** n/a (not a human-behaviour model).
5. **Mechanism:** real PDEs and ODEs, not imitation.
6. **Competing approaches:** spectral 3-D (too many FFTs per step), vortex particles (N² cost), Jacobi pressure (inexact).
7. **Limitations:** listed above.
8. **Transfer:** WebGL2 without compute is handled with a 2-D atlas and fragment-shader passes.
9. **Mapping:** new file `apps/loom-fluid-3d.html`. `apps/loom-fluid.html` is untouched and serves as the fallback.
10. **Validation:** below.

## Validation criteria (set before the runs) and results
These are in `tests/loom-fluid-3d-verify.py` and `tests/loom-fluid-3d-controls.py`, and run in CI via `.github/workflows/loom-fluid-3d-verify.yml`.
- One full GPU step vs the CPU float64 reference (`tests/loom-fluid-3d-ref.js`, which uses bisection for the vdW roots and a plain DFT
  for pressure): max error/max below 1e-3 and rms below 1e-4.
- Divergence after projection, rms(div)/rms(grad): below 1e-5.
- GPU FFT vs direct DFT: below 1e-5.
- Particle step vs CPU: below 1e-4.
- Determinism: bit-identical on rerun.
- NaN injection: the app recovers and the picture is not black.
- Triple pendulum: energy drift below 1e-6 over 60 s. Its small-swing characteristic polynomial matches λ³ − 9λ² + 18λ − 6.
- vdW Cardano vs bisection: below 1e-9 away from the critical point, plus a residual check.
- Every control, min vs max from the same state: mean |Δ| ≥ 1.5/255 or ≥ 2% of pixels changing by more than 10/255. Fast controls get 0.5 s,
  thermal/phase/particle-birth/trail controls get 3 s.
- Combinations: random full-range settings and Flow at Fast/Full with leaps. Pass means no NaN resets, divergence below 1e-5, a non-black
  picture and less than 25% white.
- **Post-change:** frame rate and look on Alex's phone. Pending (stats overlay: Settings → Stats).

## Results (local SwiftShader and GitHub Actions)
- **GPU step vs CPU reference:** max err/max 2.7e-7 and rms 1.1e-7 for velocity and θ; 1.5e-6 and 7.6e-8 for φ, c and ink. Pass.
- **Divergence after projection:** 2.9e-7. Pass.
- **FFT vs DFT:** 1.2e-7. Pass.
- **Particles:** 2.2e-7. Pass.
- **Determinism:** bit-identical. Pass.
- **NaN injection:** recovered, mean pixel 45. Pass.
- **Pendulum:** drift 6.8e-8; polynomial matches to 3.9e-12. Pass.
- **vdW:** agreement 2.0e-11, residual 2.8e-12. Pass.
- **Random combinations and Flow (900 frames, leaps):** 0 resets, darkest frame mean 47. Pass.

### Errors caught, fixed and given checks
- **Error no local check caught:** on the CI runner's SwiftShader build, approximate shader sin/cos gave FFT error 7.7e-5 and divergence 8.7e-5,
  both over the 1e-5 limit. Fixed: twiddles, Poisson eigenvalues and the Coriolis rotation now come from double-precision tables and uniforms.
  The CI run on a second GPU stack is now part of every change.
- **vdW check, first run:** failed at 0.85. The test was at fault: the reference's root scan stepped over closely spaced roots. Fixed with a
  finer scan below v = 3. The critical point (a triple root, conditioning ε^⅓) is excluded from the agreement check and covered by the residual check.
- **Controls:** Turn compared −180° with +180° (the same view), so it now compares −180° with 0°. Auto-turn ran only in the app loop, so it was
  moved into the engine step (it is deterministic there). Chemistry (k, z, β) and spectral drift had too little visible effect with the Iris
  palette, so the species c now also shifts particle and vortex colour; they are tested in the 3 s group.

### Colour (Alex's request, 2026-12-03)
The default palette is measured from reference photos he supplied:
- **Full photo:** balanced to its white lace and pillow. It gives slate-blue #546a96 → #7081ae.
- **Warm-lit crop:** balanced to the sclera. It gives sea-glass #637976 / #526561.
- **Near-neutral iris pixels:** silver #cbd2de.

The tone curve is hue-preserving, so the palette is not bleached to white. Spectral colour remains as an option.
- **Colour drift with age was removed as a control.** With the Iris palette (low chroma), changing it from 0 to its maximum moved the
  picture by only 0.92/255 mean and 1.8% of pixels, under the visible threshold. It failed on CI with maxima of 120 and 600 nm/s and failed locally at 200. It passed only once,
  locally at 300 nm/s, by a hair (2.2% of pixels against the 2% threshold).
  The drift stays fixed at 28 nm/s. Its range was not changed further.
- **Error caught before commit:** a GLSL `//` comment swallowed the statement after it on the same line, the shader failed to compile and the
  app fell back to 2-D. The test harness failed immediately, and no comment now shares a line with following code.
- **Particle light 2.4 (raised to help the drift control) was a mistake.** Bright particles took over the exposure, and five fluid controls
  (drag, viscosity, tilt, wander speed, buoyancy) fell under the threshold on CI. Reverted to 1.6, where they passed. The control tests now
  run on every change, so a balance shift like this is caught.

## Revision 2026-12-03 evening (Alex: "some settings, like particle size, should stay where I set them, or the quality is inconsistent")
- **Held controls (new).** Every control row has a Held/Drift button. Flow never moves a held control. Any control Alex changes becomes held
  at once. These start held: particle size, streak length, particle light, time step, bloom, prism dispersion and exposure. Held values are
  remembered on the device.
  - Check: with nothing held, Flow is bit-identical to Flow without the feature (0 differing values over 1,500 frames).
  - Check: held controls moved 0 times; an unheld one moved in all 1,500 frames.
- **Auto detail now settles once and stays.** Grid, particle count and volume resolution are chosen from measured frame time. They are then
  locked and remembered on the device. They step down only after three straight measurement windows below 24 fps.
- **Settings rows.** The control's name now sits on its own line above its buttons. At 360 px wide the names were cut off.
- **View is Alex's choice (2026-12-03, 18:08).** Flow no longer switches between Box and World. The view changes only from the View buttons,
  and the choice is remembered on the device.
  - Check: 0 frames off the chosen view in 20,000 Flow frames.
  - Control: when view is not held, Flow still switches it (2,729 frames), so the check can detect a switch.
