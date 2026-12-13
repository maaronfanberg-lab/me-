# Atelier (Iris build) — research record

Date: 2026-12-09. App: `apps/atelier.html` (+ `atelier-dsp.js`, `atelier-worklet.js`, tests in `atelier-test.js`).

## Observed problem
Earlier spatial processors in this repo (Pocket Spatial matrix mode) made bass muddy or broke the receiver's bass channel. The owner wants an Atelier-style modular environment for ordinary music: bass kept intact, per-frequency-region spatial and granular treatment, sub-millisecond interchannel delays, and coherent evolving modulation, playable from an iPhone via Audius.

## Research question
Which GRM Tools Atelier mechanisms can be reproduced from documentation, and which design choices keep bass and stereo integrity?

## Sources (opened 2026-12-09)
- GRM Tools Atelier developer docs: https://mqtthiqs.github.io/at-doc/ (modulation, multichannel, snapshots, all module pages).
- GRM version history: https://grm.tools/en/download-grm-atelier
- 4ms Tapographic Delay firmware (Puech, MIT): https://github.com/4ms/tapographic-delay
- J. O. Smith, Physical Audio Signal Processing and Spectral Audio Signal Processing (dsprelated.com freebooks).
- Full investigation: the "GRM Tools Atelier — Technical Investigation" report (same date).

## Findings used
- Atelier: serial processors; loop-free modulation graph; per-connection depth −200…+200 %, summed and clamped; polyadic = independent state per destination instance; fanning/folding unit→channel assignment; Spread 0–100 %.
- Band is linear-phase FFT with additive bands; its dry path must be delayed by the FFT latency or Mix comb-filters bass.
- Time feeds the sum of taps back through a soft clipper, with channel rotation.
- Comb mid-loop pickup cancels even harmonics.

## Contradictory / limiting evidence
Atelier's internals (FFT size, interpolation, soft-clip curve, random distributions, update rate) are unpublished. Every such choice here is Iris's and is labelled in code, not claimed to match Atelier.

## Gate result (levels 1–10, concise)
1 observed problem: owner reports of bass damage. 2–3 foundational/current: Smith, Schroeder, WSOLA, Linkwitz–Riley crossover theory; GRM first-party docs. 4 natural behaviour: n/a (not a conversation change). 5 mechanism: implemented the documented mechanisms, not imitations. 6 competing explanations: bass damage can also come from receiver bass management; the bass guard addresses only the processing side. 7 limitations: no Atelier measurements possible (no installation). 8 transfer: desktop-plugin behaviour mapped to Web Audio at the browser's sample rate. 9 mapping: see file list above. 10 validation: below.

## Iris additions beyond Atelier (deliberate)
- Bass guard: LR4 split at 40–250 Hz; mono bass bypasses processing and is delayed by the exact chain latency.
- Per-processor lane selection with latency padding for unselected lanes.
- Band "bands to L/R pairs" assignment so stereo survives band splitting.
- Seeded randomness saved with the patch (Atelier does not save random state).

## Validation criteria and pre-deployment results (node apps/atelier-test.js; 36 core checks, 51 with regressions)
- Bypass bit-identical: max diff 0.
- Band declared latency 2047 = measured 2047; Mix 50 % gives one aligned impulse; 4-band split sums within 0.024 dB.
- Time delay error ≤ 0.08 µs from 0.001 ms to 10 ms at 1 and 8 kHz; level loss ≤ 0.25 dB at 8 kHz.
- Comb tuning within 0.01 cents (55/220/1760 Hz); T60 2.00 s for 2 s set; Phase 100 % puts even harmonics 48 dB down.
- Pitch shift within 0.13 cents (+12, −7, +5 st).
- Bass guard flat within 0.024 dB with latency-bearing chains and lane subsets.
- Same seed → bit-identical; polyadic instances independent; Peak 40 % × 16 → 6.50 mean (expect 6.4); Agitation cyclic 1.963 Hz at 2 Hz set.
- 40 random hot patches: no NaN/Inf; limiter peak 0.8912 (ceiling 0.891).
- CPU on the dev machine only: ~5.5× realtime for a heavy 4-lane patch. Phone performance is unmeasured.

## Independent review and fixes (same day)
A separate reviewer found 20 defects the first test suite missed; all were fixed and each now has a regression test (51/51 pass):
modulator state keyed by id+type and reset per patch (a reused id crashed the audio thread); Play voice spawning bounded (could loop forever) and single-shot end fixed;
un-bypass and unit replacement start clean (stale audio replayed); bass-guard buffer 65536 samples with crossfaded latency changes; Comb Warp coefficient limited so the fundamental stays in tune to 4 kHz;
per-unit state keyed by stable unit ids; Agitation timing recomputed every block with remainder carried in seconds; boolean modulation thresholds the summed value;
per-block linear ramps on gains, mix and Comb loop length; limiter attack settles inside the lookahead with a final clamp; Gain distance buffer always written; Pitch feedback soft-clipped; Viz reports its own lanes; UI resets morphs and ids on patch replacement, validates imports, Fire triggers on tap only.
Known remaining limits: modulator instances follow unit order, so removing a middle unit shifts which random state drives which unit; Pitch's granular wet path is not latency-compensated (inherent to delay-based shifting); phone CPU unmeasured.

