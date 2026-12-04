# SPECTRA — additive synthesizer (Radical1-style) for iPhone

## Observed problem / request
Alex asked for an iPhone web app similar to Sound Radix Radical1: on-screen keyboard, full polyphony, the "true" math angle, every stage built and tested before delivery.

## Sources (accessed 2026-12-04)
- Sound Radix, Radical1 product page, release notes (v0.9.7, 2026-09-03) and User Manual v0.9.5 (first-party): layers → generator → spectral effect blocks, modules, audio FX, modulators, formula language, MIDI FX.
- DATABROTH Radical1 review; Synth Anatomy, Sound On Sound, KVR coverage (secondary, feature discovery only).
- Riemann zeta zeros: computed two ways (Euler–Maclaurin zeta on the critical line + Riemann–Siegel Z with C0/C1 terms), cross-checked against published values (Odlyzko tables): max error 3.3e-10 for the first 10 zeros; the two methods agree within 2.5e-3 for all 128 (RS truncation).
- π digits by Machin's formula, e by its factorial series (integer arithmetic); primes by sieve.
- Attractors use standard published parameter sets (Lorenz σ=10 ρ=28 β=8/3; Rössler 0.2/0.2/5.7; Thomas b=0.208186; Aizawa 0.95/0.7/0.6/3.5/0.25/0.1), RK4.
- YIN pitch estimation (de Cheveigné & Kawahara 2002) for sample resynthesis; harmonic amplitudes by Hann-windowed single-bin DFT at h·f0.

## Implementation mapping
- `apps/spectra.html` single file. AudioWorklet oscillator bank (complex-rotator sines, per-partial linear amplitude ramps, control rate = 128-sample quantum). Spectra built per voice per block from generator + ordered spectral effects; master time-domain FX on native Web Audio nodes; always-on safety limiter.
- Generators: Basic, Shaping, Draw, Formula, Noise, Primes, Zeta zeros, Digits (π/e), Attractor (Lorenz/Rössler/Thomas/Aizawa/Logistic), Sample (resynthesis).
- Spectral effects: morph filter, StretchTune, HarmonicDetune, Transpose, Unison, Distortion (exact magnitude spectrum of x+d·x²), Noisify, spectral comb, Amplitude, Formula FX.
- Modulators: 2 ADSR, 2 LFO, live Chaos attractor, 16-step MSEG, smooth noise, velocity, key, per-note random, touch-Y, touch force, 2 macros; unlimited routes, live position markers on every modulated control.
- Arpeggiator, mono/glide, A4, Just 5-limit tuning, CPU budget + automatic guard with on-screen notice.
- Not built (documented gaps): Modules/Route/Mixer blocks, Resonator/Sidechain blocks, wavetable files, nested modulation, modulation of master FX.

## Validation (pre-delivery, headless Chromium; desktop only — no iPhone timing inferred)
- Engine: 22/22 (saw spectrum ≤2e-6 dB, pitch ≤0.0006 cents, stretch/primes/zeta ratios ≤0.05 cents, filter ≤7e-5 dB vs formula, distortion vs time-domain x+d·x² ≤7e-6 dB, π digits reproduced exactly as harmonic levels, resynthesis ≤0.011 dB, bit-identical output with disabled blocks / zero routes / FX off).
- Controls: 183/183 render, reach the live engine (hash echo) or live FX graph, and change the sound by ≥1 dB in some semitone band × time segment.
- UI: tap-only editors, drag-to-scroll does not change values, multi-touch/gliss/hold, route remapping on edits, preset save/load, file-input resynthesis, display partials match audio (0 cents, 2e-6 dB), 30-patch random fuzz (finite, ≤0 dBFS, deterministic), preset levels −4 dBFS.
- Desktop real-time factor 2.2× at 2048 partials. iPhone performance unmeasured: the in-app load meter and guard handle it.

## Post-change criteria
Success: plays on Alex's iPhone with no dropouts at default budget, guard rarely engages. Failure: dropouts, guard constantly active, or controls that do nothing on device → revise.
