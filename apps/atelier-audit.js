// Atelier audit: music-like simulations through every factory patch, a sweep of every control,
// and combination stress. Run: node apps/atelier-audit.js  (writes apps/atelier-audit-results.json)
'use strict';
const D = require('./atelier-dsp.js'); globalThis.S = null; const P = require('./atelier-patches.js');
const SR = 48000, B = D.BLOCK, OUT = { patches: [], controls: [], modulators: [], combos: {}, cpu: [] };
const log = (...a) => console.log(...a);

// ---------- deterministic test song: kick, bass, stereo chords, hats ----------
function song(sec, seed = 1) { const N = Math.floor(sec * SR / B) * B, L = new Float32Array(N), R = new Float32Array(N), r = D.mulberry(seed);
  const bassNotes = [41.2, 41.2, 55, 49, 41.2, 61.7, 55, 46.2], chord = [[220, 277.2, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 246.9, 311.1]];
  let bph = 0, lp = 0, hpx = 0, hpy = 0; const ph = new Float64Array(6);
  for (let i = 0; i < N; i++) { const t = i / SR, beat = t * 2, bi = Math.floor(beat), bf = beat - bi;
    const kt = bf / 2, kick = Math.sin(2 * Math.PI * (50 * kt * 0.5 + 60 * 0.03 * (1 - Math.exp(-kt / 0.03)))) * Math.exp(-kt / 0.18) * 0.55; // pitch-drop kick each beat
    const bn = bassNotes[Math.floor(t * 2) % 8]; bph = (bph + bn / SR) % 1; const saw = 2 * bph - 1; lp += 0.02 * (saw - lp); const bass = lp * 0.35 * (0.6 + 0.4 * Math.exp(-((t * 2) % 1) / 0.3));
    const ch = chord[Math.floor(t / 2) % 4]; let cl = 0, cr = 0; for (let k = 0; k < 3; k++) { ph[k] = (ph[k] + ch[k] * 1.003 / SR) % 1; ph[k + 3] = (ph[k + 3] + ch[k] * 0.997 / SR) % 1; cl += (2 * ph[k] - 1); cr += (2 * ph[k + 3] - 1); }
    const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * t * 0.25); cl *= 0.035 * env; cr *= 0.035 * env;
    const w = r() * 2 - 1, hy = 0.9 * (hpy + w - hpx); hpx = w; hpy = hy; const ht = ((t * 4) % 1), hat = hy * Math.exp(-ht / 0.03) * 0.12, hp = (Math.floor(t * 4) & 1) ? 0.3 : -0.3;
    L[i] = kick + bass + cl + hat * (1 - hp); R[i] = kick + bass + cr + hat * (1 + hp); }
  return { L, R }; }
function tone(sec) { const N = Math.floor(sec * SR / B) * B, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.3 * Math.sin(2 * Math.PI * 220 * i / SR) + 0.2 * Math.sin(2 * Math.PI * 55 * i / SR); return x; }

// ---------- rendering ----------
function render(patch, L, R, opts = {}) { const e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(patch))); if (opts.setup) opts.setup(e);
  const N = L.length, oL = new Float32Array(N), oR = new Float32Array(N), bl = new Float32Array(B), br = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B); const times = []; let lim = 0, blocks = 0;
  for (let i = 0; i + B <= N; i += B) { bl.set(L.subarray(i, i + B)); br.set(R.subarray(i, i + B)); const t0 = process.hrtime.bigint(); e.process(bl, br, ol, or); times.push(Number(process.hrtime.bigint() - t0) / 1e6); oL.set(ol, i); oR.set(or, i); blocks++; if (e.limG < 0.99) lim++; }
  const warm = times.slice(Math.min(times.length - 1, Math.round(2 * SR / B))).sort((a, b) => a - b); // skip 2 s of JIT warm-up
  return { oL, oR, e, rt: (N / SR * 1000) / times.reduce((a, b) => a + b, 0), p99: warm[Math.floor(warm.length * 0.99)], worst: warm[warm.length - 1], limPct: 100 * lim / blocks }; }