## Test campaign (stage 2, same day)
Run `node apps/atelier-test.js` (52 checks) and `node apps/atelier-audit.js` (results in `apps/atelier-audit-results.json`).
- Synthetic song (kick, bass line, stereo chords, hats) through all 7 factory patches: bass level within 0.09 dB on the music patches, bass L−R −49 to −53 dB (mono), mono-sum change ≤ 0.1 dB, no limiting except the kick demo, HF click energy ≤ −77.8 dBFS.
- Every processor control at 0 and 100 % vs default: 83/83 audible (≥ 0.5 dB spectral change or difference signal within 30 dB). Every modulator parameter changes its signal: 23/23.
- 60 random chains (2–5 modules, all three modulators, modulator→modulator, lane subsets, 2/4/8 lanes): no NaN/Inf, peak ≤ 0.891.
- Browser (headless Chrome, phone viewport): 118/118 controls change value and reach the engine; 277 wires (every modulator × target × parameter) leave the engine running; swipes starting on buttons or cursor areas scroll the page and change nothing.
Fixes from this stage: Band FFT frames staggered per lane pair (8-lane p99 block time 1.10 → 0.45 ms on the dev machine, latency unchanged, verified per lane); Time Bandpass now spreads filtering over its whole range (was saturated at 33 %); on-device load meter added (worklet times itself; warning above 85 %).
Limit: Chrome CPU throttling does not slow the audio thread, so phone CPU still cannot be simulated; the in-app load meter measures it on the device.

## Stage 3 (same day): Time Speed, oscilloscope, recorder, Play import, snapshot modulation, live values
- Time Speed: Speed 1× is bit-identical to the stage-2 engine (max diff 0); Fade 0 keeps pitch (440.00 Hz at 0.5× and 2×) and scales delay (100 ms → 200.10 ms at 0.5×); Fade 300 ms repitches by 1/speed (880.0 / 220.0 Hz); speed switching joins without a click (step 0.02 vs 0.04 in-signal); 4×/1 s grains/10 s delay cannot wrap the buffer.
- Viz oscilloscope (10 s ring, free/edge/autocorrelation; autocorrelation reads 220.2 Hz on 220 Hz), output recorder (valid stereo 32-bit float WAV, share or send to a new Play), Play file/track import, modulatable snapshot selector (agitation flips snapshots 1↔2), live modulated-value markers.
- Re-run: 62/62 engine checks; audit 0 flags; browser: 127/127 controls reach the engine, 301 wires, scroll-safe, no page errors.
- Independent review of stage 3 could not run (usage limit reached mid-review); queued for the next session.

