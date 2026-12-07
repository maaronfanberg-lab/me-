# SMASH — collider event display (2026-12-06), stage 1

**Observed request.** Alex: "Make one for particle collider physics. Similar concepts, but I want to see the data made visual when particles smash."

**Research question.** Which published physics and detector facts are needed so that each collision, and the histograms built from many, are true to how LHC data look?

## Sources (primary / first-party)
- PDG Review of Particle Physics 2024 — masses and widths (Z 91.1876/2.4952, W 80.377/2.085, H 125.25, t 172.5/1.42), the Breit–Wigner form, and the passage-of-particles-through-matter chapter (helix radius R[m] = pT[GeV]/(0.3 B[T])).
- Andersson, Gustafson, Ingelman & Sjöstrand, Phys. Rep. 97 (1983) 31 — the Lund string model; f(z) ∝ z⁻¹(1−z)^a exp(−b m⊥²/z). Pythia 8 defaults a = 0.68, b = 0.98 GeV⁻², σ_pT = 0.335 GeV (Sjöstrand et al., Comput. Phys. Commun. 191 (2015) 159).
- Cacciari, Salam & Soyez, JHEP 04 (2008) 063 — the anti-kT jet algorithm (R = 0.4).
- CMS Collaboration, JINST 3 (2008) S08004 — detector geometry: 3.8 T solenoid, tracker layer radii, ECAL/HCAL radii, return field in the yoke, muon stations.
- ALICE, Eur. Phys. J. C 77 (2017) 33, and CMS, Phys. Lett. B 751 (2015) 143 — charged multiplicity dN_ch/dη ≈ 6.5 at 13 TeV and its √s dependence.
- ATLAS, Phys. Lett. B 716 (2012) 1, and CMS, Phys. Lett. B 716 (2012) 30 — the H→γγ and H→ZZ*→4ℓ discovery channels the histograms reproduce.

## Limits (stated in the app)
- Not a full generator: no parton showers, PDFs or matrix elements. Fragmentation is single-sided iterative Lund; the minimum-bias pT spectrum is a Γ(2) shape with ⟨pT⟩ ≈ 0.5 GeV; jets come from QCD 2→2 with dσ/dpT ∝ pT⁻⁵.
- Rare processes are boosted by many orders of magnitude so they appear on screen; this is said in Settings.
- Detector response is parameterised: calorimeter splits, typical resolutions, tracker material ≈ 13 MeV/m.

## Checks (tools/smash/phys.js, ui.py)
| check | number | result |
|---|---|---|
| two-body decay closure | max |Δm| 1.9e-12 GeV, |Δp| 5.3e-12 | pass |
| Breit–Wigner median / interquartile | 91.190 / 2.377 GeV (expected 0.959Γ = 2.393 with tails trimmed at ±12Γ) | pass (first test wrongly expected Γ — fixed the test) |
| Z→ℓℓ 1+cos²θ | ⟨cos²θ⟩ 0.4001 (0.4) | pass |
| Lorentz radius, 3 GeV μ, 3.8 T | 2.625 m vs 2.632 m | pass (first tests included tracker energy loss and the return-field region — fixed the tests) |
| bending sense | positive charge clockwise in +z field | pass |
| Lund ⟨z⟩ (pions) | 0.391 | pass |
| fragmentation energy kept | 99.6 of 100 GeV | pass |
| Z peak from reconstruction | median m(ℓℓ) 90.92 GeV (403/600 events in acceptance) | pass |
| Higgs bump | 570 events within ±2 GeV of 125 vs 78 in a 4 GeV sideband | pass |
| dN_ch/dη at 13 TeV | 6.54 | pass |
| browser: errors / fps (dev machine only) | 0 / 60 | pass / n/a on phone |
| live Z histogram after 30 s fast | peak bin 91.5 GeV, 41 entries | pass |
| white blob of soft tracks, detector too small | fixed: faint thin soft tracks, framing to r ≤ 3.4 m, pile-up default 4 | fixed |

