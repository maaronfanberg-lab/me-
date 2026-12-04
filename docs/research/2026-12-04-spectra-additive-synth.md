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
- Stage 2 (same day): Route and Mixer generators (copy/sum other layers' post-effect spectra; muted layers still feed them), Module generator (loads any preset's layers as inner layers, nestable 3 deep, inner vol/pan/pitch modulatable), SidechainFilter and Resonator spectral effects (log-frequency spectral-envelope interpolation), Wavetable generator (.wav single-cycle frames of 2048, decoded at the file's own rate, harmonic magnitudes by DFT), nested modulation (a route can modulate another route's amount), master-FX modulation by global sources (lfo1/2, chaos, noise, macros), computed block-synchronously on the main thread with the engine's own modulator math (shared engmath.js) and applied to AudioParams; offline renders apply it via OfflineAudioContext.suspend every 1024 samples.
- Stage 3: master-FX modulation moved into the engine: the worklet computes every modulated FX AudioParam value per block (global sources plus per-voice sources combined by Radical1's Global Modes: latest, max, min, average, velocity-weighted) and sends it on a second 32-channel output wired to the AudioParams, so live and offline renders are identical and sample-synchronous (replaces the main-thread modulator). "Effect module" spectral block runs any preset layer's effect chain as one block with a wet blend. Three presets for the new features (Zeta Resonator, Breathing Room, Bell Choir Module). "Measure this phone" benchmark in PLAY suggests a budget from a measured real-time factor with 40% headroom.
- Remaining difference from Radical1: starred controls are covered by macros.

## Validation (pre-delivery, headless Chromium; desktop only — no iPhone timing inferred)
- Engine: 22/22 (saw spectrum ≤2e-6 dB, pitch ≤0.0006 cents, stretch/primes/zeta ratios ≤0.05 cents, filter ≤7e-5 dB vs formula, distortion vs time-domain x+d·x² ≤7e-6 dB, π digits reproduced exactly as harmonic levels, resynthesis ≤0.011 dB, bit-identical output with disabled blocks / zero routes / FX off).
- Controls: 183/183 render, reach the live engine (hash echo) or live FX graph, and change the sound by ≥1 dB in some semitone band × time segment.
- UI: tap-only editors, drag-to-scroll does not change values, multi-touch/gliss/hold, route remapping on edits, preset save/load, file-input resynthesis, display partials match audio (0 cents, 2e-6 dB), 30-patch random fuzz (finite, ≤0 dBFS, deterministic), preset levels −4 dBFS.
- Desktop real-time factor 2.2× at 2048 partials. iPhone performance unmeasured: the in-app load meter and guard handle it.

## Stage 2 validation
- Engine 31/31: Route = source (difference ≤3.8e-5 only in the final release block, from the voice-end gain threshold), Mixer = sum (bit-exact), SidechainFilter yields 1/h² from saw×saw envelope (≤2e-5 dB), Resonator reproduces exciter spectrum through a flat body (≤1.4e-6 dB), Wavetable frames (sine frame: harmonics below −160 dB; saw frame ≤0.1 dB), nested modulation bit-identical to the equivalent direct amount, FX modulation lands (45 dB band change) and is deterministic and additive (zero amount = identical), Module = its inner layer (bit-exact).
- Controls 212/212; UI 19/19 incl. module loader, FX ◎ with live AudioParam motion, nested ◎ and cascade delete, layer-reference renumbering on delete, wavetable file input.

## Stage 3 validation
- Engine 33/33 (effect module bit-identical to the same chain inline; wet 0 identical to dry; global modes: latest=max when the newest note is loudest, max vs min 39.6 dB, average vs velocity-weighted 24.1 dB; FX modulation zero-amount output identical to unmodulated).
- Controls 223/223; UI 20/20 incl. benchmark button and all 17 presets at −4 dBFS chord peak.

## Stage 4 — DEMO tab
- Request: a press-and-listen demo of mostly popular styles, no Christmas music, Debussy welcome.
- Six tracks, every sound rendered by SPECTRA engines (one per part, all scheduled on the audio clock via a new `sched` message using absolute frames): Clair de lune bars 1–14 (Debussy, 1905, public domain) plus five original compositions in familiar styles (synthwave, piano ballad, funk, lo-fi, dance-pop). Pop pieces use common chord progressions with newly written melodies; no existing song is reproduced.
- Debussy source: Mutopia Project LilyPond edition (public domain, typeset by Keith OHara, Mutopia-2010/12/21-1778), parsed by apps/spectra-dev/demo/lyparse.py. Checks: every one of the 4 staff voices sums to exactly 9/8 in each of the 14 bars; the opening is the F4–A♭4 third; same-pitch notes written in two staves are merged so a note-off never cuts a sounding duplicate.
- New engine feature: per-layer key zones (keyLo/keyHi), used for the drum kit (kick 36, snare 38, hats 42/46).
- Validation: all tracks finite, peaks −1.2 to −1.8 dBFS, RMS −15 to −18 dB (Debussy −23.5 dB, it is marked pp), no silent half-second after the first note, desktop real-time factor 4.8–9.3× (iPhone unmeasured). Live: 5 engines start, partials appear in the display, Stop removes every engine. Regression: engine 33/33, controls 225/225, UI 20/20.

## Post-change criteria
Success: plays on Alex's iPhone with no dropouts at default budget, guard rarely engages. Failure: dropouts, guard constantly active, or controls that do nothing on device → revise.