## Stage 3 review fixes and Stage 4 (Space), same day
Independent review of stage 3: 4 major, 6 minor, all fixed with regression checks — UI recall to a snapshot with fewer units stopped the drawing loop (now re-renders; rows guard missing units); leaving Speed with Fade on clicked (now crossfades from the grain's real position; join 0.0065 vs 0.0131 in-signal); outgoing grains could lag 127 % of the buffer (reserve doubled; now ≤ 99.95 %, check fails on the old engine); dry path misaligned 2 samples after Speed (one shared counter; error 0); saved lastSnap could auto-recall on reload; scope work uncounted on the audio thread (cheaper autocorrelation, cached while paused, counted in the load meter, 7.5 Hz requests); trigger-lane label on lane subsets; per-block closure/array allocations; Play record button state; recorder memory (WAV built straight from chunks).
Space (Iris addition, research basis: Kendall 1995 decorrelation; mid/side): M is only delayed, so L+R is exact for any setting (error 8.9e-8); side reshaped per band with zero-phase FFT masks that sum to 1 (a first IIR-crossover version was rejected: its phase flips the side 180° at the crossover, which would throw a hard-left source right). Results: defaults = exact 2047-sample delay; high width 0 removes 10–18 kHz side by 143 dB with lows unchanged (0.00 dB); high diffuse takes highs' L/R correlation to 0.00 while lows stay 1.000; a hard-left source stays ≥ 12 dB left in every 1/3-octave band; 11/11 controls audible (sweep now also judges the stereo image via the side signal, since a spatial control can reshape the image while barely changing the full mix).
Totals: 71/71 engine checks, audit 0 flags, browser 139/139 controls, 337 wires, scroll-safe, no page errors.

## Stage 5 (same day): iPhone playback, fair A/B, undo
Sources (opened 2026-12-09): WebKit bugs 237322 and 251532 (WebKit engineers: `navigator.audioSession.type = 'playback'` stops the ringer switch muting Web Audio, iOS 17+); WebKit bug 261554 (AudioContext still suspended in the background even with 'playback'; fixed in iOS 17.1, regressed after); MDN Audio Session API.
- Audio session set to 'playback' before audio starts; lock-screen metadata and play/pause/next/previous (Media Session); auto-advance; recovery when iOS interrupts (resume on return, rebuild the context at the same track position if resume never settles). Background playback with the screen locked is not guaranteed on iOS (open WebKit bug) — to be checked on the phone.
- Match loudness: output held at the input's 3 s level (±12 dB range, 2 s glide) for fair A/B. Off: bit-identical to stage 4. On: a +12 dB chain lands at +0.12 dB, a −12 dB chain at −0.02 dB.
- Undo/redo (60 steps; morphs fold into one step).
Totals: 74/74 engine checks; browser 139/139 controls, 337 wires, scroll-safe, no page errors; undo/redo, match, lock-screen metadata and audio rebuild verified in the browser.

## Stage 6 (2026-12-10): Evolve
Owner reported the app works on his iPhone and keeps playing with the screen locked (stage 5 gate).
Evolve: every unlocked control drifts around a home value as an Ornstein–Uhlenbeck process, exact discretisation x' = h + (x − h)e^(−dt/τ) + σ√(1 − e^(−2dt/τ))·z (seeded), σ = 0.2 × Amount, τ = 10 s – 30 min. Excludes locked controls, switches, integer controls, the snapshot selector and Viz; feedback capped at 85 %.
Checks: spread 0.0782/0.0789 for σ 0.08 and lag-τ autocorrelation 0.355/0.360 (1/e = 0.368) at 100 ms and 500 ms steps (rate-independent); 44 targets on a factory patch, none wrongly included; deterministic per seed; in the browser 8/8 eligible controls drift, the locked one holds, updates arrive batched (one message per tick), Stop freezes, Back to home returns exactly (difference 0). Totals: 78/78 engine checks, 141/141 controls, 337 wires, scroll-safe, no page errors.

## Post-change result
Pending the owner's listening test on iPhone through Audius.

## Stage 7 — review of Evolve, and modulator state that follows its unit (2026-12-10)

Independent review of stage 6 (3 major, 6 minor, 3 nits); every item fixed, each with a measured check:
- Clamping at 0/1 acted as a reflecting wall, pushing edge controls inward (home 0 → mean 0.153 at Amount 100%). Now the spread narrows to a third of the distance to the nearest edge, and a control at an edge holds still. Measured mean vs home for 0, 0.02, 0.1, 0.5, 0.95, 1: worst error 0.0006 (pass < 0.005).
- Evolve could reach special values (Comb decay ≥ 0.98 = infinite sustain, pitch 0 = −∞, dB 0). Each control now walks in a safe range: inf params ≤ 0.97, ninf/dB params ≥ 0.002. 9 such controls walked at Amount 100%: 0 reached one.
- Hand edits, snapshot recall and randomize were slowly undone by the drift. Every deliberate change now becomes that control's home, and a morph in progress owns its control. Browser: edit to 0.2 re-homed to 0.2; a 2 s morph rose monotonically and home ended at exactly 0.9.
- Feedback set above 85% dropped at once. The cap is now max(0.85, home); a 0.95 home holds at 0.95.
- Timing: fixed 0.1 s steps counted on real time, so throttled timers catch up (up to 30 s) with the same path. A 5 s stall was caught up in one tick (lag 50 ms).
- One seeded stream per control: locking one control leaves the others' paths identical (browser check: 4 of 4 unit pitches identical).
- Back to home morphs processors and modulators alike (difference 0 for both) and reports controls it could not restore.
- Imported non-numeric home values are dropped, and the worklet ignores non-finite or unknown `set`/`setMany` values (engine alive after NaN, junk id, string).
- Nits: time-scale default now matches 120 s exactly; a finished morph now lands exactly on its target (it was 0.9000000000000001, found by the new browser check).

Known limit from stage 2, fixed: modulator instance state is now keyed by the destination unit's uid, so removing a middle unit leaves the other units' random paths untouched (unit 3 diff 0; the stage-6 engine gives 1.304). An unedited polyadic patch is bit-identical to stage 6 (max diff 0).

Test fault: the morph monotonic check first ran past the morph's end into normal drift; now limited to the morph window. The audit first showed 2 timing flags while browser tests shared the 2 cores; run alone it shows 0 flags.

Totals: offline 83/83, audit 0 flags, browser 141/141 controls, 337 wires, scroll-safe, stage-6 and stage-7 browser checks pass, no page errors. Phone load still has no number from the device.

## Stage 8 — Height: elevation cues that work from one speaker (2026-12-10)

Basis (documented): Blauert (1969/70, Acustica 22:205–213): with identical ear signals, the centre frequency of 1/3-octave noise sets perceived elevation; 8 kHz is heard overhead. Hebrank & Wright (1974, JASA 56(6):1829–1834; abstract at https://synapsesocial.com/papers/W2080101027): the "above" cue is a 1/4-octave peak between 7 and 9 kHz; the frontal cue is a 1-octave notch whose lower cutoff (4–10 kHz) rises with elevation. Butler & Belendiuk (1977): the notch moves lower as a source goes below the ear axis. Microsoft study (JASA-EL 145(3) EL222, 2019) tested an 8 kHz peak (Q 6, +10 dB) to bias perception upward and an 8 kHz notch downward. Aalto ICA 2022: directional bands lie in 2.5–8 kHz. Because these are spectral (monaural) cues, they survive a single speaker and mono fold-down; individual ears differ (Itoh, Iida & Morimoto 2007), so the effect is a bias, not a fixed position (inferred).

Design (derived): Height on Gain, −1…+1 per lane. Up: RBJ peaking filter (bandwidth form, so the octave widths hold at every sample rate) at 8 kHz, 1/4 octave, +10·h dB. Down: 1-octave notch, −12·|h| dB, centre 8 kHz·2^(0.8h), so 4.6 kHz at full depth. At level it is skipped entirely. Height is smoothed with a 30 ms time constant per lane.

Measured: level = bit-identical to stage 7 (max diff 0); up +10.00 dB at 8 kHz, 200 Hz 0.00, 1 kHz 0.00, 3 kHz 0.06 dB; down −12.00 dB at 4.6 kHz, 8 kHz −2.99, 200 Hz −0.01 dB; half-down −6.00 dB at 6.1 kHz; mono source stays mono (L−R 0); a modulator sweeping it through level gives no clicks (largest step 0.0808 vs dry 0.0776); control sweep 3.24 dB spectral change (audible threshold 0.5). New factory patch "Height drift (works on one speaker)": a slow cyclic Agitation raises and lowers the input; bass, mono and loudness unchanged (0 dB).

Independent review of stage 8: nothing critical or major; 4 minor, all fixed. (1) Tests would not have caught removed smoothing or a wrong Q: added a check against a per-sample-tuned reference filter (−34.7 dB error; an engine copy without smoothing gives −9.5 dB, so it fails) and a bandwidth check at the ±1/8-octave points. (2) The Q form narrowed the cue at lower sample rates (1/4 octave became 0.083 octave at 22.05 kHz); switched to the RBJ bandwidth form. Edges now +5.09/+4.90 dB at 44.1 kHz, +5.07/+4.92 at 48 kHz, +5.52/+4.32 at 22.05 kHz (target +5; near Nyquist the bilinear transform still skews it). (3) Evolve would have drifted Height in every Gain module; Height left at level is now held, and drifts once moved. (4) The value now reads as a percent, labelled "Height (− down, + up)".
Test faults: the smoothness check first compared against a limited output (64-sample lookahead delay); a misplaced comment hid a variable.

Totals: offline 90/90, audit 0 flags, browser 142/142 controls, 340 wires, scroll-safe, stage-7 browser checks 6/6, no page errors.

## Stage 9 — Endurance: soak, denormals, robot UI test (2026-12-10)

Observed (measured): a new soak run (`apps/atelier-soak.js`) showed every factory patch spending 2–13× more time per block in silence than with music (e.g. Bass-safe space 0.156 → 2.023 ms per block; Viz-only 0.029 → 0.129 ms). A trace showed filter memory decaying to ~1e-322, i.e. subnormal floating-point numbers, which x86 and ARM handle far slower than normal numbers unless flush-to-zero is set (it is not available to JavaScript or AudioWorklet). On a phone this would mean dropouts in quiet passages and between tracks.

Fix (standard practice: a tiny noise floor keeps state normal): while the engine input is digitally silent, a seeded −400 dB noise floor (±1e-20) replaces it. A lane that reaches a processor exactly silent gets the same floor: at once if it has carried signal, otherwise after 0.25 s, so start-up latency gaps stay bit-identical. A fade to silence in Gain lands on exactly 0 once it is below −300 dB. Time's DC blocker, the loudness meters and the Control smoother flush values below 1e-30.

Measured after the fix:
- Silent blocks cost 0.037 ms instead of 0.15 ms (Viz-only patch).
- A memory scan after 18–22 s of silence finds 0 subnormal values in all 9 factory patches and in a trap patch (muted Gain before Comb, Band, Space and Pitch). The stage-8 engine has 151,184.
- With music playing, the output is bit-identical to stage 8 (max diff 0). A first version added the floor during the start-up latency gap (5.8e-21 difference against stage 4); the 0.25 s rule removed that.
- Soak: 9/9 patches pass 240 s each, with Evolve at Amount 100 % and a 10 s time scale on every control, 11 structural events per patch (units added and removed, processors bypassed and restored, Peak fired) and 30 s of closing silence. Results: 0 non-finite samples; peak 0.891, at the −1 dBFS ceiling; worst DC 0.0051; block time first/last/silence stable (e.g. 0.201/0.155/0.165 ms); heap growth ≤ 1.41 MB.

Independent review of stage 9: 2 major, 6 minor, all fixed.
- **Time's DC blocker parked a subnormal forever when the delay was muted, even with music playing** (1.65× slower). Fixed with a flush at both sites.
- **The test could not see the mid-chain floor.** New traps cover a Time behind a muted Gain, a delay muted mid-music and checked after 16 s, and scans every 0.5 s for 12 s after muting a Gain feeding a short Comb. Each fix is proved by a copy of the engine without it: the stage-8 engine shows 300,593 subnormal values, the copy without the mid-chain floor 48,027, the copy without the delay flush 4, and the current engine 0.
- **Smaller items:**
  - A short subnormal burst after a mute: the floor now starts at once on a lane that has carried signal.
  - The loudness meter and the Control smoother stuck at subnormal after 6–35 min of silence: both now flush.
  - The Gain snap shifted output by 1 float32 step: it now applies only to a fade to silence; output with music is bit-identical to stage 8.
  - The lane counter could overflow after 66 days: it is now capped.
  - The noise generator is reseeded per patch.
  - Soak script: the timing check was meaningless for runs with a single music minute, compared against a warm-up minute, and had no state scan. Silence is now compared with the last music minute (the same patch state; structural events make the patch heavier over time). A subnormal scan was added. An optional engine path shows the soak fails 0/9 on the stage-8 engine and passes 9/9 on this one.
- **Timing on this shared 2-core machine:** results wander about ±30 % between runs (Precedence lab silence 0.047–0.067 ms against music 0.047–0.061). The timing checks therefore catch slowdowns of 2× or more; the denormal slowdowns measured 4–13×. Measured directly, Bass-safe space now costs the same in silence as with music (0.146 vs 0.149 ms per block); the stage-8 engine took 1.87 ms in silence. Generating the floor costs 0.006 ms per block, 0.2 % of the 2.67 ms budget.

Robot UI test (scripts outside the repo, headless Chrome at phone size): 3 runs of random actions, 8,000 in all (seeds 7, 11 and 23). Actions: taps on every button, select changes, cursor-pad taps, factory-patch loads, undo/redo, Evolve at Amount 100 %, and prompts answered with junk. Health was checked every 250 actions: engine telemetry fresh (largest gap 64 ms), output finite, state serialises, audio context running. Result: 0 errors, 0 unhealthy checks; reload round trip exact apart from the deliberately cleared snapshot marker.

Totals: offline 92/92, soak 9/9 (240 s each), audit 0 flags, browser 142/142 controls, 340 wires, scroll-safe, stage-7 browser checks 6/6, robot 0 errors. Phone load is still unmeasured on the device.

## Phone measurement (2026-12-10)

First on-device number, read from the app's own load meter on Alex's iPhone and reported by him: typically about 6 % of real time, highest seen 12 %. Patch and source not recorded. This closes the "phone CPU unmeasured" limit from stage 2: there is roughly 8× headroom at typical load.

## Stage 10 — Whole-picture patches; split-band level fix (2026-12-10)

Observed (measured): measuring new patches band by band with a mono pink source showed every band above the bass guard 6 dB low in 4-lane split-band patches and 12 dB low with 8 lanes, while the guarded bass stayed at full level. Cause (derived): the output mixdown divides by the number of lane pairs. That is correct when every pair carries a copy of the music, but when Band sends a different band to each pair, the pairs must add back to the whole.

Fix:
- **"Lanes carry split bands" output setting (out.sum).** With it on, the mixdown divisor follows the splitting Band's live values: K = P(1−m) + m(r + s(P−r)), with P lane pairs, Band mix m, mean spread s and r = pairs per band. K glides over 30 ms instead of stepping. With the setting off and settled, the original path runs, bit-identical to stage 9 (max diff 0).
- **Measured.** Unity across 72 combinations of mix 0–1, spread 0–1, 4 or 8 lanes and 1 or 2 pairs per band (worst 0.000 dB). Averaging gave down to −12 dB. A first version used a plain sum: the independent review measured up to +12 dB from Band mix or spread below/above their defaults (reachable through Randomize, a turned-down mix, or modulation), which this formula removed.
- **Automatic switching.** The setting follows the patch: on when a Band on all lanes in pairs mode has a unit count that divides the lane pairs, off when that stops; a status line says so. Older saves decide it once on load, and their narrowed pans are reset because they summed centred content about 2 dB hot. Undo restores the saved setting exactly; a review found it was being forced back on. The toggle is hidden on 2-lane patches, where it does nothing.

Second finding: constant-power pans at ±0.55 sum centred content about +2 dB hot. The bass below the crossover is already mono, so the narrowing was removed from the factory patches. Granular air on highs then measured bass L−R −39.5 dB (limit −40) from its 0.6 ms low-lane delay; its crossover moved to 150 Hz (−44.2 dB).

Review finding fixed: in Whole picture the granular shimmer was about 8 dB louder on the left, because each of Pitch's two units landed on one lane. The earlier test summed mid and side power, which cannot see an imbalance. Pitch now has a unison and an octave voice on each side (4 units). Wet level is +4.5 dB, chosen by measurement: +8 dB made the highs +2 to +3 dB hot, +3 dB left them −1.5 dB. Granular air got the same voice layout and +5.5 dB.

Measured per third octave, mono pink source, relative to the input:
- **Whole picture (8 lanes):**
  - Bass −0.01 dB, mono (side −55 dB).
  - Left and right agree within 0.6 dB from 315 Hz to 12.7 kHz.
  - Flat within 0.5 dB except the intended 8 kHz height lift (+3.8 dB).
  - Mids widened (side/mid −10.7 dB).
  - Mono fold-down never below −2.4 dB; the dip is in the top octave, where the shimmer is decorrelated.
- **Overhead shimmer (4 lanes):** flat and mono below 2 kHz, +6 to +8 dB around 8 kHz (height), highs decorrelated.
- **Granular air on highs (4 lanes):** left and right within 0.6 dB, highs within ±0.5 dB. Its 0.6 ms left–right delay (precedence) makes mono fold-down dip up to 18 dB in the mids, by design.
- **Bass-safe space (4 lanes):** its per-lane delays dip the mono fold-down at 0.8–1 kHz (by design, unchanged) and leave a −2.2 dB dip at the 1.8 kHz split.

Soak design fix: structural events no longer happen during the closing silence. One landed there and made silence look costlier than music.

Totals: offline 96/96, soak 11/11 (180 s each), audit 0 flags, browser 142/142 controls, 340 wires, stage-10 browser checks 7/7, stage-7 browser checks 6/6, robot 1,500 actions with 0 errors.

## Stage 11 — Room: depth and headphone externalization (2026-12-10)

Research question: what makes sound heard on headphones seem to come from outside the head, and which of those cues can a processor supply?

Evidence (documented):
- Hartmann & Wittenberg (1996, JASA 99(6):3678–3688): externalization depends on interaural phase below about 1 kHz and on interaural level differences at all frequencies, and needs realistic spectral profiles at both ears.
- Catic, Santurette & Dau (2015, JASA 138(2):1154): monaural reverberation is enough to externalize a lateral source; a frontal source needs binaural cues from the reflections.
- Li, Baumgartner & Peissig (2020, Acta Acustica 4:21), reviewing earlier work: reverberation between about 20 and 80 ms (the early reflections) affects externalization; making it longer than about 80 ms changes nothing further.
- Best et al. (2020, Trends in Hearing 24) review externalization; head movement also helps, which this app cannot track.
- Brown & Duda (1998, IEEE Trans. Speech Audio Proc.): spherical-head model for head shadow.
- Allen & Berkley (1979): image-source room model.

Limits (inferred): non-individual cues and no head tracking cap how far out sound can go, and a synthetic room that differs from the listening room reduces the effect. Room is a strong bias, not a guarantee.

Design (derived, final):
- **Geometry.** Each lane pair is played as two virtual speakers at ±angle, `distance` ahead, in a shoebox room 6 × 5 × 3 m × size, enlarged if the speakers would not fit. Image sources to 2nd order (25 per speaker) give each path its own arrival time at each ear (ears 17.5 cm apart, plus Woodworth's path round the head for the far ear).
- **Filtering.** Direct and first-order paths pass a Brown–Duda head filter. Walls darken with each bounce.
- **Tail.** A 4-line Hadamard feedback delay network, fed by each speaker separately so mono and stereo carry the same tail, decorrelated between the ears. Calibrated so Tail 0 dB at T60 0.4 s equals the direct energy, scaled by (distance / 1.5 m)².
- **Tone and level.** A per-frequency analysis (40 log-spaced points, including the tail's darkening loop filter) sets two shelves and solves the wet level for unity power.
- **Bass.** Below 1.6 × the crossover the signal stays dry through an LR4 split. The engine gives the guarded bass the matching 2nd-order allpass, so the two still sum flat.
- **Movement.** Settings are smoothed (40 ms), every path glides its delay, level and filter, and the tail's gains and level ramp per sample.
- **Cost.** A lean inner loop runs when settings are still.
- **Latency:** 0.

Measured (final):
- **Arrivals.** 204/217 samples against geometry 204.1/216.6, an ITD of 271 µs.
- **Head shadow.** Far ear −16.0 dB above 5 kHz, −2.4 dB at 200–800 Hz.
- **Distance.** Direct-to-reverberant ratio 12.4 dB at 0.75 m, 1.4 dB at 3 m.
- **Decay.** T60 0.396 / 1.203 s for settings 0.4 / 1.2 s.
- **Decorrelation.** Tail interaural coherence 0.10.
- **Level.** Within ±0.4 dB of the dry chain over 10 settings, bass guard on and off.
- **Tone.** Third octaves 250 Hz–12.5 kHz within −1.1…+1.1 dB at default; −4.0…+2.1 dB with a heavy tail; −3.5…+1.6 dB far and large.
- **Dry lead.** The dry low part arriving first stays at least 17.9 dB under the room's direct sound above 400 Hz.
- **Bass.** 50 Hz changes by −0.07 dB; audit bass residual −25.5 dB (limit −25), the residue being room sound on what the split leaves below 100 Hz.
- **Mono and stereo** come out within 0.7 dB of each other with a heavy tail.
- **Clicks.** One tap on any control leaves broadband residue at −77 dB or lower. Sweeping distance and size every block leaves −64.9 dB; a copy that jumps instead of gliding gives −22.6 dB.
- **Mix 0** is exact, and patches without Room are identical to stage 10.
- **Cost on this machine:** 38 ms per second of audio on 2 lanes, 123 ms on 8 (Whole picture: 156 ms).

Independent review (1 critical, 4 major, 7 minor), all addressed:
- **Critical.** The first bass split (subtractive, phase-free) leaked the dry signal through the mids (+0.2 dB at 500 Hz), so the in-head copy arrived first and precedence pulled the image inside. Now an LR4 split plus a matching allpass on the guarded bass; a new check measures the dry lead against the direct sound.
- **Major:**
  - About 10 dB of tonal tilt: a single scalar level only. Now two shelves from the per-frequency analysis, plus a third-octave check.
  - The level floor of 0.05 broke unity at extreme settings: now 1e-4.
  - CPU: 8 lanes 314 → 123 ms, from plain second-order taps and the lean path.
  - Clicks on tail, decay and level steps: now smoothed and ramped, with a per-control tap check.
- **Minor.** Fixed: the room grows to fit the speakers; jitter applied to delay lengths, which corrected the T60 skew; a slower tail delay glide, which reduced the pitch chirp; separate tail feeds, which fixed mono's +3 dB tail; the Woodworth ITD correction; the unused filters are now used. Remains: with an odd number of selected lanes, the last lane is not processed (Room works in pairs).

Fixes found while measuring (before the review):
- **Level, three rounds:** one speaker per ear was counted; sub-bass build-up; LR4 phase against the guarded bass.
- **The tail was about 17 dB too quiet.**
- **Crossfading tap sets clicked;** replaced by glides.
- **Labels.** Global labels would have renamed Gain's and Comb's controls; labels are now per processor.
- **UI audit list.** The UI audit listed processors by hand and missed Room; it now clicks every processor the app offers (150 controls, 364 wires).
- **Test fault:** the click check first used sample-step size, which a moving room legitimately raises; it now measures broadband residue.

Totals: offline 109/109, audit 0 flags, soak 12/12, browser 150/150 controls with 364 wires, Room UI 3/3, stage-10 UI 7/7, stage-7 UI 6/6, robot 1,500 actions with 0 errors.

## Stage 12 — Lossless sources (2026-12-12)

Observed (documented): Audius streams 320 kbps at 48 kHz, and when an artist enables downloads, listeners can get the original lossless upload (help.audius.co/product/supported-files). The track object carries `is_original_available`, `is_downloadable`, `download_conditions`, `orig_filename`, and a signed `download.url` with mirrors on the same content-node `/tracks/cidstream/` route the stream uses (checked on live trending data, 2026-12-12). In a sample of five trending tracks, one was a free WAV original, one a WAV behind a follow gate, and one an "original" that was itself an MP3.

Implementation:
- **Lossless when available** (a toggle, on by default, remembered on the device). For a track with a free WAV/FLAC/AIFF original (no follow or other gate), the app fetches the track fresh (the signature is time-limited).
- **Header check.** It reads only the first 64 KB of the original (main host, then mirrors) to confirm the format and plays it. If it can't be reached or won't play, it falls back to the 320 kbps stream on its own.
- **Readout.** A line under the search box states the source (e.g. "Original · Lossless WAV · 24-bit · 96 kHz" or "Audius stream · MP3 320 kbps · 48 kHz"), plus the device's output rate and the 32-bit float processing. Local files get the same readout.
- **Track list.** Tracks with a free lossless original are tagged "Lossless".

Limits (documented and inferred): the browser resamples to the device's output rate (an iPhone's built-in output runs at 48 kHz; WebKit takes the rate from AVAudioSession). Bluetooth earbuds re-encode lossy; a wired USB-C DAC is needed for the lossless file to arrive intact. Lossless files are 5–10× larger to download.

Measured:
- **Header parsing.** All WAV (PCM, extensible, float, extra chunks), FLAC, AIFF and MP3 cases read correctly. Files made by ffmpeg agree with ffprobe. The first version missed the float flag in extensible WAV, found by the ffmpeg file and fixed.
- **Higher sample rates.** All 13 factory patches at 44.1 and 96 kHz are finite, under the −1 dBFS ceiling and within 0.4 dB of input level.
- **Browser, with Audius stood in by local files:**
  - The lossless original plays with an accurate readout.
  - A gated track uses the stream.
  - An unreachable original falls back to the stream.
  - With the toggle off, the stream is used.
  - The test caught a load-order bug, a setting read before it was declared, that stopped the page's script; fixed.
  - The test first assumed the player's address would show the redirected file; corrected.
- **Totals:** offline 111/111, browser 150/150 controls, robot 1,000 actions with 0 errors. Real Audius originals can't be fetched from this workspace; the first real check is on the phone.

## Stage 13 — Speaker tune: measured correction of the listener's own speakers (2026-12-12)

Observed (user): Alex wants his older Bose speakers to sound like far more expensive ones.

What can and cannot transfer:
- **Documented.** Toole (Acoustics Today, 2013) and the Harman research: a room curve can wobble because of flaws in the speaker's amplitude response or because its directivity changes with frequency. Equalization can compensate for the first but not the second, and dips caused by non-minimum-phase interference should not be equalized. In-room targets that listeners prefer slope gently downward rather than being flat.
- **Inferred.** Bass extension, maximum level, distortion, dispersion and imaging come from the hardware; EQ cannot add them. A smooth, even tonal balance at the listening spot is the audible quality EQ can deliver.

Method:
- **Measurement.** An exponential sine sweep with its amplitude-compensated inverse filter (Farina, AES 108th Convention, 2000, preprint 5093), played straight to the speakers, bypassing the engine. The phone's microphone records it with voice processing off.
- **Analysis.** FFT deconvolution gives the impulse response, windowed 5 ms before to 300 ms after its peak. The response is smoothed at 1/6 octave below 500 Hz and 1/3 above, and up to 3 positions are averaged in power.
- **Target.** Flat to 100 Hz, then −0.8 dB per octave.
- **Correction rules:**
  - Measurement and target are aligned over 400–2500 Hz.
  - No boost below the speaker's own bass roll-off, with a half-octave ease-in.
  - At most +3 dB boost in the room-dominated 100–500 Hz region (cut peaks, leave dips).
  - Above 500 Hz, broad trends only (1-octave smoothing, ±4 dB).
  - Above 10 kHz, cut only (phone microphones vary most up there; Faber Acoustical's measurements and others).
  - Overall limits +6 / −12 dB.
- **Fit.** A greedy parametric-EQ fit (up to 10 peaking filters) by 1/3-octave error area, then coordinate refinement.
- **Engine.** The engine applies the filters to the final left/right before the limiter, with headroom equal to the largest boost, and switching crosses over 50 ms. The correction stays on for the Processing on/off comparison, because it belongs to the playback system, not to the patch.

iOS caveat (documented behaviour, inferred effect): opening the microphone can switch a Bluetooth speaker to a call-quality link, which loses the treble. The app detects missing treble (more than 30 dB below the midrange at 7, 9 or 12 kHz), says so, and corrects only below it.

Measured, on a simulated coloured small speaker (bass roll-off below 75 Hz, +7 dB hump at 130 Hz, −6 dB hole at 2 kHz, −7 dB treble shelf) in a room with early reflections, through a simulated imperfect phone mic with noise and unknown latency:
- **Accuracy.** The true response's deviation from target over the speaker's range went from 2.46 to 0.67 dB RMS (worst 6.0 → 2.4 dB), with 8 filters.
- **Safety.** Largest boost 2.3 dB; no boost below the roll-off (−0.02 dB) or above 10.5 kHz (−0.02 dB).
- **Noise.** Unaffected until the room noise is as loud as the sweep (RMS 0.73 dB at 0 dB signal-to-noise), because the sweep's long duration gives the analysis a large margin over noise.
- **Engine.** Applies exactly the predicted correction (worst 0.000 dB); with no correction, identical to stage 12; switching on leaves −103.8 dB broadband residue.

Browser, with a stand-in microphone that "hears" a coloured speaker:
- 3 positions produce a saved correction; measured vs corrected deviation 3.11 → 0.70 dB RMS.
- The toggle, persistence through a reload, Clear, the plot, and staying on during Processing off all work.

Found while testing:
- A first fit spent every filter on the boost cliff at the bass roll-off; fixed with the ease-in and area-based fitting.
- The first simulation scored against a single position; it now scores against the position average.
- The new code reused the name of an existing page variable (`micStream`), which stopped the page script; renamed. The browser test caught it.
- A browser check expected the speaker's 130 Hz hump at 130 Hz, but the stand-in room's reflections move the measured peak to 200 Hz; the check now compares measured and corrected deviation.

Not yet known: the real phone microphone and real Bose in Alex's room. The first real measurement is his.

Independent review of stage 13: 2 critical, 3 major, 7 minor findings; all fixed, each with a check.
- **Critical 1. Correction off and Clear did nothing in the running engine.** The worklet merged settings with Object.assign, which never removes a key. It now deletes the correction when it is absent. The browser test asks the running engine what it holds: no filters after off, nothing after Clear.
- **Critical 2. Processing off with a correction loaded was no longer a pass-through.** Up to +6/+12 dB on 4/8 lanes, with the limiter forced off. The bypass view now also resets sum, pan and lane levels. Measured: 0.000 dB on 4 and 8 lanes.
- **Major:**
  - The microphone and the play-and-record session stayed open on most paths. Now the microphone opens and closes for every measurement, and the session returns to playback on every exit (browser check: all tracks ended).
  - A capture node left over after an audio rebuild broke later measurements; there is now a new node per measurement, disconnected afterwards.
  - The narrowband fallback still boosted unmeasured treble, up to +4.6 dB. The correction is now recomputed with the measurement cut at half the detected edge (check: 0.00 dB boost above it).
- **Minor:**
  - The fit could exceed its limits slightly (fuzz: +6.5 dB total, +1.5 dB above 10.5 kHz). It now has a penalty plus a final pass in which every contributing filter shares the cut. Above 500 Hz filters stay broad (Q ≤ 1.5), and the treble allowance eases to zero between 8 and 10 kHz. Check: 150 random rooms, worst excess 0.13 dB.
  - Roll-off detection took the highest null under 200 Hz. It now scans upward and needs a third of an octave within 10 dB (check: a seat null at 150 Hz leaves the roll-off at 46 Hz).
  - Single-bin normalisation left the sweep's band edges in the result. It now divides by the full reference spectrum (a perfect system measures within 0.48 dB of flat from 25 Hz to 18 kHz).
  - The sweep now starts only once the microphone delivers audio.
  - The analysis now yields so the status paints first, and the fit caches coefficients (about 0.25 s per fit here).
  - The engine compares filter-set references instead of serialising them each block, and crossfades a replaced correction (−102.4 dB residue).
  - The Use button is hidden while measuring, music resumes after Use, and Correction off keeps the same headroom, so the comparison is tone, not loudness.

Totals: offline 122/122, audit 0 flags, soak 12/12, browser 150/150 controls with 364 wires, Speaker tune UI 9/9, lossless UI 5/5, Room UI 3/3, stage-10 UI 7/7, stage-7 UI 6/6, robot 1,200 actions with 0 errors.
