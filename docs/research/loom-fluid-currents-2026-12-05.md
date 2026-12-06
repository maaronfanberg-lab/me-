# LOOM Fluid — Currents-only rebuild (2026-12-05)

Alex: "expand on this, get rid of the functions sucking up resources… get rid of the shape, let it fill screen."

## Changes
- Removed: collider engine (showers, tracks, Gargamelle/Hydrogen presets, Energy colour, Shower view), silk/bubble backdrop compositing, "Chamber shows" chip.
- New default view **Currents**: each copy rides its own point of liquid; drawn face-on, the periodic box spans the screen's long side (cropped on the short side), no tilt, no tiling (tiling made visible repeats).
- Flow and Evolve no longer change the view.
- Zoom in Currents held to 1–1.2 (below 1 the box edges show).
- Calm water keeps a quarter-tone (lift 0.25) instead of the palette's black end.

## Errors found and fixed
| check | number | result |
|---|---|---|
| tracers start uniform | f0: all 2000 qy≈0 (a later init line reset slot 12) | fixed: uniform in both axes |
| new copies (swarm grows) | cloned parent's tracer → duplicate threads | fixed: fresh point each |
| eddy cores empty | forward Euler spirals tracers outward | fixed: midpoint step; lit share 0.36 → 0.49 |
| page errors (headless Chrome, 390×780 @2x, 28 s) | 0 | pass |
| never black | mean brightness 0.155–0.167 | pass |
| parse.js | all scripts parse | pass |
| fps (dev machine only, not the phone) | fres 6: 53, fres 7: 51 | n/a on device |

## Trim (same evening)
Removed Slingshot, Chain, Phase, Weave views and Impact colour (Alex circled them). View row hidden (one view left); Flow view-drift guarded so it cannot loop on one view. Presets Glass/Alien/Bone no longer set a view; Bone colours by Swirl. Check (tools/loom-fluid/trim.py): each preset stays Currents, brightness 0.07–0.16, 30 s Flow stays Currents, 0 page errors.

## Swirls across + weak sliders (same night)
Alex: "these divide into a couple to a few large swirls… I'd like finer, denser, lots of smaller swirls; many sliders seem very weak."

Measured (tools/loom-fluid/spec.js, energy-weighted mean wavenumber kE ≈ swirls across the box): every fluid control at min and max gave kE 1.05–2.1. Nothing could make small swirls — 2-D turbulence's inverse cascade merges every stir into a few big vortices.

**Swirls across (new, 0–24):** ring stirring at |k|·L/2π ≈ k_f (random phase, white in time, Hermitian), plus the large-scale friction that halts the inverse cascade there, α = 1.2·(ε k_f²)^⅓ (arrest scale k_α ~ (α³/ε)^½; Boffetta & Ecke, Annu. Rev. Fluid Mech. 2012). ε ∝ k_f^-1.5 (∝k_f was fuzz, ∝k_f^-2 too still); big vortex stirrers fade ∝ k_f^-2; viscosity read as ν·(3/k_f)²; grid 128 above 9.
| ask k_f | 3 | 6 | 12 | 18 | 24 |
|---|---|---|---|---|---|
| measured kE | 2.4 | 5.7 | 11.8 | 17.5 | 22.8 |
k_f=16 holds kE 15.4–15.8 under ν, Γ, stirring, drag and radius extremes. Additive: k_f=0 bit-identical to before (0 pixels, 0 state values, 2 seeds).

**Weak sliders — causes found and fixed:**
- Tap step was one fine step (400 taps across Viscosity) → now 1/24 range per tap, 1/6 per double-arrow.
- With Flow on, a tap moved the centre but banded controls folded straight back into a fixed band (Drag stuck in 0.04–0.35), and non-banded ones slid back to their old target → tap now moves the band and target; hand-set controls skip Leaps.
- Ink was cancelled by auto-exposure → applied after exposure. Ink 0.3 → 2.7: brightness 0.12 → 0.30.
- Flow drifting Zoom / Vessel radius rescaled the picture and streaked trails outward (a star) → both, plus Ink and Swirls across, no longer drift. Evolve leaves Swirls across and detail alone.
- Zoom, Turn, Tilt, Auto-turn hidden in Currents (do nothing face-on). Strong controls gathered in an open "Liquid" group first.
Browser (390×780 @2x, headless): 0 errors; k_f 9: 54 fps, grid 64; k_f 16: 54 fps, grid 128 (dev machine only — phone unmeasured).
