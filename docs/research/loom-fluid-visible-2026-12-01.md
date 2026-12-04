# LOOM Fluid — make the fluid visible (2026-12-01)

**Observed problem.** The fluid was drawn only in the Fluid view, and its settings changed the image by only 5–25%.
**Root cause found.** Under Flow the vessel radius `Rd` drifts, and `fluidRun` rebuilt the fluid whenever the box size `L = 2·Rd` changed,
so the fluid restarted **every frame**. Measured with Rd drifting: rms vorticity stayed pinned at its start value of 0.95, and peak speed fell from 0.59 to 0.18.

**Changes (apps/loom-fluid.html)**
1. `fluidResize`: when the box size changes, keep the Fourier coefficients and rescale the wavenumbers (the pattern stretches with the vessel). After: rms vorticity 1.6–1.9, peak speed 5–8.
2. Vorticity backdrop behind every view (`backdrop`), composited with 'screen' so it can only brighten. Sign of ω picks a palette end; |ω| uses a log brightness curve (median |ω| ≈ 0.1 rms, cores ≈ 5 rms).
   It draws a Gaussian-filtered copy (`wd`, σ = 1.5 cells) so grid ringing from point stirs isn't shown. In the Fluid view it follows the tracers' framing.
3. Flow: the Fluid view counts twice in the view draw; entering it brings the "Currents" look (Swirl/Vorticity colour, often Aurora) 60% of the time. Glow, viscosity and drag drift within lively bands. Added a "Currents" preset.
4. Ranges: viscosity up to 0.08, drag up to 1.5; chain-stir gain ×4. Default fluid grid is 64² (128² still selectable).
5. Left out: "fluid carries the ink". The pixel-advection version cost 50 ms/frame. The warp-map version didn't beat the chaos floor (0.97×).

**Validation (tools/loom-fluid/)**
- additive.js: ink layer bit-identical to the original at the old grid with matched stir gain (0 of 172,800 values differ, Slingshot and Fluid views).
- effect.js: each fluid setting at both ends vs a one-step-nudge chaos floor, on 8×8-px blocks of the final composite. All 14 checks ≥ 1.5× floor (lowest 1.58×). Mean brightness ≥ 0.18.
- flowlook.js: time Flow spends in Fluid + Swirl/Vorticity went from 1.8% to 6.1% (with Aurora: 0.29% → 2.69%).
- Headless Chrome, 390×780 @2×: 26.2 fps (original 22.2), no console errors. Phone speed not measured.

## 2026-12-02 — Fluid view toward the "fl4" look (lace of filaments, face-on)
- `fluidRegrid`: a change of fluid detail keeps the field (shared Fourier modes copied, ×n² scale). 64→128→64 round trip: exact (0 error). rms ω carried across (1.37 → 1.36; before, it fell to 0.45).
- Flow uses the 128 grid while the Fluid view is ≥ half the picture, and holds that view longer (40–80 s nominal).
- Fluid view seen face-on under Flow: tilt and auto-turn fade out, and the turn eases to the nearest face-on angle.
- Fluid view framing = the fluid box itself (isotropic, σ = L/√12). Per-axis fitting stretched vortices into slivers when tracers bunched.
- Fog-guard rebirth keeps each copy's own tracer, so it no longer herds the tracers into one column (spread 0.5–0.7, was one column).
- Backdrop in the Fluid view: 70% strength, faded out beyond the box edge.
- Speed: fluid now 2 frames behind the machine, so they run in parallel; fluid CFL 0.6 → 1.0 (0 resets in 1,800 fast-drifting frames, rms ω within 4%).
  Headless Fluid view at 128: 13–24 fps (was 8–13). The fall tracks Flow growing the swarm 1,800 → 2,430 copies and substeps 4 → 7. Other views ~26 fps. Phone not measured.
- Worker vs no-worker: identical (max state difference 0 over 240 frames, including a 64→128 switch).
- Effect check, Fluid view: all 7 settings ≥ 2.3× the chaos floor. Mean brightness 0.043: the box framing leaves dark margins; dim but never black.

## 2026-12-04 — Silk layer (after ChatGPT's SILK, apps/loom-sarah-3d.html)
- What SILK does (read from its code): ~18k particles ride the fluid. Each is drawn as a crisp one-pixel hairline
  along its own velocity, brightness ∝ speed^contrast, persistence 0.88, tone (1−e^−x)^0.62, reduced-resolution buffer.
- LOOM Fluid's Silk: the same rules on LOOM's own fluid (RK2 on fl.ux/uy, periodic box, backdrop's screen map;
  follows the Fluid view's framing). White, or Spin colour (sign of ω picks a palette end).
  New controls: Silk threads, Thread length (s of flow), Silk persistence, Silk count (k; Flow leaves it alone).
  Show: Both / Fluid / Silk / Machine.
- Backdrop glow range raised (k 0.42 → 0.75·glow, ×1.8 in the Fluid view) so glow still reads under the silk.
- Checks: brightness metric plus a new texture metric (edge energy per 8×8 block), vs chaos floor. All 11 fluid
  settings pass in the Slingshot view (≥1.5×); in the Fluid view, 9 passed first time, and thread length and glow
  pass after the fixes above. Worker vs sync identical (0).
- Error no check caught: a code comment swallowed the silk pixel loop. The harness composes its own image, so it passed
  while the app drew nothing. New standing check: the in-app Silk-only mode must light the screen (brightness > 0.05).
  Now 0.17–0.20.
- Speed (headless): 15–19 fps with silk vs ~26 without. Silk threads = 0 removes the cost. Phone not measured.