class LP { constructor(fc) { this.b = [0, 0].map(() => ({ z1: 0, z2: 0 })); const w = 2 * Math.PI * fc / SR, c = Math.cos(w), s = Math.sin(w), al = s / Math.SQRT2, a0 = 1 + al; this.k = [(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, -2 * c / a0, (1 - al) / a0]; }
  run(x) { const y = new Float64Array(x.length), [b0, b1, b2, a1, a2] = this.k; for (const st of this.b) { for (let i = 0; i < x.length; i++) { const v = (st === this.b[0] ? x[i] : y[i]); const o = b0 * v + st.z1; st.z1 = b1 * v - a1 * o + st.z2; st.z2 = b2 * v - a2 * o; y[i] = o; } } return y; } }
const rms = (a, s = 0, e = a.length) => { let q = 0; for (let i = s; i < e; i++) q += a[i] * a[i]; return Math.sqrt(q / Math.max(1, e - s)); };
const db = x => 20 * Math.log10(Math.max(x, 1e-12));
// bass fidelity: output bass vs input bass (both lowpassed at 100 Hz), best lag near the chain latency, best gain; residual in dB
function bassFidelity(inL, inR, oL, oR, lat) { const mi = new Float64Array(inL.length), mo = new Float64Array(oL.length); for (let i = 0; i < mi.length; i++) { mi[i] = 0.5 * (inL[i] + inR[i]); mo[i] = 0.5 * (oL[i] + oR[i]); }
  const a = new LP(100).run(mi), b = new LP(100).run(mo), s0 = SR, s1 = a.length - 4096; let best = { c: -2 };
  for (let lag = Math.max(0, lat - 300); lag <= lat + 300; lag += 1) { let ab = 0, aa = 0, bb = 0; for (let i = s0; i < s1; i += 4) { const x = a[i - lag], y = b[i]; ab += x * y; aa += x * x; bb += y * y; } const c = ab / Math.sqrt(aa * bb + 1e-20); if (c > best.c) best = { c, lag, g: ab / (aa + 1e-20) }; }
  let err = 0, ref = 0; for (let i = s0; i < s1; i++) { const x = a[i - best.lag] * best.g, y = b[i]; err += (y - x) ** 2; ref += y * y; }
  return { lag: best.lag, gainDb: db(Math.abs(best.g)), residualDb: 10 * Math.log10(err / (ref + 1e-20) + 1e-12), corr: best.c }; }
function bassMono(oL, oR) { const s = new Float64Array(oL.length), d = new Float64Array(oL.length); for (let i = 0; i < s.length; i++) { s[i] = oL[i] + oR[i]; d[i] = oL[i] - oR[i]; } const a = new LP(100).run(s), b = new LP(100).run(d); return db(rms(b, SR) / (rms(a, SR) + 1e-12)); }
function monoLoss(L, R) { let m = 0, st = 0; for (let i = SR; i < L.length; i++) { m += ((L[i] + R[i]) / 2) ** 2; st += (L[i] * L[i] + R[i] * R[i]) / 2; } return 10 * Math.log10(m / (st + 1e-20)); }
// clicks: 5 ms windows of >8 kHz energy on a pure low tone input; report worst window vs median and absolute level
function clicks(o) { const hp = new Float64Array(o.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const w = 2 * Math.PI * 8000 / SR, c = Math.cos(w), s = Math.sin(w), al = s / Math.SQRT2, a0 = 1 + al, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  for (let i = 0; i < o.length; i++) { const x = o[i], y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; hp[i] = y; }
  const W = 240, e = []; for (let i = SR / 2; i + W < o.length; i += W) e.push(rms(hp, i, i + W)); const sorted = e.slice().sort((a, b) => a - b), med = sorted[Math.floor(e.length / 2)], mx = sorted[e.length - 1];
  return { worstDbfs: db(mx), aboveMedianDb: db(mx) - db(med + 1e-9) }; }

function freshS() { globalThis.S = { nid: 1, uid: 1 }; }
function factory(name) { freshS(); return P.FACTORY[name](); }

// ================= 1. factory patches with the test song =================
log('\n== Factory patches: test song (20 s) ==');
const sng = song(20), tn = tone(6);
for (const name of Object.keys(P.FACTORY)) { const st = factory(name), pt = st.patch;
  const r = render(pt, sng.L, sng.R), lat = r.e.latency() + (pt.out.limit ? 64 : 0);
  const bf = bassFidelity(sng.L, sng.R, r.oL, r.oR, lat), bm = bassMono(r.oL, r.oR), ml = monoLoss(r.oL, r.oR) - monoLoss(sng.L, sng.R), loud = db(rms(r.oL, SR) + rms(r.oR, SR)) - db(rms(sng.L, SR) + rms(sng.R, SR));
  const t = render(pt, tn, tn), ck = clicks(t.oL); const pk = Math.max(...[r.oL, r.oR].map(a => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const finite = r.oL.every(isFinite) && r.oR.every(isFinite) && t.oL.every(isFinite);
  const generator = /no input|drone/i.test(name);
  const row = { name, lanes: pt.lanes, p99BlockMs: +r.p99.toFixed(3), latencyMs: +(lat / SR * 1000).toFixed(2), bassGainDb: +bf.gainDb.toFixed(2), bassResidualDb: +bf.residualDb.toFixed(1), bassMonoDb: +bm.toFixed(1), monoLossChangeDb: +ml.toFixed(2), loudnessChangeDb: +loud.toFixed(1), peak: +pk.toFixed(3), limiterActivePct: +r.limPct.toFixed(1), clickWorstDbfs: +ck.worstDbfs.toFixed(1), clickAboveMedianDb: +ck.aboveMedianDb.toFixed(1), rt: +r.rt.toFixed(1), worstBlockMs: +r.worst.toFixed(3), finite, generator };
  row.pass = finite && pk <= 0.8911 && (generator || (bf.residualDb < -25 && Math.abs(bf.gainDb) < 1 && bm < -40)) && r.p99 < 1; // p99 < 1 ms here leaves ~2.7x headroom for a slower phone
  OUT.patches.push(row);
  log(`${row.pass ? 'PASS' : 'FLAG'} ${name}: bass gain ${row.bassGainDb} dB, bass residual ${row.bassResidualDb} dB, bass L−R ${row.bassMonoDb} dB, mono change ${row.monoLossChangeDb} dB, loudness ${row.loudnessChangeDb} dB, peak ${row.peak}, limiting ${row.limiterActivePct}%, HF clicks ${row.clickWorstDbfs} dBFS (+${row.clickAboveMedianDb}), ${row.rt}× RT, p99 block ${row.p99BlockMs} ms (worst ${row.worstBlockMs})`); }

// ================= 2. every control of every processor =================
log('\n== Control sweep: each parameter at 0 and 1 vs default ==');
const sweepIn = song(3, 7);
function bands(x) { const N = 16384, fft = new D.FFT(N), out = new Float64Array(28); const acc = new Float64Array(N / 2); let frames = 0;
  for (let s = SR / 2; s + N <= x.length; s += N / 2) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft.run(re, im, false); for (let k = 0; k < N / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k]; frames++; }
  for (let b = 0; b < 28; b++) { const f0 = 25 * Math.pow(2, b / 3), f1 = f0 * Math.pow(2, 1 / 3); let e = 0; for (let k = Math.floor(f0 * N / SR); k < Math.ceil(f1 * N / SR); k++) e += acc[k]; out[b] = 10 * Math.log10(e / Math.max(1, frames) + 1e-20); } return out; }
function distance(a, b) { const A = bands(a.oL), Bb = bands(b.oL), A2 = bands(a.oR), B2 = bands(b.oR); let s = 0, n = 0; for (let i = 0; i < 28; i++) { if (A[i] < -100 && Bb[i] < -100) continue; s += (A[i] - Bb[i]) ** 2 + (A2[i] - B2[i]) ** 2; n += 2; }
  let d = 0, ref = 0, ds = 0, rs = 0; for (let i = SR / 2; i < a.oL.length; i++) { d += (a.oL[i] - b.oL[i]) ** 2 + (a.oR[i] - b.oR[i]) ** 2; ref += a.oL[i] ** 2 + a.oR[i] ** 2; const sa = a.oL[i] - a.oR[i], sb = b.oL[i] - b.oR[i]; ds += (sa - sb) ** 2; rs += sa * sa; }
  // the stereo image is judged on the side signal (L−R): a spatial control can reshape it while barely touching the full mix
  return { spec: Math.sqrt(s / Math.max(1, n)), wave: 10 * Math.log10(d / (ref + 1e-20) + 1e-15), side: 10 * Math.log10(ds / (rs + 1e-20) + 1e-15) }; }
const nv = (t, k, v, unit) => D.unmapV(unit ? D.DEF[t].unit[k] : D.DEF[t].glob[k], v);
// context per processor: a setting where every control has something to act on
const CTX = {
  band: () => ({ lanes: 4, g: { slope: nv('band', 'slope', 3), bump: 0.3, mix: 1 }, units: [{ pitch: nv('band', 'pitch', 200, 1), width: nv('band', 'width', 24, 1), gain: nv('band', 'gain', 0, 1) }, { pitch: nv('band', 'pitch', 2000, 1), width: nv('band', 'width', 36, 1), gain: nv('band', 'gain', -6, 1) }] }),
  time: () => ({ lanes: 4, g: { mix: 0.6, feedback: 0.5, bandpass: 0.15, rotate: 0.3, fade: nv('time', 'fade', 60) }, units: [5, 120, 310].map(ms => ({ delay: nv('time', 'delay', ms, 1), gain: nv('time', 'gain', -3, 1), cutoff: nv('time', 'cutoff', 1500, 1) })), mod: { key: 'delay', unit: true, depth: 0.2, freq: 3 } }),
  pitch: () => ({ lanes: 4, g: { mix: 0.6, feedback: 0.4, rotate: 0.3, window: nv('pitch', 'window', 60) }, units: [{ delay: nv('pitch', 'delay', 50, 1), pitch: nv('pitch', 'pitch', 7, 1), gain: nv('pitch', 'gain', -3, 1) }, { delay: nv('pitch', 'delay', 120, 1), pitch: nv('pitch', 'pitch', -5, 1), gain: nv('pitch', 'gain', -3, 1) }] }),
  comb: () => ({ lanes: 2, g: { mix: 0.5, damp: 0.3, warp: 0.2, phase: 0.2, predelay: nv('comb', 'predelay', 20) }, units: [110, 220, 330].map(f => ({ pitch: nv('comb', 'pitch', f, 1), decay: nv('comb', 'decay', 1.5, 1), gain: nv('comb', 'gain', -12, 1) })) }),
  gen: () => ({ lanes: 2, g: { mix: 1, gain: nv('gen', 'gain', 0), duck: nv('gen', 'duck', 0.4), react: nv('gen', 'react', 0.05), select: nv('gen', 'select', 4), sineG: 0.5, triG: 0.5, rectG: 0.5, noiseG: 0.5, sineT: 0.3, triT: 0.5, rectT: 0.3, noiseT: 0.5 }, units: [110, 330, 880].map(f => ({ pitch: nv('gen', 'pitch', f, 1), gain: nv('gen', 'gain', -6, 1) })) }),
  gain: () => ({ lanes: 2, g: { gain: nv('gain', 'gain', -12), muffle: 0.5, distance: 0.5 }, units: [] }),
  room: () => ({ lanes: 2, g: {}, units: [] }),
  space: () => ({ lanes: 2, g: { lowW: 0.2, midW: 0.55, highW: 0.9, lowD: 0, midD: 0.3, highD: 0.8, motion: 0.3, crossfeed: 0.3 }, units: [] }), // bands set differently so the split points have something to move
  play: () => ({ lanes: 2, g: { mix: 0.7, fade: 0.2, duration: nv('play', 'duration', 0.5), position: 0.5 }, units: [0, 1].map(k => ({ start: nv('play', 'start', 0.2 * k, 1), pitch: nv('play', 'pitch', k ? 7 : 0, 1), gain: nv('play', 'gain', -3, 1), play: 1 })), rec: 1 }),
};
function procPatch(type, ctx, edit) { const g = Object.assign({}, D.DEF[type].glob ? Object.fromEntries(Object.entries(D.DEF[type].glob).map(([k, d]) => [k, d.def])) : {}, ctx.g); const units = ctx.units.map((u, i) => Object.assign({ uid: i + 1 }, Object.fromEntries(Object.entries(D.DEF[type].unit).map(([k, d]) => [k, d.def])), u));
  const pt = { lanes: ctx.lanes, seed: 3, gen: 'g', out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'p', type, bypass: false, g, units, flags: { pairs: 1 } }], mods: [], wires: [] };
  if (ctx.mod) { pt.mods.push({ id: 'm', type: 'agitation', g: { freq: nv('agitation', 'freq', ctx.mod.freq), amp: 1 }, polyadic: true }); pt.wires.push({ id: 'w', src: 'm', dst: 'p', key: ctx.mod.key, unit: ctx.mod.unit, depth: ctx.mod.depth }); }
  if (edit) edit(pt.procs[0]); return pt; }
function renderCtx(type, ctx, edit) { const pt = procPatch(type, ctx, edit); return render(pt, sweepIn.L, sweepIn.R, ctx.rec ? { setup: e => { const p = e.procs[0]; p.rec = [new Float32Array(SR * 60), new Float32Array(SR * 60)]; const n = SR * 2; for (let i = 0; i < n; i++) { p.rec[0][i] = sweepIn.L[i]; p.rec[1][i] = sweepIn.R[i]; } p.len = n; } } : {}); }
// a few controls only act under a specific condition; give them that condition and their own baseline
const NEEDS = { 'play.declick': c => { c.g.fade = 0; } };
for (const type of Object.keys(CTX)) { const ctx0 = CTX[type](), base0 = renderCtx(type, ctx0); const d = D.DEF[type];
  // 'snap' (snapshot selector) is performed by the UI, so it is verified in the browser test (scripts: stage 3 UI), not here
  const params = [...Object.keys(d.glob).filter(k => !d.glob[k].ui).map(k => ({ k, unit: false })), ...Object.keys(d.unit).map(k => ({ k, unit: true }))];
  for (const { k, unit } of params) { let best = { spec: 0, wave: -150 }, finite = true; let ctx = ctx0, base = base0; const need = NEEDS[type + '.' + k]; if (need) { ctx = CTX[type](); need(ctx); base = renderCtx(type, ctx); }
    best.side = -150; for (const nval of [0, 1]) { const r = renderCtx(type, ctx, p => { if (unit) p.units[0][k] = nval; else p.g[k] = nval; }); if (!r.oL.every(isFinite)) finite = false; const dd = distance(base, r); if (dd.spec > best.spec) best.spec = dd.spec; if (dd.wave > best.wave) best.wave = dd.wave; if (dd.side > best.side) best.side = dd.side; }
    const pass = finite && (best.spec >= 0.5 || best.wave >= -30 || best.side >= -20); // audible: spectrum ≥ 0.5 dB, or mix difference within 30 dB, or stereo-image (side) difference within 20 dB // audible: ≥0.5 dB spectral change, or difference signal within 30 dB of the output
    OUT.controls.push({ type, key: k, scope: unit ? 'unit' : 'global', specDb: +best.spec.toFixed(2), diffDb: +best.wave.toFixed(1), sideDb: +best.side.toFixed(1), finite, pass });
    if (!pass || type === 'space') log(`${pass ? 'ok  ' : 'FLAG'} ${type}.${unit ? 'unit.' : ''}${k}: spectral ${best.spec.toFixed(2)} dB, difference ${best.wave.toFixed(1)} dB, side ${best.side.toFixed(1)} dB${finite ? '' : ', NON-FINITE'}`); }
  const rows = OUT.controls.filter(c => c.type === type); log(`${type}: ${rows.filter(c => c.pass).length}/${rows.length} controls have an audible effect`); }

// ================= 3. modulator controls: each parameter changes the modulation signal =================
log('\n== Modulator sweep ==');
function traj(type, over) { const d = D.DEF[type].glob, p = {}; for (const k in d) p[k] = D.mapN(d[k], d[k].def); Object.assign(p, { freq: 2, amp: 1, time: 0.3, infinite: 1, trigger: 0, chance: 1, smooth: 0.3, value: 0.6 }, over); const st = new D.ModState(type, 11), dt = B / SR, out = [];
  if (type === 'control' && over.delay === undefined) p.delay = 0.5; const v0 = p.value;
  for (let i = 0; i < Math.round(8 / dt); i++) { if (type === 'control') p.value = ((Math.floor(i * dt * 1.5) & 1) ? 1 : -1) * v0; if (type === 'peak' && over.trigger === undefined) p.trigger = (Math.floor(i * dt) & 1) ? 1 : 0; out.push(st.step(Object.assign({}, p), dt)); } return out; }
function tdist(a, b) { let d = 0, r = 0; for (let i = 0; i < a.length; i++) { d += (a[i] - b[i]) ** 2; r += a[i] ** 2 + 1e-9; } return Math.sqrt(d / a.length); }
for (const type of ['agitation', 'control', 'peak']) { const d = D.DEF[type].glob, base = traj(type, {}); let ok = 0;
  for (const k in d) { if (k === 'trigger') continue; let best = 0; for (const nval of [0, 1]) { const t = traj(type, { [k]: D.mapN(d[k], nval) }); best = Math.max(best, tdist(base, t)); }
    const pass = best >= 0.02; OUT.modulators.push({ type, key: k, rmsChange: +best.toFixed(3), pass }); if (pass) ok++; else log(`FLAG ${type}.${k}: modulation changes by only ${best.toFixed(4)}`); }
  log(`${type}: ${ok}/${Object.keys(d).length - (d.trigger ? 1 : 0)} parameters change the modulation`); }

// ================= 4. combination stress: random chains, every module type, 2/4/8 lanes =================
log('\n== Combination stress ==');
{ const R = D.mulberry(2026), types = Object.keys(CTX).concat(['viz']); let bad = 0, total = 0, worstRT = 1e9, worstBlock = 0, pkMax = 0;
  for (let t = 0; t < 60; t++) { const lanes = [2, 4, 8][t % 3], k = 2 + Math.floor(R() * 4), procs = [];
    for (let j = 0; j < k; j++) { const type = types[Math.floor(R() * types.length)], d = D.DEF[type], g = {}; for (const kk in d.glob) g[kk] = R(); const units = []; const U = d.max ? 1 + Math.floor(R() * Math.min(d.max, 8)) : 0;
      for (let u = 0; u < U; u++) { const o = { uid: u + 1 }; for (const kk in d.unit) o[kk] = R(); units.push(o); } procs.push({ id: 'p' + j, type, bypass: false, g, units, flags: { pairs: R() < 0.5 ? 1 : 0 }, lanes: R() < 0.3 ? (1 + Math.floor(R() * ((1 << lanes) - 1))) : 255 }); }
    const mods = [], wires = []; for (let m = 0; m < 3; m++) { const type = ['agitation', 'control', 'peak'][m], g = {}; for (const kk in D.DEF[type].glob) g[kk] = R(); mods.push({ id: 'm' + m, type, g, polyadic: R() < 0.7 }); }
    for (let w = 0; w < 5; w++) { const src = 'm' + Math.floor(R() * 3), tgt = procs[Math.floor(R() * procs.length)], d = D.DEF[tgt.type]; const keys = [...Object.keys(d.glob).map(x => [x, false]), ...Object.keys(d.unit).map(x => [x, true])]; if (!keys.length) continue; const [key, unit] = keys[Math.floor(R() * keys.length)]; wires.push({ id: 'w' + w, src, dst: tgt.id, key, unit, depth: (R() * 4 - 2) }); }
    wires.push({ id: 'wm', src: 'm0', dst: 'm1', key: 'value', unit: false, depth: 1 });
    const pt = { lanes, seed: t, gen: 'c' + t, out: { guard: 1, xover: 120, limit: 1, gain: 3, pan: [], lev: [] }, procs, mods, wires }; const s = song(4, t);
    const r = render(pt, s.L, s.R, { setup: e => { for (const p of e.procs) if (p.type === 'play') { p.setRec(true); } } }); total++;
    if (!(r.oL.every(isFinite) && r.oR.every(isFinite))) bad++; worstRT = Math.min(worstRT, r.rt); worstBlock = Math.max(worstBlock, r.worst); for (const v of r.oL) if (Math.abs(v) > pkMax) pkMax = Math.abs(v); }
  OUT.combos = { patches: total, nonFinite: bad, slowestRT: +worstRT.toFixed(2), worstBlockMs: +worstBlock.toFixed(3), peak: +pkMax.toFixed(4) };
  log(`${bad === 0 && pkMax <= 0.8911 ? 'PASS' : 'FLAG'} ${total} random chains (2–5 modules, 3 modulators incl. modulator→modulator, lane subsets): ${bad} non-finite, peak ${pkMax.toFixed(4)}, slowest ${worstRT.toFixed(2)}× RT, worst block ${worstBlock.toFixed(3)} ms`); }

// ================= 5. CPU scaling (dev machine; the phone is slower) =================
log('\n== CPU scaling on this machine (not the phone) ==');
{ const s = song(6, 9); for (const lanes of [2, 4, 8]) { const full = t => ({ id: t, type: t, bypass: false, g: {}, units: Array.from({ length: D.DEF[t].max }, (_, i) => ({ uid: i + 1, pitch: 0.2 + 0.03 * i, delay: 0.3 + 0.02 * i, width: 0.55, gain: 0.6, play: 0 })), flags: { pairs: 1 } });
    for (const t of ['band', 'time', 'pitch', 'comb', 'gen']) { const r = render({ lanes, seed: 1, gen: 'x', out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [Object.assign(full(t), { g: { spread: t === 'band' ? 0 : 1 } })], mods: [], wires: [] }, s.L, s.R);
      OUT.cpu.push({ lanes, module: t, units: D.DEF[t].max, rt: +r.rt.toFixed(1), worstBlockMs: +r.worst.toFixed(3) }); }
    log(`${lanes} lanes, every unit slot filled, Spread 100%: ` + OUT.cpu.filter(c => c.lanes === lanes).map(c => `${c.module}×${c.units} ${c.rt}×`).join(', ')); } }

require('fs').writeFileSync(__dirname + '/atelier-audit-results.json', JSON.stringify(OUT, null, 1));
const flags = OUT.patches.filter(p => !p.pass).length + OUT.controls.filter(c => !c.pass).length + OUT.modulators.filter(c => !c.pass).length + (OUT.combos.nonFinite ? 1 : 0);
log(`\nAUDIT DONE: ${flags} flag(s)`);
