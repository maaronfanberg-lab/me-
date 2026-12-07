# Fluid Loom II — density and contrast (2026-12-06)

**Observed (Alex, screenshot):** "The screen gets so full that it's hard to see what's going on. Little contrast and it gets filled up so quickly."

**Cause.** 21,000 × density 1.4 ≈ 29,400 filaments, drawn additively with a 1.65 s trail and all in one blue family. The image saturated: luminance p10/p50/p90 = 42/78/128, with only 2 % of pixels dark.

**Change (rendering only; the Navier–Stokes solver is untouched):**
- Default filament density 1.4 → 0.45 (≈9,500 filaments); trail persistence 1.65 → 0.8 s.
- Each filament is coloured by the sign of the local vorticity at its position: ω ≥ 0 (counter-clockwise) cyan, ω < 0 violet. Brightness bins are kept.
- Default brightness 1.4 → 2.6 (range raised to 5).

**Result (tools/smash/fl2_contrast.py, 20 s, 375×667 @2x):** luminance p10/p50/p90 = 7/28/70, with 44 % of pixels dark (was 2 %). Neighbouring eddies separate by colour. 0 errors. All sliders unchanged and still available.

## Revision 3 — on top of the ChatGPT-side renderer (ab080f9f, 21:35)
"Very dark even with brightness up" was measured on that version: luminance p10/p50/p90 = 1/7/17, 97 % dark. Its exposure 1.85·(1−e^−x) flattens out, so Brightness stopped working, and its 0.6-px strokes fall below a device pixel on a phone. My earlier revision 2 above was never pushed: it conflicted with that commit and was set aside.
Change (their layered renderer and bounded trails kept): exposure = (0.5 + 0.9·Brightness)·(short-trail term); stroke width = max(1, canvas px per CSS px × 0.5); default Brightness 3 (range to 6).
Then default raised to 4.2 after "still dark" (likely a 10-min Pages cache, but brighter is safer) and a version label added to Settings. Result: Brightness 0.8 → 4/17/35; 2 → 5/23/47; 3 (default) → 19/60/106, 14 % dark; 4 → 12/53/98, 20 % dark. 0 errors.
