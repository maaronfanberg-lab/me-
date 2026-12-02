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
