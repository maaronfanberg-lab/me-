# Fluid Loom II — density and contrast (2026-12-06)

**Observed (Alex, screenshot):** "The screen gets so full that it's hard to see what's going on. Little contrast and it gets filled up so quickly."

**Cause.** 21,000 × density 1.4 ≈ 29,400 filaments, drawn additively with a 1.65 s trail and all in one blue family. The image saturated: luminance p10/p50/p90 = 42/78/128, with only 2 % of pixels dark.

**Change (rendering only; the Navier–Stokes solver is untouched):**
- Default filament density 1.4 → 0.45 (≈9,500 filaments); trail persistence 1.65 → 0.8 s.
- Each filament is coloured by the sign of the local vorticity at its position: ω ≥ 0 (counter-clockwise) cyan, ω < 0 violet. Brightness bins are kept.
- Default brightness 1.4 → 2.6 (range raised to 5).

**Result (tools/smash/fl2_contrast.py, 20 s, 375×667 @2x):** luminance p10/p50/p90 = 7/28/70, with 44 % of pixels dark (was 2 %). Neighbouring eddies separate by colour. 0 errors. All sliders unchanged and still available.