## Validation for Alex's gate
Pass if Alex can say, from the screen alone, which collision just happened, and can watch the Z peak (and, in Higgs → γγ mode, the 125 GeV bump) rise as collisions add up.

## Revision 1 — "the interface sucks, looks like sci-fi" (taste)
What changed:
- Ground is now warm paper (#efe8dc) with ink. Soft tracks are charcoal hairlines (alpha 0.13–0.22); pT > 2 GeV tracks take colour by pT (violet → cobalt → emerald → ochre → crimson). Muons are crimson, electrons emerald, photons ochre dashes (only above 1 GeV).
- The detector shows only faint calorimeter faces, the coil and the iron rings; tracker layer rings and filled bands are gone.
- Jets are translucent discs on the calorimeter, area ∝ pT (were wedge cones). Missing ET is one ink line (was a neon dashed arrow).
- The corner readout is replaced by one italic caption ("a Z boson, gone to two muons · 90.9 GeV"); full numbers sit under Settings → Words. The histogram is thin ink bars with a crimson dashed line at the known mass, and can be hidden.
- Buttons are plain italic words. The old look stays available as Ground → Night.
- Errors found while restyling: soft π⁰ photons drew a dashed ochre ring → not drawn below 1 GeV; soft calorimeter deposits drew a ring of ticks → not drawn below 0.4 GeV (still counted).
Checks: 0 errors, 60 fps (dev machine only), Z histogram peak 91.5 GeV after 30 s fast.

## Revision 2 — bubble chamber and 3D helices (Alex's reference images: a BEBC-style neutrino/pion photograph; a 3D LHC helix display)
New views:
- **Bubble chamber.** A fixed-target collision (π⁻, proton or neutrino beam) in a neon–hydrogen liquid inside a magnet (B ⟂ photo).
  - Liquid mixing by mass fraction (Bragg): 1/X₀ = Σwᵢ/X₀ᵢ, Z/A and ln I weighted.
  - Charged multiplicity ⟨n_ch⟩ = 0.88 + 0.44 ln s + 0.118 ln² s, ×(1 + 0.6 w_Ne) for neon nuclei. Hadrons flat in centre-of-mass rapidity, ⟨pT⟩ ≈ 0.35 GeV, boosted by y_cm.
  - Each step uses: Lorentz turn κ = 3qB/p⊥ (cm, MeV); Bethe–Bloch; Highland scattering; δ-rays (PDG dN/dx and kinematics); bremsstrahlung dN/dk dx = (4/3)(1 − y + ¾y²)/(kX₀) above 3 MeV; conversion after (9/7)X₀ with Bethe–Heitler sharing.
  - Decays: K⁰s → π⁺π⁻ (cτ 2.68 cm) and Λ → pπ⁻ (cτ 7.89 cm) as V⁰s; π/K → μν kinks; at rest π⁺ → μ⁺ → e⁺ (Michel); π⁻ captured.
  - Track brightness and width follow dE/dx relative to minimum ionizing (bubble density). Films: Violet, Ice, Ember, Ink.
- **Helices (3D).** The collider event under a fixed oblique perspective camera; low-pT tracks coil along the beam, red (−) and green (+); pT > 3 GeV tracks in blue.
Checks:
| check | number | result |
|---|---|---|
| liquid H₂ X₀ | 890.4 cm (PDG 890.4) | pass |
| liquid Ne X₀ | 23.97 cm (PDG 24.0) | pass |
| min dE/dx in H₂ | 4.059 MeV cm²/g (PDG 4.034) | pass |
| charged multiplicity, 200 GeV π⁻, 30 % Ne | 11.7 per event (formula 11.7) | pass |
| chamber helix radius (vacuum test hook) | 12 closed circles, measured/expected 1.0000–1.0003 | pass. First two tests read 5–17 % low: real energy loss and scattering in the liquid, then a broken vacuum trick (negative neon fraction) — fixed the tests, engine unchanged |
| collider checks (phys.js) | 10/10 | pass |
| browser: errors, fps (dev machine only) | 0; chamber 57, 3D 60 | pass / n/a on phone |
| dark films too dim; dark text on dark film | fixed: alpha ≥ 0.62, width 0.9–2.5 px; text colour follows ground luminance | fixed |
| jet photons hazing 3D coils | fixed: photons under 5 GeV not drawn in 3D | fixed |
Default per event: ~470 e⁺e⁻ pairs, ~310 δ-rays, ~0.8 V⁰.

## Revision 3 — finishing
- Settings now show only the controls for the current view (chamber vs collider views).
- Save picture: full-resolution PNG in an overlay to press and hold.
- 10 ms drawing budget per frame; each Helices (3D) collision gets its own seeded camera angle.
Checks (headless, 390×780 @2x): 0 errors. Chamber fps 58 (CPU normal) and 43 (CPU 4× throttled). Worst single frame 112 ms normal / 450 ms throttled: the whole chamber event is generated in one go at launch. Open item: move event generation off the main thread.

## Revision 4 — Alex's notes on the Settings panel (screenshot, 2026-12-06 15:00)
Errors:
- Panel text was unreadable on dark films (pale text on a pale panel). Fixed: the panel follows the ground (dark panel #0e0b18 with pale text on dark films; paper panel with ink on paper).
- The selected chip was pale on pale. Fixed: accent fill with dark text.
- The decorative physics paragraph was kept despite our agreement. Removed.
Taste:
- Colour: values in the film's accent (lavender on Violet, crimson on paper); section headings in cobalt/sky; larger values.
- Adjusting: tapping « – + » on a setting tucks the panel away and shows a slim one-control bar (« – value + » ⋯), so the picture stays visible.
- Idle hiding: the slim bar after 5 s, the full panel after 15 s.
New check (tools/smash/ui4.py): panel colours resolved per ground; slim bar appears and adjusts (neon 0.35 → 0.40); both idle timers close; 0 errors.

## Revision 5 — "I don't like the grey streaks; have the blue streaks fade away into nothing" (error)
Cause, measured (tools/smash/fadetest.py): fading by repeated destination-out (alpha 0.025 per frame) leaves 8-bit residue. After 20 s a blue (120,200,255) stroke is stuck at alpha 21/255 with colour (255,255,255): grey haze that never clears.
Fix:
- Bubble chamber: each collision draws on its own layer, faded as a whole with globalAlpha and dropped at 0. Long exposure lays finished layers into a stored canvas at full strength.
- Collider views: a rolling sweep zeroes any pixel at or below the residue level, one band of rows per frame, so the whole screen is swept every 30 frames (off in long exposure).
New check (tools/smash/grey2.py): residue pixels left after every collision has faded, Helices (3D) view: before 200,873 → after 0; fps 60.5 both (dev machine only).

## Revision 6 — "I'll know it when I see it" (taste)
Added three films to choose from, existing films unchanged: Blue (saturated at the faint end, fades to black), Aurora (green–teal), Kandinsky (colour = particle type: e⁻ cobalt, e⁺ crimson, μ gold, π green, K/p violet; brightness = ionization). tools/smash/sheet.py renders all seven films from the same collision (seed 7) as a contact sheet for Alex to point at. 0 errors.

## Revision 7 — "the lines in the middle ruin the image… just a ton of different swirls from the particles" (taste)
- Momentum cut (`pshow`, default 150 MeV/c): a track segment draws only while its in-plane momentum is below the cut (r = p/3B ≤ 14 cm at 3.5 T); above it the pen lifts. The straight forward trunk disappears, and fast particles appear only where they have slowed into spirals. This is the physics' own variable, not decoration.
- Passing beam tracks default 0 (were 6).
- Tried and reverted: "faint fast tracks" (alpha by ionization). It dimmed the electron spirals too, because fast electrons are also minimum-ionizing.
Contact sheet (tools/smash/sheet3.py): cuts of 60 / 150 / 400 MeV/c, and 150 with 60 % neon; 0 errors.

## Revision 8 — "what's with all the plus signs… looks like a gimmick" (error: decoration)
Removed the fiducial crosses and the seeded scatter of stray bubbles from the chamber background. The ground is now plain film colour. New rule for this app: nothing is drawn that doesn't come from the collision.

## Revision 9 — "what might happen if the magnets were able to slowly rotate" + "lead or tungsten particles smashed"
**Rotating magnet.**
- Field direction b(t): Across (tips toward the beam), Along (tips sideways), Tumbling (angles a and 0.618a). Rate 0–30°/s. Each collision sees the field frozen at its moment.
- 3-D Lorentz stepper: momentum turned about b by −3|B|q·ds/p (Rodrigues). Highland scattering as two deflections across the direction. Chamber depth ±1 m.
- With the field straight in, the original 2-D stepper runs unchanged.
- Under a tilted field the swirl cut uses total rigidity p/|q| (in-plane p no longer measures curling).

**Nuclei.**
- Beam: Lead nucleus (Z 82, A 208, per-nucleon energy; default 158 GeV, the SPS/NA49 energy). Target: Liquid, Tungsten plate (A 184, Z 74) or Lead plate.
- Geometric Glauber: R = 1.12A^⅓ fm, P(b) ∝ b. AA participants from the disc overlap; hA: ν = σ_NN T_A(b), σ_NN 3.2 fm², ρ₀ 0.17 fm⁻³. Wounded-nucleon scaling ⟨n_ch⟩ = (N_part/2) n_pp(s_NN).
- Projectile fragments with the Goldhaber spread σ⊥ = 90 MeV √(A_f(A−A_f)/(A−1)). Target evaporation (p, α) and grey knock-out protons.
- Transport: dE/dx × z², Highland × |z|, δ-rate × z² (capped 0.8 per step for heavy ions). The swirl cut uses rigidity p/|z|. Straight nuclear tracks are hidden by default ("Nuclear tracks: Shown" brings them back); slow evaporation α/p stubs show.
- Lead collisions take ~0.5 s to generate, so generation moved to a Web Worker: the next collision is computed while the current one draws; tracks are packed into four Float32Arrays with offsets; tracks that can never pass the swirl cut are dropped on arrival; ≤450 strokes and ≤10 ms per frame.
Checks:
| check | number | result |
|---|---|---|
| rotation off bit-identical to previous build | 0 of 1,819,104 coordinates differ | pass |
| 3-D radius in vacuum | 1.0000–1.0003 × p/(3B), 12 circles | pass |
| 3-D bending sense vs 2-D | 0.000 cm over 20 points | pass |
| field along beam: momentum along B conserved | 8.4e-8 | pass (first test read 3 % — it used time from zero, not from each track's birth; fixed the test) |
| lead dE/dx ∝ z² | 6726 (6724) | pass |
| central Pb+Pb multiplicity | ≈990 charged at N_part 273 (NA49 ≈ 1500 at N_part ≈ 360) | pass, low side |
| fps (normal CPU, dev machine) | pion 60, lead 58–59, worst frame ≤ 47 ms | n/a on phone |
| 4× throttled on a 2-core machine | lead 16–20 fps; profiling showed drawing and the worker sharing two cores | n/a — device-dependent; not inferred |

## Revision 10 — "can you just give me a button to do that?" (taste)
"Quick looks" row at the top of the chamber settings; each button sets several controls at once, and they stay adjustable:
- Clear swirls: pion, liquid, δ × 0.35, cut 100 MeV/c, no rotation, 100 GeV, 12/min, afterglow 1.5 s. The first try (50 GeV, cut 70) was too sparse.
- Full storm: lead on a lead plate, 158 GeV/n, cut 400, rotation 8°/s.
- Original: the defaults.
Check (tools/smash/looks.py): each button lands its values; 0 errors.
