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
