// Offline verification for atelier-dsp.js. Run: node apps/atelier-test.js
'use strict';
const D = require('./atelier-dsp.js');
const SR = 48000, B = D.BLOCK;
const results = [];
function report(name, value, pass, note) { results.push({ name, value, pass, note }); console.log((pass ? 'PASS ' : 'FAIL ') + name + ' — ' + value + (note ? '  (' + note + ')' : '')); }
const n = (type, key, v, unit) => D.unmapV(unit ? D.DEF[type].unit[key] : D.DEF[type].glob[key], v);
function patch(over) { return Object.assign({ lanes: 2, seed: 12345, out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [], mods: [], wires: [] }, over); }
function render(pt, inL, inR) { const e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(pt))); const N = inL.length, oL = new Float32Array(N), oR = new Float32Array(N);
  const bl = new Float32Array(B), br = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B);
  for (let i = 0; i + B <= N; i += B) { bl.set(inL.subarray(i, i + B)); br.set(inR.subarray(i, i + B)); e.process(bl, br, ol, or); oL.set(ol, i); oR.set(or, i); } return { oL, oR, e }; }
function rngArr(N, seed) { N -= N % B; const r = D.mulberry(seed), a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = (r() * 2 - 1) * 0.5; return a; }
function sine(N, f, a = 0.5) { N -= N % B; const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = a * Math.sin(2 * Math.PI * f * i / SR); return x; }
function fitPhase(x, f, from, to) { let s = 0, c = 0; for (let i = from; i < to; i++) { s += x[i] * Math.sin(2 * Math.PI * f * i / SR); c += x[i] * Math.cos(2 * Math.PI * f * i / SR); } return { amp: 2 * Math.hypot(s, c) / (to - from), ph: Math.atan2(c, s) }; }
function domFreq(x, from, len, fLo = 1, fHi = SR / 2) { // zero-padded DFT peak with parabolic interpolation
  const N = 1 << Math.ceil(Math.log2(len * 4)), fft = new D.FFT(N), re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < len; i++) re[i] = x[from + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / len)); fft.run(re, im, false);
  let bi = 1, bv = 0; const mag = k => Math.hypot(re[k], im[k]); for (let k = Math.max(1, Math.floor(fLo * N / SR)); k < Math.min(N / 2 - 1, Math.ceil(fHi * N / SR)); k++) { const m = mag(k); if (m > bv) { bv = m; bi = k; } }
  const a = Math.log(mag(bi - 1) + 1e-20), b = Math.log(mag(bi) + 1e-20), c = Math.log(mag(bi + 1) + 1e-20); const p = 0.5 * (a - c) / (a - 2 * b + c); return (bi + p) * SR / N; }
const band = (units, g = {}) => ({ id: 'b', type: 'band', bypass: false, g, units, flags: { pairs: 1 } });

// T1 bit-identical bypass
{ const x = rngArr(SR, 1), y = rngArr(SR, 2);
  const pts = [patch({}), patch({ procs: [Object.assign(band([{ pitch: 0.5 }]), { bypass: true }), { id: 't', type: 'time', bypass: true, g: {}, units: [{}] }] })];
  let worst = 0; for (const pt of pts) { const r = render(pt, x, y); for (let i = 0; i < x.length; i++) worst = Math.max(worst, Math.abs(r.oL[i] - x[i]), Math.abs(r.oR[i] - y[i])); }
  report('Bypass is bit-identical (guard, limiter off)', 'max diff ' + worst, worst === 0); }

// T2 Band latency, dry alignment, flat split
{ const N = SR, imp = new Float32Array(N); imp[1000] = 1;
  const full = band([{ pitch: 0, width: 1, gain: n('band', 'gain', 0, 1) }], { slope: n('band', 'slope', 2) });
  let r = render(patch({ procs: [full] }), imp, imp); let pi = 0, pv = 0; for (let i = 0; i < N; i++) if (Math.abs(r.oL[i]) > pv) { pv = Math.abs(r.oL[i]); pi = i; }
  const lat = pi - 1000; report('Band latency equals declared latency', lat + ' samples (declared ' + r.e.procs[0].latency + ')', lat === r.e.procs[0].latency, 'peak ' + pv.toFixed(4));
  full.g.mix = 0.5; r = render(patch({ procs: [full] }), imp, imp); let peaks = 0; for (let i = 0; i < N; i++) if (Math.abs(r.oL[i]) > 0.2) peaks++;
  report('Band Mix 50% gives one aligned impulse (no comb)', peaks + ' sample(s) above 0.2', peaks === 1);
  // 4 complementary bands, Spread 100%, must sum flat
  const edges = [20, 200, 1200, 6000, 20000], units = [];
  for (let k = 0; k < 4; k++) { const lo = Math.log2(edges[k]), hi = Math.log2(edges[k + 1]); units.push({ pitch: n('band', 'pitch', Math.pow(2, (lo + hi) / 2), 1), width: n('band', 'width', 12 * (hi - lo) + (k === 0 ? 60 : 0) + (k === 3 ? 60 : 0), 1), gain: n('band', 'gain', 0, 1) }); }
  // widen outer bands beyond the audio range so only interior edges matter
  units[0].pitch = n('band', 'pitch', 20, 1); units[0].width = n('band', 'width', 2 * 12 * Math.log2(200 / 20), 1);
  units[3].pitch = n('band', 'pitch', 20000, 1); units[3].width = n('band', 'width', 2 * 12 * Math.log2(20000 / 6000), 1);
  const sp = band(units, { spread: 1, slope: n('band', 'slope', 3) }); r = render(patch({ lanes: 4, procs: [sp] }), imp, imp);
  const L = 8192, fft = new D.FFT(L), re = new Float64Array(L), im = new Float64Array(L); for (let i = 0; i < L; i++) re[i] = r.oL[1000 + 2048 - L / 2 + i] || 0; fft.run(re, im, false);
  let dev = 0; for (let k = Math.round(30 * L / SR); k < Math.round(18000 * L / SR); k++) dev = Math.max(dev, Math.abs(20 * Math.log10(Math.hypot(re[k], im[k]))));
  report('4-band split sums flat at Spread 100%', 'max deviation ' + dev.toFixed(3) + ' dB (30 Hz–18 kHz)', dev < 0.1); }

// T3 Time sub-sample delay accuracy (wet relative to dry)
{ for (const f of [1000, 8000]) for (const tau of [0.001, 0.01, 0.1, 1, 10]) {
    const x = sine(SR, f), pt = patch({ procs: [{ id: 't', type: 'time', bypass: false, g: { mix: 1, fade: 0 }, units: [{ delay: n('time', 'delay', tau, 1), gain: n('time', 'gain', 0, 1) }] }] });
    const r = render(pt, x, x); const a = fitPhase(r.oL, f, 24000, 48000), ref = fitPhase(x, f, 24000, 48000);
    // total delay of output vs input = tau + 2 samples (Time aligns its dry path by 2 samples)
    const want = tau / 1000 + 2 / SR, per = 1 / f; let dph = ref.ph - a.ph; let meas = dph / (2 * Math.PI * f);
    let err = meas - want; err -= per * Math.round(err / per); const errUs = err * 1e6; const magDb = 20 * Math.log10(a.amp / 0.5);
    report(`Time delay ${tau} ms @ ${f / 1000} kHz`, `error ${errUs.toFixed(3)} µs, level ${magDb.toFixed(2)} dB`, Math.abs(errUs) < 0.5 && magDb > -1.5); } }

// T4 Comb tuning, decay, odd-only phase
{ const N = SR * 3, imp = new Float32Array(N); imp[0] = 1;
  const comb = (g, u) => ({ id: 'c', type: 'comb', bypass: false, g: Object.assign({ mix: 1, damp: 0, warp: 0 }, g), units: [Object.assign({ pitch: n('comb', 'pitch', 220, 1), decay: n('comb', 'decay', 2, 1), gain: n('comb', 'gain', 0, 1) }, u)] });
  for (const f of [55, 220, 1760]) { const r = render(patch({ procs: [comb({}, { pitch: n('comb', 'pitch', f, 1) })] }), imp, imp); const m = domFreq(r.oL, 2000, 32768, f * 0.7, f * 1.4);
    const cents = 1200 * Math.log2(m / f); report(`Comb tuning ${f} Hz`, `${m.toFixed(2)} Hz, ${cents.toFixed(2)} cents`, Math.abs(cents) < 3); }
  for (const damp of [0, 0.3]) { const r = render(patch({ procs: [comb({ damp }, { pitch: n('comb', 'pitch', 220, 1) })] }), imp, imp);
    const env = t => fitPhase(r.oL, 220, Math.round(t * SR), Math.round(t * SR) + 4800).amp; // fundamental only
    const t60 = 60 / ((20 * Math.log10(env(0.2) / env(1.2))) / 1.0); report(`Comb T60 (set 2 s, damp ${damp})`, t60.toFixed(2) + ' s', damp === 0 ? Math.abs(t60 - 2) < 0.15 : t60 < 2, damp ? 'damping shortens HF; fundamental-weighted' : ''); }
  { const r = render(patch({ procs: [comb({ phase: 1 }, { pitch: n('comb', 'pitch', 220, 1) })] }), imp, imp);
    const L = 32768, fft = new D.FFT(L), re = new Float64Array(L), im = new Float64Array(L); for (let i = 0; i < L; i++) re[i] = r.oL[2000 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / L)); fft.run(re, im, false);
    const at = f => { let m = 0; const k0 = Math.round(f * L / SR); for (let k = k0 - 3; k <= k0 + 3; k++) m = Math.max(m, Math.hypot(re[k], im[k])); return 20 * Math.log10(m + 1e-12); };
    const odd = (at(220) + at(660)) / 2, even = (at(440) + at(880)) / 2; report('Comb Phase 100% rings odd harmonics only', `even ${(even - odd).toFixed(1)} dB below odd`, even - odd < -30); } }

// T5 Pitch shift accuracy
{ for (const st of [12, -7, 5]) { const x = sine(SR * 2, 440), pt = patch({ procs: [{ id: 'p', type: 'pitch', bypass: false, g: { mix: 1, window: n('pitch', 'window', 60), detect: 1 }, units: [{ delay: 0, pitch: n('pitch', 'pitch', st, 1), gain: n('pitch', 'gain', 0, 1) }] }] });
    const r = render(pt, x, x); const m = domFreq(r.oL, SR, 32768), want = 440 * Math.pow(2, st / 12), c = 1200 * Math.log2(m / want);
    report(`Pitch shift ${st > 0 ? '+' : ''}${st} st on 440 Hz`, `${m.toFixed(2)} Hz, ${c.toFixed(2)} cents`, Math.abs(c) < 5); } }

// T6 Gain module identity and distance
{ const x = rngArr(SR / 2, 7), pt = patch({ procs: [{ id: 'g', type: 'gain', bypass: false, g: {}, units: [] }] }); const r = render(pt, x, x); let w = 0; for (let i = 0; i < x.length - (x.length % B); i++) w = Math.max(w, Math.abs(r.oL[i] - x[i]));
  report('Gain at 0 dB / no muffle / no distance is exact', 'max diff ' + w, w === 0); }

// T7 Bass guard: allpass sum (flat magnitude) with latency-matched chain
{ const N = SR, imp = new Float32Array(N); imp[1000] = 1;
  for (const [name, procs] of [['empty chain', [{ id: 'g', type: 'gain', bypass: false, g: {}, units: [] }]], ['Band full-range, latency 2048', [band([{ pitch: 0, width: 1, gain: n('band', 'gain', 0, 1) }], { slope: n('band', 'slope', 2) })]], ['Band Mix 30%', [band([{ pitch: 0, width: 1, gain: n('band', 'gain', 0, 1) }], { slope: n('band', 'slope', 2), mix: 0.3 })]]]) {
    const r = render(patch({ out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs }), imp, imp);
    const L = 16384, fft = new D.FFT(L), re = new Float64Array(L), im = new Float64Array(L); for (let i = 0; i < L; i++) re[i] = r.oL[i]; fft.run(re, im, false);
    let dev = 0; for (let k = Math.round(20 * L / SR); k < Math.round(18000 * L / SR); k++) dev = Math.max(dev, Math.abs(20 * Math.log10(Math.hypot(re[k], im[k]))));
    report(`Bass guard sums flat (${name})`, 'max deviation ' + dev.toFixed(3) + ' dB, 20 Hz–18 kHz', dev < 0.2); } }

// T8 Modulators: determinism, polyadic independence, Peak chance statistics, cyclic period
{ const x = rngArr(SR * 2, 3);
  const mk = seed => patch({ seed, lanes: 4, procs: [band([1, 2, 3, 4].map(k => ({ pitch: 0.2 * k, width: 0.6 })), { mix: 1 })], mods: [{ id: 'a', type: 'agitation', g: { freq: n('agitation', 'freq', 2) }, polyadic: true }], wires: [{ id: 'w', src: 'a', dst: 'b', key: 'transpose', unit: false, depth: 0.5 }] });
  const r1 = render(mk(1), x, x), r2 = render(mk(1), x, x), r3 = render(mk(2), x, x); let same = 0, diff = 0; for (let i = 0; i < x.length; i++) { same = Math.max(same, Math.abs(r1.oL[i] - r2.oL[i])); diff = Math.max(diff, Math.abs(r1.oL[i] - r3.oL[i])); }
  report('Same seed renders bit-identical output', 'max diff ' + same, same === 0); report('Different seed renders different output', 'max diff ' + diff.toFixed(4), diff > 1e-3);
  const v = Array.from(r1.e.wires[0].vals); const distinct = new Set(v.map(q => q.toFixed(6))).size; report('Polyadic: 4 band instances get independent values', distinct + ' distinct of ' + v.length, distinct === v.length);
  // Peak: 16 instances, chance 40%
  const st = []; for (let j = 0; j < 16; j++) st.push(new D.ModState('peak', D.hash(9, j))); let fired = 0, trials = 400;
  const pv = (trig) => ({ trigger: trig, time: 0.05, slant: 0, ease: 2, delay: 0, repeat: 0, chance: 0.4, amp: 1, hold: 0, infinite: 0, running: 1 });
  for (let t = 0; t < trials; t++) { let cnt = 0; for (const s of st) { s.step(pv(1), B / SR); if (s.stage) cnt++; for (let k = 0; k < 30; k++) s.step(pv(0), B / SR); } fired += cnt; }
  const mean = fired / trials; report('Peak Chance 40% × 16 instances', 'mean ' + mean.toFixed(2) + ' fired per trigger (expected 6.4)', Math.abs(mean - 6.4) < 0.4);
  // Agitation cyclic 100% at 2 Hz: count zero crossings
  // frequency from the span between first and last upward zero crossings (robust to window edges)
  const a = new D.ModState('agitation', 5); let prev = null, first = null, last = null, cnt = 0, mx = 0; const dt = B / SR, steps = Math.round(40 / dt);
  for (let i = 0; i < steps; i++) { const o = a.step({ amp: 1, freq: 2, ease: 0, slant: 0, cyclic: 1, jitter: 0, running: 1 }, dt); if (prev !== null && prev < 0 && o >= 0) { if (first === null) first = i * dt; else { last = i * dt; cnt++; } } prev = o; mx = Math.max(mx, Math.abs(o)); }
  const fz = cnt / (last - first); report('Agitation Cyclic 100% oscillates at set frequency', fz.toFixed(3) + ' Hz (set 2 Hz), peak ' + mx.toFixed(3), Math.abs(fz - 2) < 0.005 && mx <= 1.0000001); }

// T9 Stability: 40 random hot patches, 8 s noise each — no NaN/Inf, limiter holds ceiling
{ let bad = 0, worst = 0; const R = D.mulberry(77); const types = ['band', 'time', 'pitch', 'comb', 'gen', 'gain', 'play'];
  for (let t = 0; t < 40; t++) { const procs = []; const k = 1 + Math.floor(R() * 4);
    for (let j = 0; j < k; j++) { const type = types[Math.floor(R() * types.length)], d = D.DEF[type], g = {}; for (const key in d.glob) g[key] = R(); if (d.glob.feedback) g.feedback = 0.7 + 0.3 * R();
      const units = []; const U = d.max ? 1 + Math.floor(R() * Math.min(d.max, 6)) : 0; for (let u = 0; u < U; u++) { const o = {}; for (const key in d.unit) o[key] = R(); units.push(o); } procs.push({ id: 'p' + j, type, bypass: false, g, units, flags: { pairs: 1 } }); }
    const pt = patch({ lanes: [2, 4, 8][t % 3], seed: t, out: { guard: 1, xover: 120, limit: 1, gain: 6, pan: [], lev: [] }, procs, mods: [{ id: 'a', type: 'agitation', g: { freq: R(), amp: 1 }, polyadic: true }], wires: [{ id: 'w', src: 'a', dst: 'p0', key: Object.keys(D.DEF[procs[0].type].glob)[0] || 'gain', unit: false, depth: 1 }] });
    const x = rngArr(SR * 8, 100 + t); x.forEach((v, i) => x[i] = v * 1.6); const r = render(pt, x, x);
    for (let i = 0; i < x.length; i++) { const a = r.oL[i], b = r.oR[i]; if (!isFinite(a) || !isFinite(b)) { bad++; break; } worst = Math.max(worst, Math.abs(a), Math.abs(b)); } }
  report('40 random hot patches: finite output', bad + ' patches produced NaN/Inf', bad === 0); report('Limiter ceiling (-1 dBFS = 0.891)', 'peak ' + worst.toFixed(4), worst <= 0.8913); }

// T10 CPU on this dev machine (NOT the phone)
{ const x = rngArr(SR * 10, 11), U = k => Array.from({ length: k }, (_, i) => ({ pitch: 0.2 + 0.05 * i, delay: 0.5 + 0.02 * i, width: 0.55, gain: 0.7 }));
  const pt = patch({ lanes: 4, out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [band(U(4)), { id: 't', type: 'time', bypass: false, g: { feedback: 0.4, bandpass: 0.3 }, units: U(16) }, { id: 'p', type: 'pitch', bypass: false, g: {}, units: U(4) }, { id: 'c', type: 'comb', bypass: false, g: {}, units: U(8) }], mods: [{ id: 'a', type: 'agitation', g: {}, polyadic: true }], wires: [{ id: 'w', src: 'a', dst: 't', key: 'delay', unit: true, depth: 0.1 }] });
  const t0 = process.hrtime.bigint(); render(pt, x, x); const ms = Number(process.hrtime.bigint() - t0) / 1e6; report('CPU, heavy 4-lane patch (dev machine, not phone)', (10000 / ms).toFixed(1) + '× realtime', true, 'Band 4, Time 16 taps, Pitch 4, Comb 8'); }

const failed = results.filter(r => !r.pass); console.log(`\n${results.length - failed.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed.length ? 1 : 0;

// T11 lane subset: Band on lanes 0-1 only must stay time-aligned with untouched lanes 2-3 (bass guard on)
{ const N = SR, imp = new Float32Array(N); imp[1000] = 1;
  const b = Object.assign(band([{ pitch: 0, width: 1, gain: n('band', 'gain', 0, 1) }], { slope: n('band', 'slope', 2) }), { lanes: 0b0011 });
  const r = render(patch({ lanes: 4, out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [b] }), imp, imp);
  const L = 16384, fft = new D.FFT(L), re = new Float64Array(L), im = new Float64Array(L); for (let i = 0; i < L; i++) re[i] = r.oL[i]; fft.run(re, im, false);
  let dev = 0; for (let k = Math.round(20 * L / SR); k < Math.round(18000 * L / SR); k++) dev = Math.max(dev, Math.abs(20 * Math.log10(Math.hypot(re[k], im[k]))));
  report('Lane-subset Band stays aligned with untouched lanes', 'max deviation ' + dev.toFixed(3) + ' dB', dev < 0.2);
  const failed2 = results.filter(r => !r.pass); console.log(`\n${results.length - failed2.length}/${results.length} passed (incl. T11)`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed2.length ? 1 : 0; }

// ===== Regression tests for the independent review (2026-12-09) =====
function eng(pt) { const e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(pt))); return e; }
function run(e, inL, inR) { const N = inL.length, oL = new Float32Array(N), oR = new Float32Array(N), bl = new Float32Array(B), br = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B);
  for (let i = 0; i + B <= N; i += B) { bl.set(inL.subarray(i, i + B)); br.set(inR.subarray(i, i + B)); e.process(bl, br, ol, or); oL.set(ol, i); oR.set(or, i); } return { oL, oR }; }
const peakOf = (a, from = 0, to = a.length) => { let p = 0; for (let i = from; i < to; i++) p = Math.max(p, Math.abs(a[i])); return p; };
const silence = n => new Float32Array(n);
// R1 modulator type swap on a reused id must not crash or go NaN
{ let ok = true; try { const g = { id: 'g', type: 'gen', bypass: false, g: { mix: 1 }, units: [{ uid: 1, pitch: 0.5, gain: 0.8 }] };
    const e = eng(patch({ gen: 'A', procs: [g], mods: [{ id: 'm2', type: 'peak', g: { infinite: 1 }, polyadic: true }], wires: [{ id: 'w', src: 'm2', dst: 'g', key: 'ratio', unit: false, depth: 0.5 }] })); run(e, silence(SR / 2), silence(SR / 2));
    for (const gen of ['A', 'B']) { e.setPatch(JSON.parse(JSON.stringify(patch({ gen, procs: [g], mods: [{ id: 'm2', type: 'control', g: {}, polyadic: true }], wires: [{ id: 'w', src: 'm2', dst: 'g', key: 'ratio', unit: false, depth: 0.5 }] })))); const r = run(e, silence(SR / 2), silence(SR / 2)); if (!r.oL.every(isFinite)) ok = false; if (!e.wires[0].vals.every(isFinite)) ok = false; } } catch (err) { ok = false; console.log(err); }
  report('Reused modulator id with a new type: no crash, finite', ok ? 'ok' : 'broken', ok); }
// R2 Play stress: recorded noise, extreme settings, single-shot end, voice cap
{ const R = D.mulberry(5); let bad = 0, maxV = 0, t0 = Date.now();
  for (let t = 0; t < 60; t++) { const g = {}; for (const k in D.DEF.play.glob) g[k] = R(); if (t % 3 === 0) { g.fade = 1; g.slant = 0; } if (t % 4 === 0) g.duration = 0; g.mix = 1;
    const units = []; for (let u = 0; u < 4; u++) { const o = { uid: u }; for (const k in D.DEF.play.unit) o[k] = R(); o.play = 1; units.push(o); }
    const e = eng(patch({ procs: [{ id: 'p', type: 'play', bypass: false, g, units }] })); const p = e.procs[0]; p.setRec(true); run(e, rngArr(SR / 4, t), rngArr(SR / 4, t + 1)); p.setRec(false);
    const r = run(e, silence(SR), silence(SR)); if (!r.oL.every(isFinite)) bad++; for (const [, H] of p.us) maxV = Math.max(maxV, H.v.length); }
  report('Play stress (60 extreme patches): finite, bounded voices', `${bad} bad, max ${maxV} voices, ${(Date.now() - t0)} ms`, bad === 0 && maxV <= 4); }
{ const mk = st => { const e = eng(patch({ procs: [{ id: 'p', type: 'play', bypass: false, g: { loop: 0, mix: 1, fade: 0.1, duration: 1 }, units: [{ uid: 1, start: n('play', 'start', st, 1), play: 1, pitch: 0.5, gain: n('play', 'gain', 0, 1) }] }] }));
    const p = e.procs[0]; p.setRec(true); run(e, sine(SR / 2, 300), sine(SR / 2, 300)); p.setRec(false); const r = run(e, silence(SR * 4), silence(SR * 4)); return peakOf(r.oL, SR * 3, SR * 4); };
  const a = mk(-0.37), b = mk(0.33); report('Play single-shot ends (Start −37% and 33%)', `last-second peak ${a.toFixed(4)} / ${b.toFixed(4)}`, a < 1e-6 && b < 1e-6); }
// R3 un-bypass and unit replacement never replay stale audio
{ const t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: 0 }, units: [{ uid: 1, delay: n('time', 'delay', 500, 1), gain: n('time', 'gain', 0, 1) }] };
  const e = eng(patch({ gen: 'x', procs: [t] })); run(e, sine(SR / 4, 200), sine(SR / 4, 200)); t.bypass = true; e.setPatch(JSON.parse(JSON.stringify(patch({ gen: 'x', procs: [t] })))); run(e, silence(SR / 4), silence(SR / 4));
  t.bypass = false; e.setPatch(JSON.parse(JSON.stringify(patch({ gen: 'x', procs: [t] })))); const r = run(e, silence(SR), silence(SR)); report('Time un-bypass replays nothing', 'peak ' + peakOf(r.oL).toExponential(2), peakOf(r.oL) < 1e-6); }
{ const c = u => ({ id: 'c', type: 'comb', bypass: false, g: { mix: 1, damp: 0 }, units: u });
  const e = eng(patch({ gen: 'y', procs: [c([{ uid: 1, pitch: n('comb', 'pitch', 110, 1), decay: 1, gain: n('comb', 'gain', 0, 1) }])] })); const imp = silence(SR / 4); imp[10] = 1; run(e, imp, imp);
  e.setPatch(JSON.parse(JSON.stringify(patch({ gen: 'y', procs: [c([])] })))); run(e, silence(SR / 4), silence(SR / 4));
  e.setPatch(JSON.parse(JSON.stringify(patch({ gen: 'y', procs: [c([{ uid: 2, pitch: n('comb', 'pitch', 330, 1), decay: 1, gain: n('comb', 'gain', 0, 1) }])] })))); const r = run(e, silence(SR), silence(SR));
  report('Comb: a new unit starts silent (no inherited ringing)', 'peak ' + peakOf(r.oL).toExponential(2), peakOf(r.oL) < 1e-6); }
// R4 Comb warp keeps the fundamental in tune at high pitch
{ const imp = silence(SR * 2); imp[0] = 1; let worst = 0, txt = [];
  for (const f of [220, 1000, 2000, 4000]) { const r = render(patch({ procs: [{ id: 'c', type: 'comb', bypass: false, g: { mix: 1, damp: 0, warp: 1 }, units: [{ uid: 1, pitch: n('comb', 'pitch', f, 1), decay: n('comb', 'decay', 2, 1), gain: n('comb', 'gain', 0, 1) }] }] }), imp, imp);
    const m = domFreq(r.oL, 2000, 32768, f * 0.8, f * 1.25), c = 1200 * Math.log2(m / f); worst = Math.max(worst, Math.abs(c)); txt.push(`${f}:${c.toFixed(1)}`); }
  report('Comb Warp 100% fundamental tuning (220 Hz–4 kHz)', txt.join(' ') + ' cents', worst < 5); }
// R5 positive unipolar modulation can switch a boolean on
{ const e = eng(patch({ procs: [{ id: 'p', type: 'pitch', bypass: false, g: {}, units: [{ uid: 1, freeze: 0 }] }], mods: [{ id: 'k', type: 'peak', g: { trigger: 1, hold: 1, time: 0 }, polyadic: true }], wires: [{ id: 'w', src: 'k', dst: 'p', key: 'freeze', unit: true, depth: 1 }] }));
  run(e, silence(SR / 10), silence(SR / 10)); const v = e.val(e.procs[0], 'freeze', 0, 0); report('Peak at +100% switches Pitch Freeze on', 'freeze = ' + v, v === 1); }
// R6 Agitation responds to frequency changes immediately; slant extremes still cover the range
{ const a = new D.ModState('agitation', 3), dt = B / SR, P = f => ({ amp: 1, freq: f, ease: 0, slant: 0, cyclic: 1, jitter: 0, running: 1 });
  for (let i = 0; i < 200; i++) a.step(P(0.002), dt); let lo = 9, hi = -9; for (let i = 0; i < Math.round(0.3 / dt); i++) { const o = a.step(P(20), dt); lo = Math.min(lo, o); hi = Math.max(hi, o); }
  report('Agitation 0.002 → 20 Hz moves within 0.3 s', `range ${lo.toFixed(2)}…${hi.toFixed(2)}`, hi - lo > 1.5);
  for (const sl of [1, -1]) { const b = new D.ModState('agitation', 4); let l2 = 9, h2 = -9; for (let i = 0; i < Math.round(5 / dt); i++) { const o = b.step({ amp: 1, freq: 10, ease: 0, slant: sl, cyclic: 1, jitter: 0, running: 1 }, dt); l2 = Math.min(l2, o); h2 = Math.max(h2, o); }
    report(`Agitation slant ${sl > 0 ? '+' : ''}${sl * 100}% keeps full range`, `${l2.toFixed(2)}…${h2.toFixed(2)}`, l2 < -0.9 && h2 > 0.9); } }
// R7 limiter: no instant gain steps on a spike, strict ceiling
{ const x = sine(SR / 2, 220, 0.5); x[12000] = 2; const r = render(patch({ out: { guard: 0, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 'g', type: 'gain', bypass: false, g: {}, units: [] }] }), x, x);
  let step = 0; for (let i = 12000; i < 12200; i++) { const a = x[i - 64] ? r.oL[i] / x[i - 64] : null, b = x[i - 65] ? r.oL[i - 1] / x[i - 65] : null; if (a !== null && b !== null && Math.abs(x[i - 64]) > 0.05 && Math.abs(x[i - 65]) > 0.05) step = Math.max(step, Math.abs(a - b)); }
  report('Limiter gain moves smoothly on a spike', 'max gain change per sample ' + step.toFixed(4) + ', peak ' + peakOf(r.oL).toFixed(4), step < 0.06 && peakOf(r.oL) <= 0.891); }
// R8 long chains: bass stays flat with 9 and 24 Band modules
{ for (const k of [9, 24]) { const N = SR * 2, imp = silence(N); imp[1000] = 1; const procs = []; for (let i = 0; i < k; i++) procs.push(Object.assign(band([{ pitch: 0, width: 1, gain: n('band', 'gain', 0, 1) }], { slope: n('band', 'slope', 2) }), { id: 'b' + i }));
    const r = render(patch({ out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs }), imp, imp); const L = 65536, fft = new D.FFT(L), re = new Float64Array(L), im = new Float64Array(L); for (let i = 0; i < L; i++) re[i] = r.oL[i]; fft.run(re, im, false);
    let dev = 0; for (let q = Math.round(20 * L / SR); q < Math.round(150 * L / SR); q++) dev = Math.max(dev, Math.abs(20 * Math.log10(Math.hypot(re[q], im[q]))));
    report(`Bass guard with ${k} Band modules (latency ${k * 2047})`, 'max deviation 20–150 Hz ' + dev.toFixed(3) + ' dB', dev < 1); } }
// R9 zipper: Gen gain driven by a fast Peak has no block-boundary jumps beyond the waveform's own slope
{ const pt = patch({ procs: [{ id: 'g', type: 'gen', bypass: false, g: { mix: 1, duck: 0.5, sineG: 1, ratio: 0.25 }, units: [{ uid: 1, pitch: n('gen', 'pitch', 200, 1), gain: 0 }] }], mods: [{ id: 'k', type: 'peak', g: { trigger: 1, infinite: 1, time: n('peak', 'time', 0.04), slant: 0.5, ease: 0.5 }, polyadic: true }], wires: [{ id: 'w', src: 'k', dst: 'g', key: 'gain', unit: true, depth: 0.83 }] });
  const r = render(pt, silence(SR), silence(SR)); let atB = 0, inB = 0; for (let i = 1; i < SR; i++) { const d = Math.abs(r.oL[i] - r.oL[i - 1]); if (i % B === 0) atB = Math.max(atB, d); else inB = Math.max(inB, d); }
  report('Modulated gain: no zipper at block edges', `edge jump ${atB.toFixed(4)} vs in-block max ${inB.toFixed(4)}`, atB <= inB * 1.05); }
// R10 Viz on a lane subset reports only its own lanes
{ const e = eng(patch({ lanes: 4, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [], lanes: 0b0110 }] })); run(e, rngArr(SR / 4, 1), rngArr(SR / 4, 2)); const rep = e.procs[0].report();
  report('Viz on lanes 2–3 reports 2 lanes', rep.rms.length + ' lanes, ids ' + JSON.stringify(rep.lanes), rep.rms.length === 2); }
// R11 staggered Band frames: all 4 lane pairs at 8 lanes keep identical latency (impulse lands on the same sample in every lane)
{ const e = eng(patch({ lanes: 8, procs: [Object.assign(band([{ pitch: 0, width: 1, gain: n('band', 'gain', 0, 1) }], { slope: n('band', 'slope', 2), spread: 1 }), { lanes: 255 })] }));
  const N = SR / 2, imp = silence(N); imp[3000] = 1; const at = []; const bl = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B), lanePk = Array.from({ length: 8 }, () => [0, 0]);
  for (let i = 0; i + B <= N; i += B) { bl.set(imp.subarray(i, i + B)); e.process(bl, bl, ol, or); for (let c = 0; c < 8; c++) for (let k = 0; k < B; k++) { const v = Math.abs(e.lanes[c][k]); if (v > lanePk[c][0]) lanePk[c] = [v, i + k]; } }
  const pos = lanePk.map(q => q[1] - 3000); report('8 lanes: every lane pair has the same Band latency', 'latencies ' + [...new Set(pos)].join(','), new Set(pos).size === 1 && pos[0] === 2047); }
{ const failed3 = results.filter(r => !r.pass); console.log(`\nFINAL ${results.length - failed3.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed3.length ? 1 : 0; }

// ===== Stage 3 tests =====
// S1 Time Speed 1x is bit-identical to the pre-Speed engine (additive feature)
{ const prev = require('/tmp/atelier-dsp.stage2.js'); const x = rngArr(SR, 21);
  const t = { id: 't', type: 'time', bypass: false, g: { mix: 0.5, feedback: 0.6, rotate: 0.3, bandpass: 0.2, fade: 0 }, units: [{ uid: 1, delay: n('time', 'delay', 3.3, 1), gain: n('time', 'gain', -3, 1) }, { uid: 2, delay: n('time', 'delay', 77, 1), gain: n('time', 'gain', -6, 1) }] };
  const a = render(patch({ lanes: 4, procs: [t] }), x, x); const e2 = new prev.Engine(SR); e2.setPatch(JSON.parse(JSON.stringify(patch({ lanes: 4, procs: [t] }))));
  const b = run(e2, x, x); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]));
  report('Time Speed 1× identical to engine before Speed existed', 'max diff ' + d, d === 0, 'reference: committed stage-2 engine'); }
// S2 Speed with Fade 0: no pitch change, delay = D / speed; Speed with Fade > 0: repitch by 1/speed
{ for (const sp of [0.5, 2]) { const x = sine(SR * 3, 440), t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: 0, speed: n('time', 'speed', sp) }, units: [{ uid: 1, delay: n('time', 'delay', 100, 1), gain: n('time', 'gain', 0, 1) }] };
    const r = render(patch({ procs: [t] }), x, x); const f = domFreq(r.oL, SR * 2, 16384); report(`Time Speed ${sp}× with Fade 0 keeps pitch`, f.toFixed(2) + ' Hz (in 440)', Math.abs(1200 * Math.log2(f / 440)) < 5); }
  for (const sp of [0.5, 2]) { const x = sine(SR * 3, 440), t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: n('time', 'fade', 300), speed: n('time', 'speed', sp) }, units: [{ uid: 1, delay: n('time', 'delay', 300, 1), gain: n('time', 'gain', 0, 1) }] };
    const r = render(patch({ procs: [t] }), x, x); const f = domFreq(r.oL, SR * 2, 16384, 100, 2000), want = 440 / sp; report(`Time Speed ${sp}× with Fade 300 ms repitches by 1/speed`, f.toFixed(1) + ' Hz (expect ' + want + ')', Math.abs(1200 * Math.log2(f / want)) < 10); }
  { const imp = silence(SR); imp[1000] = 1; const t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: 0, speed: n('time', 'speed', 0.5) }, units: [{ uid: 1, delay: n('time', 'delay', 100, 1), gain: n('time', 'gain', 0, 1) }] };
    const r = render(patch({ procs: [t] }), imp, imp); let pi = 0, pv = 0; for (let i = 0; i < SR; i++) if (Math.abs(r.oL[i]) > pv) { pv = Math.abs(r.oL[i]); pi = i; } const ms = (pi - 1000) / SR * 1000;
    report('Time Speed 0.5× doubles the delay (100 ms → 200 ms)', ms.toFixed(2) + ' ms', Math.abs(ms - 200) < 0.2); }
  // switching speed back and forth stays finite and continuous
  { const x = sine(SR * 2, 330), t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: 0, feedback: 0.5 }, units: [{ uid: 1, delay: n('time', 'delay', 50, 1), gain: n('time', 'gain', 0, 1) }] };
    const e = eng(patch({ gen: 's', procs: [t] })); let fin = true, jump = 0, natural = 0, prevV = null; const seg = 12032;
    for (let k = 0; k < 7; k++) { t.g.speed = n('time', 'speed', k & 1 ? 1.5 : 1); e.setPatch(JSON.parse(JSON.stringify(patch({ gen: 's', procs: [t] })))); const r = run(e, x.subarray(k * seg, (k + 1) * seg), x.subarray(k * seg, (k + 1) * seg)); if (!r.oL.every(isFinite)) fin = false;
      if (prevV !== null) jump = Math.max(jump, Math.abs(r.oL[0] - prevV)); for (let i = 1; i < r.oL.length; i++) natural = Math.max(natural, Math.abs(r.oL[i] - r.oL[i - 1])); prevV = r.oL[r.oL.length - 1]; }
    report('Time Speed switching 1× ↔ 1.5×: finite, no join click', 'join step ' + jump.toFixed(4) + ' vs in-segment max ' + natural.toFixed(4), fin && jump <= natural * 1.5); } }
// S3 Viz scope returns columns, raw samples, and an autocorrelation period
{ const e = eng(patch({ procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] })); const v = e.procs[0]; v.scopeOn(); const x = sine(SR, 220); run(e, x, x);
  const a = v.scope({ span: 2, cols: 300, trig: 'free' }), b = v.scope({ span: 0.005, cols: 300, trig: 'auto' }), c = v.scope({ span: 0.01, trig: 'edge', thr: 0.1 });
  const okA = a.lanes[0].mn.length === 300 && a.lanes[0].mx[150] > 0.45, okB = Math.abs(b.period - 220) < 3 && b.lanes[0].raw.length === 240, okC = c.lanes[0].raw[0] >= 0.1 && c.lanes[0].raw[0] < 0.2;
  report('Viz scope: 2 s columns, autocorrelation period, edge trigger', `cols ${a.lanes[0].mn.length}, period ${b.period.toFixed(1)} Hz, edge starts at ${c.lanes[0].raw[0].toFixed(3)}`, okA && okB && okC); }
// S4 Play.load plays the loaded audio
{ const e = eng(patch({ procs: [{ id: 'p', type: 'play', bypass: false, g: { mix: 1, loop: 1, fade: 0.05 }, units: [{ uid: 1, play: 1, start: n('play', 'start', 0, 1), pitch: 0.5, gain: n('play', 'gain', 0, 1) }] }] }));
  const src = sine(SR * 2, 523.25); e.procs[0].load(src, src); const r = run(e, silence(SR), silence(SR)); const f = domFreq(r.oL, SR / 4, 16384); report('Play plays a loaded file', f.toFixed(2) + ' Hz (file 523.25)', Math.abs(1200 * Math.log2(f / 523.25)) < 3); }
{ const failed4 = results.filter(r => !r.pass); console.log(`\nSTAGE3 ${results.length - failed4.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed4.length ? 1 : 0; }
// S5 extreme Speed: 4x, 1 s grains, delay near the buffer end, 8 lanes — no stale audio from wraparound, finite
{ const t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: 1, speed: 1, feedback: 0.3 }, units: [{ uid: 1, delay: 1, gain: n('time', 'gain', 0, 1) }] };
  const e = eng(patch({ lanes: 8, procs: [t] })); const x = sine(SR * 2, 200); run(e, x, x); const r = run(e, silence(SR * 14), silence(SR * 14));
  // after the input stops, everything decays; with wraparound the old 200 Hz tone would keep returning
  const tail = peakOf(r.oL, SR * 13, SR * 14); report('Speed 4×, 1 s grains, 10 s delay: no wraparound replay, finite', 'last-second peak ' + tail.toExponential(2) + ', finite ' + r.oL.every(isFinite), r.oL.every(isFinite) && tail < 0.05); }
{ const failed5 = results.filter(r => !r.pass); console.log(`\nSTAGE3b ${results.length - failed5.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed5.length ? 1 : 0; }

// ===== Stage 4: Space =====
{ const sp = g => ({ id: 's', type: 'space', bypass: false, g, units: [] });
  // Q1 defaults are an exact passthrough
  { const x = rngArr(SR, 31), y = rngArr(SR, 32), r = render(patch({ procs: [sp({})] }), x, y); let d = 0; for (let i = 2047; i < x.length; i++) d = Math.max(d, Math.abs(r.oL[i] - x[i - 2047]), Math.abs(r.oR[i] - y[i - 2047])); report('Space at defaults is an exact delayed copy (2047 samples)', 'max diff ' + d.toExponential(2), d < 1e-6); }
  // Q2 mono sum unchanged for random settings (crossfeed off)
  { const R = D.mulberry(41); let worst = 0; for (let t = 0; t < 12; t++) { const g = {}; for (const k of ['lowW', 'midW', 'highW', 'lowD', 'midD', 'highD', 'xlo', 'xhi', 'motion']) g[k] = R(); const x = rngArr(SR / 2, 50 + t), y = rngArr(SR / 2, 70 + t);
      const r = render(patch({ lanes: [2, 4, 8][t % 3], procs: [sp(g)] }), x, y); for (let i = 2047; i < x.length; i++) worst = Math.max(worst, Math.abs((r.oL[i] + r.oR[i]) - (x[i - 2047] + y[i - 2047]))); }
    report('Space keeps the mono sum (L+R) exact (delayed), 12 random settings', 'max error ' + worst.toExponential(2), worst < 1e-5); }
  // Q3 high-band width 0 removes highs' side; low band untouched
  { const x = rngArr(SR * 2, 61), y = rngArr(SR * 2, 62), r = render(patch({ procs: [sp({ highW: 0 })] }), x, y);
    const side = (a, b) => { const s = new Float32Array(a.length); for (let i = 0; i < a.length; i++) s[i] = (a[i] - b[i]) / 2; return s; }, si = side(x, y), so = side(r.oL, r.oR);
    const bandE = (s, f0, f1, off = 0) => { const N = 16384, fft = new D.FFT(N), re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = s[SR / 2 + off + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft.run(re, im, false); let e = 0; for (let k = Math.round(f0 * N / SR); k < Math.round(f1 * N / SR); k++) e += re[k] ** 2 + im[k] ** 2; return 10 * Math.log10(e); };
    const hiDrop = bandE(si, 10000, 18000) - bandE(so, 10000, 18000, 2047), loChange = bandE(so, 40, 150, 2047) - bandE(si, 40, 150); // output is 2047 samples late
    report('Space high width 0: highs go mono, lows untouched', `side 10–18 kHz −${hiDrop.toFixed(1)} dB, side 40–150 Hz change ${loChange.toFixed(2)} dB`, hiDrop > 25 && Math.abs(loChange) < 0.3); }
  // Q4 diffuse decorrelates only its band: mono input, high diffuse 100%
  { const x = rngArr(SR * 2, 63), r = render(patch({ procs: [sp({ highD: 1, highW: 0.5 })] }), x, x);
    const corrBand = (a, b, f0, f1) => { const N = 8192, fft = new D.FFT(N); let sab = 0, saa = 0, sbb = 0; for (let s0 = SR / 2; s0 + N <= a.length; s0 += N) { const ar = new Float64Array(N), ai = new Float64Array(N), br = new Float64Array(N), bi = new Float64Array(N); for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); ar[i] = a[s0 + i] * w; br[i] = b[s0 + i] * w; } fft.run(ar, ai, false); fft.run(br, bi, false);
        for (let k = Math.round(f0 * N / SR); k < Math.round(f1 * N / SR); k++) { sab += ar[k] * br[k] + ai[k] * bi[k]; saa += ar[k] ** 2 + ai[k] ** 2; sbb += br[k] ** 2 + bi[k] ** 2; } } return sab / Math.sqrt(saa * sbb); };
    const hi = corrBand(r.oL, r.oR, 6000, 16000), low = corrBand(r.oL, r.oR, 50, 200);
    report('Space high diffuse: highs decorrelate, lows stay correlated', `L/R correlation highs ${hi.toFixed(2)}, lows ${low.toFixed(3)}`, hi < 0.5 && low > 0.99); }
  // Q5 motion + crossfeed finite, bounded
  { const x = rngArr(SR * 3, 64), y = rngArr(SR * 3, 65), r = render(patch({ lanes: 4, procs: [sp({ midD: 1, highD: 1, motion: 1, crossfeed: 1, highW: 1, midW: 1 })] }), x, y); const pk = Math.max(peakOf(r.oL), peakOf(r.oR));
    report('Space with full motion and crossfeed stays finite and bounded', 'peak ' + pk.toFixed(3) + ' (input peak 0.5)', r.oL.every(isFinite) && pk < 1.5); } }
// R-S3 review regressions: leaving Speed with Fade on is click-free; dry path exact across switches; no grain wrap at 4x/1 s/10 s×4
{ const x = sine(SR * 3, 100); let worstJoin = 0, natural = 0, dryErr = 0;
  for (const sp of [2, 0.5, 1.37, 0.73]) { const t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: n('time', 'fade', 50) }, units: [{ uid: 1, delay: n('time', 'delay', 120, 1), gain: n('time', 'gain', 0, 1) }] };
    const e = eng(patch({ gen: 'q', procs: [t] })); const seg = 128 * 150; let prev = null;
    for (let k = 0; k < 4; k++) { t.g.speed = n('time', 'speed', k & 1 ? sp : 1); e.setPatch(JSON.parse(JSON.stringify(patch({ gen: 'q', procs: [t] })))); const r = run(e, x.subarray(k * seg, (k + 1) * seg), x.subarray(k * seg, (k + 1) * seg));
      if (prev !== null) worstJoin = Math.max(worstJoin, Math.abs(r.oL[0] - prev)); for (let i = 1; i < r.oL.length; i++) natural = Math.max(natural, Math.abs(r.oL[i] - r.oL[i - 1])); prev = r.oL[r.oL.length - 1]; }
    const t2 = { id: 't', type: 'time', bypass: false, g: { mix: 0, fade: 0 }, units: [{ uid: 1, delay: 0.5, gain: 0.8 }] }, e2 = eng(patch({ gen: 'z', procs: [t2] })), y = rngArr(seg * 4, 77); let pos = 0;
    for (let k = 0; k < 4; k++) { t2.g.speed = n('time', 'speed', k & 1 ? sp : 1); e2.setPatch(JSON.parse(JSON.stringify(patch({ gen: 'z', procs: [t2] })))); const r = run(e2, y.subarray(pos, pos + seg), y.subarray(pos, pos + seg)); for (let i = 0; i < seg; i++) { const want = pos + i - 2 >= 0 ? y[pos + i - 2] : 0; dryErr = Math.max(dryErr, Math.abs(r.oL[i] - want)); } pos += seg; } }
  report('Leaving Speed with Fade on is click-free', 'worst join ' + worstJoin.toFixed(4) + ' vs in-signal max ' + natural.toFixed(4), worstJoin <= natural * 1.5);
  report('Dry path exact across Speed switches (Mix 0)', 'max error ' + dryErr.toExponential(2), dryErr < 1e-6); }
const lagCheck = (D) => { const SR = 48000, B = 128, n = (k, v, u) => D.unmapV(u ? D.DEF.time.unit[k] : D.DEF.time.glob[k], v); let worst = 0, size = 0;
  for (const [sp, fade, lanes] of [[4, 1000, 2], [4, 1000, 8], [2, 500, 2]]) { const t = { id: 't', type: 'time', bypass: false, g: { mix: 1, fade: n('fade', fade), speed: n('speed', sp), scale: 1 }, units: [{ uid: 1, delay: 1, gain: n('gain', 0, 1) }], flags: {} };
    const e = new D.Engine(SR); e.setPatch({ lanes, seed: 1, gen: 'a', out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [t], mods: [], wires: [] }); const p = e.procs[0]; size = p.mask + 1;
    const bl = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B);
    for (let b = 0; b < Math.round(SR * 6 / B); b++) { e.process(bl, bl, ol, or); for (const [, T] of p.us) { if (T.pA === undefined) continue; const lagA = p.wpos - T.pA, lagB = T.x < 1 ? p.wpos - T.pB : 0; worst = Math.max(worst, lagA / size, lagB / size); } } }
  return worst; };

{ const w = lagCheck(D); report('Speed grains never lag past the buffer (4×/1 s and 2×/500 ms, 2 and 8 lanes)', 'worst lag ' + (w * 100).toFixed(2) + '% of buffer (pre-fix engine: 127%)', w < 0.9999); }
// Q6 a hard-left source stays left at every frequency (no flip at crossovers) with widths above 1 and diffuse on
{ const x = rngArr(SR * 2, 66), z = silence(x.length), r = render(patch({ procs: [{ id: 's', type: 'space', bypass: false, g: { lowW: 0.75, midW: 0.75, highW: 0.75, midD: 0.3 }, units: [] }] }), x, z);
  const N = 16384, fft = new D.FFT(N), spec = a => { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = a[SR / 2 + 2047 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft.run(re, im, false); return k => re[k] ** 2 + im[k] ** 2; };
  const SL = spec(r.oL), SRr = spec(r.oR); let worst = -99; for (let b = 0; b < 26; b++) { const f0 = 40 * Math.pow(2, b / 3), f1 = f0 * Math.pow(2, 1 / 3); let el = 0, er = 0; for (let k = Math.round(f0 * N / SR); k < Math.round(f1 * N / SR); k++) { el += SL(k); er += SRr(k); } worst = Math.max(worst, 10 * Math.log10(er / el)); }
  report('Space: hard-left source stays left in every 1/3-octave band', 'right channel at most ' + worst.toFixed(1) + ' dB relative to left', worst < -3); }
{ const failed6 = results.filter(r => !r.pass); console.log(`\nSTAGE4 ${results.length - failed6.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed6.length ? 1 : 0; }

// ===== Stage 5: loudness match =====
{ const prev = require('/tmp/atelier-dsp.stage4.js'), x = rngArr(SR * 2, 81), y = rngArr(SR * 2, 82);
  const pt = patch({ lanes: 4, out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 's', type: 'space', bypass: false, g: { highD: 0.6, motion: 0.4 }, units: [] }, { id: 't', type: 'time', bypass: false, g: { mix: 0.4, feedback: 0.4 }, units: [{ uid: 1, delay: 0.6, gain: 0.7 }] }] });
  const a = render(pt, x, y), e2 = new prev.Engine(SR); e2.setPatch(JSON.parse(JSON.stringify(pt))); const b = run(e2, x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]), Math.abs(a.oR[i] - b.oR[i]));
  report('Match loudness off: identical to the stage-4 engine', 'max diff ' + d, d === 0); }
const rms = (a, s0, e0) => { let q = 0; for (let i = s0; i < e0; i++) q += a[i] * a[i]; return Math.sqrt(q / (e0 - s0)); }, db = v => 20 * Math.log10(Math.max(v, 1e-12));
{ for (const gdb of [12, -12]) { const x = sine(SR * 12, 330, 0.1), pt = patch({ out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [], match: 1 }, procs: [band([{ pitch: 0, width: 1, gain: n('band', 'gain', Math.min(gdb, 12), 1) }], { slope: n('band', 'slope', 2), gain: n('band', 'gain', 0) })] }); // unit gain alone sets the chain to ±12 dB (the match range is ±12 dB)
    const r = render(pt, x, x), lvl = db(rms(r.oL, SR * 10, SR * 12)) - db(rms(x, SR * 10, SR * 12)); report(`Match loudness pulls a ${gdb > 0 ? '+' : ''}${gdb} dB chain back to input level`, `output − input ${lvl.toFixed(2)} dB after 10 s`, Math.abs(lvl) < 1 && r.oL.every(isFinite)); } }
{ const failed7 = results.filter(r => !r.pass); console.log(`\nSTAGE5 ${results.length - failed7.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed7.length ? 1 : 0; }

// ===== Stage 6: Evolve (Ornstein–Uhlenbeck drift) =====
{ globalThis.S = { nid: 1, uid: 1 }; const P = require('./atelier-patches.js');
  // E1 statistics: stationary spread = sigma, autocorrelation at lag tau = 1/e, mean = home, rate-independent
  for (const dt of [0.1, 0.5]) { const rng = D.mulberry(99), tau = 20, sigma = 0.08, home = 0.5, N = Math.round(40000 / dt); let x = home, s1 = 0, s2 = 0; const xs = new Float32Array(N);
    for (let i = 0; i < N; i++) { x = P.evolveStep(x, home, dt, tau, sigma, P.gaussPair(rng)); xs[i] = x; s1 += x; s2 += x * x; }
    const mean = s1 / N, sd = Math.sqrt(s2 / N - mean * mean), lag = Math.round(tau / dt); let c = 0, v = 0; for (let i = 0; i + lag < N; i++) { c += (xs[i] - mean) * (xs[i + lag] - mean); v += (xs[i] - mean) ** 2; } const ac = c / v;
    report(`Evolve statistics at ${dt * 1000} ms steps`, `mean ${mean.toFixed(3)} (home 0.5), spread ${sd.toFixed(4)} (σ 0.08), autocorrelation at τ ${ac.toFixed(3)} (1/e = 0.368)`, Math.abs(mean - 0.5) < 0.01 && Math.abs(sd - 0.08) < 0.006 && Math.abs(ac - 0.368) < 0.05); }
  // E2 targets respect locks, skip booleans/ints/snap/running/trigger and Viz; caps hold
  { const st = P.FACTORY['Granular air on highs (4 lanes)'](); const locked = (o, k, sc) => k === 'window' || (k === 'delay' && sc === 'u'); const T = P.evolveTargets(st, locked);
    const bad = T.filter(t => t.k === 'window' || (t.k === 'delay' && t.unit >= 0) || ['snap', 'running', 'trigger', 'freeze', 'loop', 'all', 'hold', 'infinite', 'repeat'].includes(t.k) || t.o.type === 'viz');
    let capOk = true; const rng = D.mulberry(3); let x = 0.84; for (let i = 0; i < 2000; i++) { x = P.evolveStep(x, 0.84, 0.1, 5, 0.3, P.gaussPair(rng), 0, P.EVOLVE_CAP.feedback); if (x > 0.85) capOk = false; }
    report('Evolve targets: locks, switches, snapshot selector and Viz excluded; feedback cap holds', `${T.length} targets, ${bad.length} wrongly included, cap held ${capOk}`, bad.length === 0 && T.length > 20 && capOk); }
  // E3 deterministic: same seed, same path
  { const run1 = () => { const r = D.mulberry(D.hash(777, 'evolve')); let x = 0.3; const o = []; for (let i = 0; i < 500; i++) { x = P.evolveStep(x, 0.3, 0.1, 30, 0.1, P.gaussPair(r)); o.push(x); } return o; }; const a = run1(), b = run1();
    report('Evolve path is deterministic for a given seed', a.every((v, i) => v === b[i]) ? 'identical' : 'differs', a.every((v, i) => v === b[i])); } }
{ const failed8 = results.filter(r => !r.pass); console.log(`\nSTAGE6 ${results.length - failed8.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed8.length ? 1 : 0; }

// ===== Stage 7: modulator state follows its destination unit =====
{ const mk = (Dx, units, gen) => ({ lanes: 2, seed: 4242, gen, out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'c', type: 'comb', bypass: false, g: {}, units }], mods: [{ id: 'a', type: 'agitation', g: { freq: n('agitation', 'freq', 3) }, polyadic: true }], wires: [{ id: 'w', src: 'a', dst: 'c', key: 'pitch', unit: true, depth: 0.4 }] });
  const U3 = [1, 2, 3].map(u => ({ uid: u, pitch: 0.5 })), U2 = [U3[0], U3[2]], x = rngArr(SR, 71);
  const trial = (Dx) => { const a = new Dx.Engine(SR); a.setPatch(JSON.parse(JSON.stringify(mk(Dx, U3, 'G')))); const b = new Dx.Engine(SR); b.setPatch(JSON.parse(JSON.stringify(mk(Dx, U3, 'G'))));
    run(a, x, x); run(b, x, x); b.setPatch(JSON.parse(JSON.stringify(mk(Dx, U2, 'G')))); run(a, x, x); run(b, x, x);
    return { first: Math.abs(a.wires[0].vals[0] - b.wires[0].vals[0]), last: Math.abs(a.wires[0].vals[2] - b.wires[0].vals[1]) }; };
  const now = trial(D), old = trial(require('/tmp/atelier-dsp.stage6.js'));
  report('Removing a middle unit leaves the other units’ modulation untouched', `unit 1 diff ${now.first}, unit 3 diff ${now.last} (stage-6 engine: unit 3 diff ${old.last.toFixed(3)})`, now.first === 0 && now.last === 0 && old.last > 0.01);
  const pt = mk(D, U3, 'H'), ra = render(pt, x, x), e6 = new (require('/tmp/atelier-dsp.stage6.js').Engine)(SR); e6.setPatch(JSON.parse(JSON.stringify(pt))); const rb = run(e6, x, x); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(ra.oL[i] - rb.oL[i]));
  report('Unedited polyadic patch: identical to the stage-6 engine', 'max diff ' + d, d === 0); }
{ const failed9 = results.filter(r => !r.pass); console.log(`\nSTAGE7 ${results.length - failed9.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = failed9.length ? 1 : 0; }

// ===== Stage 7b: Evolve review fixes =====
{ const P = require('./atelier-patches.js'); const walk = (home, sigma, lo = 0, hi = 1, N = 200000) => { const r = D.mulberry(5); let x = home, s1 = 0, mn = 1, mx = 0; for (let i = 0; i < N; i++) { x = P.evolveStep(x, home, 0.1, 5, sigma, P.gaussPair(r), lo, hi); s1 += x; mn = Math.min(mn, x); mx = Math.max(mx, x); } return { mean: s1 / N, mn, mx }; };
  let worst = 0, txt = []; for (const h of [0, 0.02, 0.1, 0.5, 0.95, 1]) { const w = walk(h, 0.2); worst = Math.max(worst, Math.abs(w.mean - h)); txt.push(`${h}→${w.mean.toFixed(4)}`); }
  report('Evolve stays centred on home near and at the edges (Amount 100%)', txt.join(', ') + ` (worst ${worst.toFixed(4)})`, worst < 0.005);
  const st = P.FACTORY['Resonant halo'](); const T = P.evolveTargets(st, () => false); let badSpecial = 0, checked = 0;
  for (const t of T) { if (!(t.d.inf || t.d.ninf || t.d.map === 'db')) continue; checked++; const h = P.evolveGet(t), [lo, hi] = P.evolveBounds(t, h), w = walk(h, 0.2, lo, hi, 20000);
    if ((t.d.inf && w.mx >= 0.98) || ((t.d.ninf || t.d.map === 'db') && w.mn <= 0 && h > 0)) badSpecial++; }
  report('Evolve never reaches an "infinite" or "off" special value', `${checked} special-value controls walked at Amount 100%, ${badSpecial} reached one`, badSpecial === 0 && checked > 3);
  const fb = { o: { type: 'time' }, k: 'feedback', unit: -1, d: D.DEF.time.glob.feedback }, [lo1, hi1] = P.evolveBounds(fb, 0.95), w1 = walk(0.95, 0.2, lo1, hi1, 1000), [lo2, hi2] = P.evolveBounds(fb, 0.5), w2 = walk(0.5, 0.2, lo2, hi2);
  report('Feedback set above the 85% cap holds still; below it, the cap holds', `home 0.95 stays ${w1.mn}–${w1.mx}; home 0.5 max ${w2.mx.toFixed(3)}`, w1.mn === 0.95 && w1.mx === 0.95 && w2.mx <= 0.85); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE7b ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }

// ===== Stage 8: Height (single-speaker elevation cues on Gain) =====
{ const D7 = require('/tmp/atelier-dsp.stage7.js'), x = rngArr(SR, 91), y = rngArr(SR, 92);
  const gp = (g) => patch({ lanes: 4, out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 'g', type: 'gain', bypass: false, g, units: [] }] });
  const pt = gp({ distance: 0.4, gain: n('gain', 'gain', -6), muffle: 0.3 }), a = render(pt, x, y), e7 = new D7.Engine(SR); e7.setPatch(JSON.parse(JSON.stringify(pt))); const b = run(e7, x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]), Math.abs(a.oR[i] - b.oR[i]));
  report('Height at level: identical to the stage-7 engine', 'max diff ' + d, d === 0);
  const resp = (h, f) => { const s = sine(SR, f, 0.1), r = render(gp({ height: n('gain', 'height', h) }), s, s); return db(rms(r.oL, SR / 2, SR)) - db(rms(s, SR / 2, SR)); };
  const up = [200, 1000, 3000, 8000].map(f => resp(1, f)), dn = [200, 1000, 4595, 8000].map(f => resp(-1, f)), mid = [resp(-0.5, 6063), resp(-0.5, 1000)];
  report('Height up: +10 dB 1/4-octave peak at 8 kHz, lows and mids untouched', `200 Hz ${up[0].toFixed(2)}, 1 kHz ${up[1].toFixed(2)}, 3 kHz ${up[2].toFixed(2)}, 8 kHz ${up[3].toFixed(2)} dB`, Math.abs(up[3] - 10) < 0.3 && Math.abs(up[0]) < 0.1 && Math.abs(up[1]) < 0.1 && Math.abs(up[2]) < 0.6);
  report('Height down: −12 dB octave notch slides to 4.6 kHz; half-way sits at 6.1 kHz', `full: 200 Hz ${dn[0].toFixed(2)}, 1 kHz ${dn[1].toFixed(2)}, 4.6 kHz ${dn[2].toFixed(2)}, 8 kHz ${dn[3].toFixed(2)} dB; half: 6.1 kHz ${mid[0].toFixed(2)}, 1 kHz ${mid[1].toFixed(2)} dB`,
    Math.abs(dn[2] + 12) < 0.3 && Math.abs(dn[0]) < 0.1 && Math.abs(mid[0] + 6) < 0.3 && dn[3] > dn[2] + 3);
  const m = sine(SR, 7000, 0.2), r = render(gp({ height: n('gain', 'height', 0.7) }), m, m); let md = 0; for (let i = 0; i < m.length; i++) md = Math.max(md, Math.abs(r.oL[i] - r.oR[i]));
  report('Height keeps a mono source mono', 'max L−R ' + md, md === 0);
  // bandwidth pinned at every sample rate: the ±1/8-octave points of the up peak sit at half its dB (+5), the ±1/2-octave points of the full-down notch at −6
  const at = (Dx, sr, h, f) => { const e = new Dx.Engine(sr); e.setPatch(JSON.parse(JSON.stringify(gp({ height: n('gain', 'height', h) })))); const N = sr - sr % B, s = new Float32Array(N); for (let i = 0; i < N; i++) s[i] = 0.1 * Math.sin(2 * Math.PI * f * i / sr);
    const oL = new Float32Array(N), oR = new Float32Array(N), bl = new Float32Array(B), br = new Float32Array(B); for (let i = 0; i < N; i += B) { e.process(s.subarray(i, i + B), s.subarray(i, i + B), bl, br); oL.set(bl, i); } return db(rms(oL, N >> 1, N)) - db(rms(s, N >> 1, N)); };
  const bwTxt = [], bwOk = [44100, 48000, 22050].map(sr => { const u = [at(D, sr, 1, 8000 * 2 ** -0.125), at(D, sr, 1, 8000 * 2 ** 0.125)], dd = [at(D, sr, -1, 4595 * 2 ** -0.5), at(D, sr, -1, Math.min(4595 * 2 ** 0.5, sr * 0.45))]; bwTxt.push(`${sr / 1000} kHz: ${u.map(v => v.toFixed(2)).join('/')} · ${dd.map(v => v.toFixed(2)).join('/')}`); const tol = sr >= 44100 ? 0.2 : 0.75; return u.every(v => Math.abs(v - 5) < tol) && Math.abs(dd[0] + 6) < 2 * tol; }); /* near Nyquist (22.05 kHz) the bilinear transform skews the shape; looser there */
  report('Height bandwidth holds at 44.1 and 48 kHz (peak edges +5 ±0.2 dB, notch edge −6 ±0.4) and stays close at 22.05 kHz (±0.75)', bwTxt.join('; '), bwOk.every(Boolean));
  // smoothness: height jumping between +1 and −1 every 0.25 s on an 8 kHz tone matches a filter re-tuned every sample (fails if smoothing is removed)
  const smooth = (Dx) => { const e = new Dx.Engine(SR), pt0 = patch({ procs: [{ id: 'g', type: 'gain', bypass: false, g: {}, units: [] }] }); /* no limiter/guard: no 64-sample lookahead between engine and reference */ e.setPatch(JSON.parse(JSON.stringify(pt0))); const N = SR * 2, t = sine(N, 8000, 0.3), o = new Float32Array(N), bl = new Float32Array(B), br = new Float32Array(B);
      const ref = new D.PeakEQ(); let h = 0, on = false; const k1 = 1 - Math.exp(-1 / (0.03 * SR)), r = new Float32Array(N);
      for (let i = 0; i < N; i += B) { const tgt = Math.floor(i / (SR / 4)) % 2 ? -1 : 1; e.byId.g.spec.g.height = n('gain', 'height', tgt); e.process(t.subarray(i, i + B), t.subarray(i, i + B), bl, br); o.set(bl, i);
        for (let j = i; j < i + B; j++) { h += (tgt - h) * k1; if (!on) { ref.reset(); on = true; } if (h > 0) ref.set(8000, 0.25, 10 * h, SR); else ref.set(8000 * 2 ** (0.8 * h), 1, 12 * h, SR); r[j] = ref.tick(t[j]); } }
      let e2 = 0, r2 = 0; for (let i = 0; i < N; i++) { e2 += (o[i] - r[i]) ** 2; r2 += r[i] ** 2; } return 10 * Math.log10(e2 / r2); };
  const fs = require('fs'), src = fs.readFileSync(__dirname + '/atelier-dsp.js', 'utf8'), mutSrc = src.replace("L.h += (ht - L.h) * (1 - Math.exp(-BLOCK / (0.03 * sr)));", 'L.h = ht;'); fs.writeFileSync('/tmp/atelier-dsp.mut-nosmooth.js', mutSrc);
  const sNow = smooth(D), sMut = mutSrc !== src ? smooth(require('/tmp/atelier-dsp.mut-nosmooth.js')) : 0;
  report('Height jumps stay smooth: matches a per-sample-tuned filter', `error ${sNow.toFixed(1)} dB (engine without smoothing: ${sMut.toFixed(1)} dB)`, sNow < -30 && sMut > sNow + 10); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE8 ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }
{ const P = require('./atelier-patches.js'); const st = P.FACTORY['Height drift (works on one speaker)'](), g = st.patch.procs[0]; const has = () => P.evolveTargets(st, () => false).some(t => t.k === 'height');
  const a = has(); g.g.height = 0.6; const b = has(); report('Evolve leaves Height at level alone; drifts it once moved', `at level: ${a ? 'drifts' : 'held'}, moved: ${b ? 'drifts' : 'held'}`, !a && b); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE8b ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }

// ===== Stage 9: endurance — no subnormal numbers after long silence (they make CPUs many times slower) =====
{ const subn = (Dx) => { const scan = (o, seen, hits) => { if (o === null || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
      if (o instanceof Float64Array || o instanceof Float32Array) { const lim = o instanceof Float64Array ? 2.2250738585072014e-308 : 1.1754943508222875e-38; for (const v of o) if (v !== 0 && Math.abs(v) < lim) { hits.n++; } return; }
      if (ArrayBuffer.isView(o)) return; if (o instanceof Map) { for (const v of o.values()) scan(v, seen, hits); return; }
      for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'number') { if (v !== 0 && Math.abs(v) < 2.2250738585072014e-308) hits.n++; } else if (k !== 'eng' && k !== 'patch' && k !== 'spec') scan(v, seen, hits); } };
    const trap = patch({ out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 't', type: 'time', bypass: false, g: { feedback: 0.5 }, units: [{ uid: 1, delay: 0.3 }] }, { id: 'g', type: 'gain', bypass: false, g: { gain: 0 }, units: [] }, { id: 't2', type: 'time', bypass: false, g: { feedback: 0.6 }, units: [{ uid: 9, delay: 0.2 }] }, { id: 'c', type: 'comb', bypass: false, g: {}, units: [{ uid: 2, decay: 0.7 }] }, { id: 's', type: 'space', bypass: false, g: { highD: 0.5 }, units: [] }] });
    const plain = patch({ out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] }), hits = { n: 0 };
    for (const pt of [plain, trap]) { const e = new Dx.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(pt))); const x = rngArr(SR * 2, 5), z = new Float32Array(SR * 18 - (SR * 18) % B); run(e, x, x); run(e, z, z); scan(e, new Set(), hits); }
    { const mk = g => patch({ gen: 'q', procs: [{ id: 't', type: 'time', bypass: false, g: { gain: g, feedback: 0.4 }, units: [{ uid: 1 }] }] }), e = new Dx.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(mk(5 / 6)))); const x = rngArr(SR * 2, 7); run(e, x, x);
      e.setPatch(JSON.parse(JSON.stringify(mk(0)))); const y = rngArr(SR * 16, 8); run(e, y, y); scan(e, new Set(), hits); } // Time muted while music plays (the blocker needs ~11 s to decay that far)
    { const mk = g => patch({ gen: 'm', procs: [{ id: 'g', type: 'gain', bypass: false, g: { gain: g }, units: [] }, { id: 'c', type: 'comb', bypass: false, g: {}, units: [{ uid: 1, decay: 0.3 }] }] }), e = new Dx.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(mk(1)))); const x = rngArr(SR * 3, 9); run(e, x, x);
      e.setPatch(JSON.parse(JSON.stringify(mk(0)))); for (let k = 0; k < 24; k++) { run(e, rngArr(SR / 2, 10 + k), rngArr(SR / 2, 40 + k)); scan(e, new Set(), hits); } } // 1.6 s after muting a Gain mid-chain, music still playing
    return hits.n; };
  const src9 = require('fs').readFileSync(__dirname + '/atelier-dsp.js', 'utf8'), mz = src9.replace("if (zc[c] < 0 || zc[c] > 0.25 * this.sr / BLOCK) for", 'if (false) for'), md = src9.split('hp = Math.abs(hp0) < 1e-30 ? 0 : hp0').join('hp = hp0');
  require('fs').writeFileSync('/tmp/atelier-dsp.mut-nozc.js', mz); require('fs').writeFileSync('/tmp/atelier-dsp.mut-nodc.js', md);
  const now = subn(D), old = subn(require('/tmp/atelier-dsp.stage8.js')), nz = mz !== src9 ? subn(require('/tmp/atelier-dsp.mut-nozc.js')) : 0, nd = md !== src9 ? subn(require('/tmp/atelier-dsp.mut-nodc.js')) : 0;
  report('No filter memory goes subnormal: 18 s silence, behind a Gain at −∞, and a muted delay during music', `${now} subnormal values (stage-8 engine ${old}; without the mid-chain floor ${nz}; without the delay flush ${nd})`, now === 0 && old > 0 && nz > 0 && nd > 0);
  const x = rngArr(SR * 3, 61), y = rngArr(SR * 3, 62), pt = patch({ lanes: 4, out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 'gg', type: 'gain', bypass: false, g: { gain: n('gain', 'gain', -6) }, units: [] }, { id: 'c', type: 'comb', bypass: false, g: {}, units: [{ uid: 1 }] }, { id: 's', type: 'space', bypass: false, g: { highD: 0.4 }, units: [] }, { id: 't', type: 'time', bypass: false, g: { feedback: 0.3 }, units: [{ uid: 2 }] }] });
  const a = render(pt, x, y), e8 = new (require('/tmp/atelier-dsp.stage8.js').Engine)(SR); e8.setPatch(JSON.parse(JSON.stringify(pt))); const b = run(e8, x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]), Math.abs(a.oR[i] - b.oR[i]));
  report('With music playing, output is identical to the stage-8 engine', 'max diff ' + d, d === 0); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE9 ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }

// ===== Stage 10: split-band level (lanes sum) and the flagship patch =====
{ const P = require('./atelier-patches.js'), bw = (lo, hi) => ({ uid: lo, pitch: n('band', 'pitch', Math.sqrt(lo * hi), 1), width: n('band', 'width', 12 * Math.log2(hi / lo), 1) });
  const split = sum => patch({ lanes: 8, out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [], sum }, procs: [band([bw(20, 300), bw(300, 2000), bw(2000, 7000), bw(7000, 20000)], { slope: n('band', 'slope', 4) })] });
  const lvl = (pt, f) => { const s = sine(SR, f, 0.1), r = render(pt, s, s); return db(rms(r.oL, SR / 2, SR)) - db(rms(s, SR / 2, SR)); };
  const fr = [60, 200, 1000, 4000, 12000], on = fr.map(f => lvl(split(1), f)), off = fr.map(f => lvl(split(0), f));
  report('Lanes carrying split bands add back to flat', `sum on: ${on.map(v => v.toFixed(2)).join(', ')} dB at ${fr.join('/')} Hz (averaging: ${off.map(v => v.toFixed(1)).join(', ')})`, on.every(v => Math.abs(v) < 0.1) && off[3] < -10);
  const x = rngArr(SR * 2, 66), y = rngArr(SR * 2, 67), pt = split(undefined), a = render(pt, x, y), e9 = new (require('/tmp/atelier-dsp.stage9.js').Engine)(SR); e9.setPatch(JSON.parse(JSON.stringify(pt))); const b = run(e9, x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]), Math.abs(a.oR[i] - b.oR[i]));
  report('Sum setting off: identical to the stage-9 engine', 'max diff ' + d, d === 0);
  // lane sum follows the splitting Band's live mix and spread (and bands repeated on several pairs): unity in every case
  { let worst = 0, cases = 0; for (const [C, Us] of [[4, 2], [8, 4], [8, 2]]) { const E = Us === 2 ? [20, 1500, 20000] : [20, 300, 2000, 7000, 20000];
      for (const mix of [0, 0.5, 1]) for (const spread of [0, 0.3, 1]) { const pt = patch({ lanes: C, out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [], sum: 1 }, procs: [band(E.slice(0, -1).map((lo, i) => bw(lo, E[i + 1])), { mix, spread, slope: n('band', 'slope', 4) })] });
        for (const f of [200, 4000]) { worst = Math.max(worst, Math.abs(lvl(pt, f))); cases++; } } }
    report('Split-band sum stays at unity for any Band mix and spread, 4 or 8 lanes, bands repeated on pairs', `worst ${worst.toFixed(3)} dB over ${cases} cases`, worst < 0.05); }
  // flagship on a mono pink source, per third octave: bass exact and mono; left and right balanced; mono fold-down safe; highs lifted, not lost
  globalThis.S = { nid: 1, uid: 1 }; const wp = P.FACTORY['Whole picture: bass kept, wide mids, air overhead (8 lanes)']().patch, NN = SR * 8 - (SR * 8) % B, r0 = D.mulberry(1), m = new Float32Array(NN); let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < NN; i++) { const w = r0() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; m[i] = (b0 + b1 + b2 + w * 0.1848) * 0.05; }
  const r = render(wp, m, m), F = new D.FFT(4096), acc = { L: new Float64Array(2048), R: new Float64Array(2048), M: new Float64Array(2048), S: new Float64Array(2048), I: new Float64Array(2048) };
  for (let s0 = SR * 3; s0 + 4096 <= NN; s0 += 2048) for (const [k, sig] of [['L', i => r.oL[i]], ['R', i => r.oR[i]], ['M', i => (r.oL[i] + r.oR[i]) / 2], ['S', i => (r.oL[i] - r.oR[i]) / 2], ['I', i => m[i]]]) { const re = new Float64Array(4096), im = new Float64Array(4096); for (let i = 0; i < 4096; i++) re[i] = sig(s0 + i) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096)); F.run(re, im, false); for (let q = 0; q < 2048; q++) acc[k][q] += re[q] ** 2 + im[q] ** 2; }
  const bd = (A, lo, hi) => { let s = 0; for (let q = Math.ceil(lo * 4096 / SR); q < Math.floor(hi * 4096 / SR); q++) s += A[q]; return 10 * Math.log10(s + 1e-30); };
  const bass = bd(acc.M, 20, 120) - bd(acc.I, 20, 120), bassSide = bd(acc.S, 20, 120) - bd(acc.M, 20, 120), midW = bd(acc.S, 300, 2000) - bd(acc.M, 300, 2000);
  let lr = 0, monoLow = 0, flat = 0, lift = 0; for (let f = 315; f <= 13000; f *= 2 ** (1 / 3)) { const lo = f / 2 ** (1 / 6), hi = f * 2 ** (1 / 6), i0 = bd(acc.I, lo, hi), l = bd(acc.L, lo, hi) - i0, rr = bd(acc.R, lo, hi) - i0, mo = bd(acc.M, lo, hi) - i0;
    lr = Math.max(lr, Math.abs(l - rr)); monoLow = Math.min(monoLow, mo); if (f > 7000 && f < 9000) lift = (l + rr) / 2; else flat = Math.max(flat, Math.abs((l + rr) / 2)); }
  report('Whole picture per third octave: bass exact and mono, sides balanced, mono-safe, mids widened, flat but for the 8 kHz height lift', `bass ${bass.toFixed(2)} dB (side ${bassSide.toFixed(0)} dB); worst |L−R| ${lr.toFixed(1)} dB; lowest mono ${monoLow.toFixed(1)} dB; mid width side/mid ${midW.toFixed(1)} dB; worst level off 8 kHz ${flat.toFixed(1)} dB; 8 kHz ${lift.toFixed(1)} dB`,
    Math.abs(bass) < 0.1 && bassSide < -40 && lr < 1.5 && monoLow > -3 && midW > -15 && flat < 1.5 && lift > 2.5); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE10 ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }

// ===== Stage 11: Room — headphone externalization (image sources + head shadow + decorrelated tail) =====
{ const nr = (k, v) => D.unmapV(D.DEF.room.glob[k], v), rp = (g, guard = 0) => patch({ out: { guard, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'r', type: 'room', bypass: false, g, units: [] }] });
  const ir = (g, secs) => { const N = Math.floor(SR * secs / B) * B, x = new Float32Array(N), z = new Float32Array(N); x[0] = 1; return render(rp(g), x, z); };
  const pk = (a, s0, e0) => { let m = 0, k = s0; for (let i = s0; i < e0; i++) if (Math.abs(a[i]) > m) { m = Math.abs(a[i]); k = i; } return k; };
  // 1 geometry: direct arrival at each ear = path length / c (speaker 1.5 m away at 30°, ears 17.5 cm apart). The bass split's phase shifts the peak a little, so take it on a wideband impulse with the split far below
  { const r = ir({}, 0.5), a = Math.sin(Math.PI / 6) * 1.5, b = Math.cos(Math.PI / 6) * 1.5, eL = Math.hypot(a - 0.0875, b) / 343 * SR, eR = (Math.hypot(a + 0.0875, b) + 0.0875 * (Math.asin(0.5) - 0.5)) / 343 * SR, /* far ear: + Woodworth path round the head */ gL = pk(r.oL, 0, 600), gR = pk(r.oR, 0, 600);
    report('Room: direct sound reaches each ear at the geometric time (natural interaural delay)', `left ${gL} (geometry ${eL.toFixed(1)}), right ${gR} (geometry ${eR.toFixed(1)}), ITD ${((gR - gL) / SR * 1e6).toFixed(0)} µs`, Math.abs(gL - eL) <= 1.5 && Math.abs(gR - eR) <= 1.5); }
  // 2 head shadow: far ear duller than near ear above 5 kHz (Brown & Duda spherical head), lows nearly equal
  { const r = ir({}, 0.5), F = new D.FFT(256), band = (a, c) => { const re = new Float64Array(256), im = new Float64Array(256); for (let i = 0; i < 256; i++) re[i] = a[c - 40 + i] || 0; F.run(re, im, false); let lo = 0, hi = 0; for (let k = 1; k < 128; k++) { const f = k * SR / 256, p2 = re[k] ** 2 + im[k] ** 2; if (f > 200 && f < 800) lo += p2; else if (f > 5000) hi += p2; } return { lo, hi }; };
    const nL = band(r.oL, pk(r.oL, 0, 600)), fR = band(r.oR, pk(r.oR, 0, 600)), hiD = 10 * Math.log10(fR.hi / nL.hi), loD = 10 * Math.log10(fR.lo / nL.lo);
    report('Room: head shadow — far ear loses highs, keeps lows', `far vs near ear above 5 kHz ${hiD.toFixed(1)} dB, 200–800 Hz ${loD.toFixed(1)} dB`, hiD < -8 && Math.abs(loD) < 3); }
  // 3 distance: direct-to-reverberant ratio falls as the speakers move away
  { const drr = d => { const r = ir({ distance: nr('distance', d) }, 1), a = pk(r.oL, 0, 2000); let dir = 0, rest = 0; for (let i = a - 8; i < a + 8; i++) dir += r.oL[i] ** 2; for (let i = a + 40; i < r.oL.length; i++) rest += r.oL[i] ** 2; return 10 * Math.log10(dir / rest); };
    const near = drr(0.75), far = drr(3); report('Room: farther speakers, less direct sound (direct-to-reverberant ratio)', `0.75 m ${near.toFixed(1)} dB, 3 m ${far.toFixed(1)} dB`, near - far > 6); }
  // 4 tail decay matches T60 (Schroeder backward integration from 100 ms)
  { const res = [0.4, 1.2].map(T => { const r = ir({ decay: nr('decay', T), early: 0 }, T * 3 + 0.5), st = Math.round(0.1 * SR), N = r.oL.length, sc = new Float64Array(N); let acc = 0; for (let i = N - 1; i >= st; i--) { acc += r.oL[i] ** 2 + r.oR[i] ** 2; sc[i] = acc; }
      let i5 = -1, i25 = -1; for (let i = st; i < N; i++) { const v = 10 * Math.log10(sc[i] / sc[st]); if (i5 < 0 && v < -5) i5 = i; if (v < -25) { i25 = i; break; } } return (i25 - i5) / SR * 3; });
    report('Room: tail decay time matches the T60 setting', `set 0.4 s → ${res[0].toFixed(3)} s, set 1.2 s → ${res[1].toFixed(3)} s`, Math.abs(res[0] - 0.4) < 0.06 && Math.abs(res[1] - 1.2) < 0.15); }
  // 5 interaural coherence: tail decorrelated between the ears
  { const r = ir({ decay: nr('decay', 1) }, 1), coh = (s0, e0) => { let best = 0; for (let lag = -48; lag <= 48; lag++) { let ab = 0, aa = 0, bb = 0; for (let i = s0; i < e0; i++) { const x = r.oL[i], y = r.oR[i + lag] || 0; ab += x * y; aa += x * x; bb += y * y; } best = Math.max(best, Math.abs(ab) / Math.sqrt(aa * bb + 1e-30)); } return best; };
    const tl = coh(Math.round(0.15 * SR), Math.round(0.6 * SR)); report('Room: tail is decorrelated between the ears', `interaural coherence 150–600 ms ${tl.toFixed(2)}`, tl < 0.4); }
  // 6 level: within 1.5 dB of the same chain without Room, across settings, bass guard on or off
  { const N = SR * 4 - (SR * 4) % B, mk = (s) => { const r = D.mulberry(s), x = new Float32Array(N); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < N; i++) { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.05; } return x; }, L = mk(1), R = mk(2);
    let worst = 0; const txt = []; for (const guard of [1, 0]) for (const g of [{}, { distance: nr('distance', 4), size: nr('size', 2.5), decay: nr('decay', 1.5) }, { distance: nr('distance', 0.5) }, { size: nr('size', 0.5), damp: 0.9 }, { tail: nr('tail', 0), decay: nr('decay', 2.5) }]) {
      const a = render(rp(g, guard), L, R), b = render(patch({ out: { guard, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] }), L, R); let ea = 0, eb = 0; for (let i = SR; i < N; i++) { ea += a.oL[i] ** 2 + a.oR[i] ** 2; eb += b.oL[i] ** 2 + b.oR[i] ** 2; }
      const d = 10 * Math.log10(ea / eb); worst = Math.max(worst, Math.abs(d)); txt.push(d.toFixed(1)); }
    report('Room: level stays within 1.5 dB of the dry chain (10 settings, bass guard on and off)', txt.join(', ') + ` dB (worst ${worst.toFixed(2)})`, worst < 1.5); }
  // 7 bass untouched: below the crossover the output equals the input's low band (Room's own split), guard off
  { const s = sine(SR * 2, 50, 0.3), r = render(rp({ decay: nr('decay', 2), tail: nr('tail', 0) }), s, s), lv = db(rms(r.oL, SR, SR * 2)) - db(rms(s, SR, SR * 2));
    report('Room: bass passes untouched (no room build-up below the crossover)', `50 Hz level change ${lv.toFixed(2)} dB`, Math.abs(lv) < 0.5); }
  // 8 mix 0 = identical to the input; a different Room setting moving every block produces no clicks
  { const x = rngArr(SR, 3), y = rngArr(SR, 4), a = render(rp({ mix: 0 }), x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - x[i]), Math.abs(a.oR[i] - y[i]));
    const sw = patch({ out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'r', type: 'room', bypass: false, g: {}, units: [] }], mods: [{ id: 'a', type: 'agitation', g: { freq: n('agitation', 'freq', 3), cyclic: 1 }, polyadic: false }], wires: [{ id: 'w', src: 'a', dst: 'r', key: 'distance', unit: false, depth: 1 }, { id: 'w2', src: 'a', dst: 'r', key: 'size', unit: false, depth: 1 }] });
    // a click is broadband: on a 1 kHz tone, energy above 6 kHz relative to the total (a moving room bends pitch slightly, so sample steps are no measure)
    const t = sine(SR * 2, 1000, 0.3), rs = render(sw, t, t), F2 = new D.FFT(8192); let hfE = 0, tot = 0; for (let s0 = SR / 2; s0 + 8192 <= t.length; s0 += 4096) { const re = new Float64Array(8192), im = new Float64Array(8192); for (let i = 0; i < 8192; i++) re[i] = rs.oL[s0 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 8192)); F2.run(re, im, false); for (let k = 0; k < 4096; k++) { const p2 = re[k] ** 2 + im[k] ** 2; tot += p2; if (k * SR / 8192 > 6000) hfE += p2; } }
    const hfDb = 10 * Math.log10(hfE / tot); report('Room: mix 0 passes the input exactly; distance and size swept every block without clicks', `mix 0 max diff ${d}; broadband residue above 6 kHz ${hfDb.toFixed(1)} dB`, d === 0 && hfDb < -50 && rs.oL.every(isFinite)); }
  // 9 additive: a patch without Room is identical to the stage-10 engine
  { const x = rngArr(SR * 2, 71), y = rngArr(SR * 2, 72), pt = patch({ lanes: 4, out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [{ id: 's', type: 'space', bypass: false, g: { highD: 0.4 }, units: [] }, { id: 't', type: 'time', bypass: false, g: { feedback: 0.3 }, units: [{ uid: 1 }] }] }), a = render(pt, x, y), e10 = new (require('/tmp/atelier-dsp.stage10.js').Engine)(SR); e10.setPatch(JSON.parse(JSON.stringify(pt))); const b = run(e10, x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]), Math.abs(a.oR[i] - b.oR[i]));
    report('Patches without Room: identical to the stage-10 engine', 'max diff ' + d, d === 0); } }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE11 ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }
// ===== Stage 11b: Room review checks =====
{ const nr = (k, v) => D.unmapV(D.DEF.room.glob[k], v), rp = (g, guard = 1, mods = [], wires = []) => patch({ out: { guard, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'r', type: 'room', bypass: false, g, units: [] }], mods, wires });
  // dry leakage: before the direct sound arrives, the output is only the dry low part — it must be tiny above twice the split (otherwise the first arrival is the in-head copy)
  { const N = SR / 2 - (SR / 2) % B, x = new Float32Array(N), z = new Float32Array(N); x[0] = 1; const r = render(rp({}, 0), x, z), F = new D.FFT(4096), re = new Float64Array(4096), im = new Float64Array(4096); for (let i = 0; i < 180; i++) re[i] = r.oL[i]; F.run(re, im, false);
    const re2 = new Float64Array(4096), im2 = new Float64Array(4096); for (let i = 180; i < 260; i++) re2[i - 180] = r.oL[i]; F.run(re2, im2, false); // the room's direct sound at the near ear
    let worst = -200; for (let k = Math.ceil(400 * 4096 / SR); k < Math.floor(8000 * 4096 / SR); k++) worst = Math.max(worst, 10 * Math.log10((re[k] ** 2 + im[k] ** 2 + 1e-30) / (re2[k] ** 2 + im2[k] ** 2 + 1e-30)));
    report('Room: the dry low part arriving first stays well under the room\u2019s direct sound above 400 Hz (precedence keeps the image outside)', `dry lead at most ${worst.toFixed(1)} dB relative to the direct sound`, worst < -10); }
  // tonal balance per third octave, stereo pink, guard on: default and a heavy-tail room
  { const N = SR * 10 - (SR * 10) % B, mk = (s) => { const r = D.mulberry(s), x = new Float32Array(N); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < N; i++) { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.05; } return x; }, L = mk(1), R = mk(2);
    const dry = render(patch({ out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] }), L, R), F = new D.FFT(4096);
    const spec = (a, b) => { const P = new Float64Array(2048); for (let s0 = SR * 4; s0 + 4096 <= N; s0 += 2048) for (const x of [a, b]) { const re = new Float64Array(4096), im = new Float64Array(4096); for (let i = 0; i < 4096; i++) re[i] = x[s0 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096)); F.run(re, im, false); for (let k = 0; k < 2048; k++) P[k] += re[k] ** 2 + im[k] ** 2; } return P; }, Pd = spec(dry.oL, dry.oR);
    const txt = []; let worst = 0; for (const [nm, g] of [['default', {}], ['heavy tail', { tail: nr('tail', 0), decay: nr('decay', 2.5) }], ['far, big', { distance: nr('distance', 4), size: nr('size', 2.5) }]]) { const w = render(rp(g), L, R), Pw = spec(w.oL, w.oR); let lo = 99, hi = -99;
      for (let f = 250; f <= 12500; f *= 2 ** (1 / 3)) { let a = 0, b = 0; for (let k = Math.round(f / 2 ** (1 / 6) * 4096 / SR); k < Math.round(f * 2 ** (1 / 6) * 4096 / SR); k++) { a += Pw[k]; b += Pd[k]; } const v = 10 * Math.log10(a / b); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      if (nm === 'default') worst = Math.max(worst, Math.abs(lo) / 2, Math.abs(hi) / 2); else worst = Math.max(worst, Math.abs(lo) / 4.5, Math.abs(hi) / 4.5); txt.push(`${nm} ${lo.toFixed(1)}…${hi.toFixed(1)}`); }
    report('Room: tonally even — every third octave 250 Hz–12.5 kHz within ±2 dB at default, ±4.5 dB in extreme rooms', txt.join('; ') + ' dB', worst < 1); }
  // one tap on each control (+5 % step, as the buttons do) on a 1 kHz tone: no broadband click in the window around the step
  { const t = sine(SR * 2, 1000, 0.3), F2 = new D.FFT(4096), worstC = []; let worst = -200;
    for (const k of ['size', 'distance', 'angle', 'early', 'tail', 'decay', 'damp']) { const pt = rp({}), e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(pt))); const o = new Float32Array(t.length), bl = new Float32Array(B), br = new Float32Array(B);
      for (let i = 0; i < t.length; i += B) { if (i === SR) { const q = e.byId.r.spec.g, d = D.DEF.room.glob[k]; q[k] = Math.min(1, (q[k] ?? d.def) + 0.05); } e.process(t.subarray(i, i + B), t.subarray(i, i + B), bl, br); o.set(bl, i); }
      const re = new Float64Array(4096), im = new Float64Array(4096); for (let i = 0; i < 4096; i++) re[i] = o[SR - 2048 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096)); F2.run(re, im, false); let hf = 0, tot = 0; for (let q = 0; q < 2048; q++) { const p2 = re[q] ** 2 + im[q] ** 2; tot += p2; if (q * SR / 4096 > 5000) hf += p2; }
      const v = 10 * Math.log10(hf / tot); worst = Math.max(worst, v); worstC.push(`${k} ${v.toFixed(0)}`); }
    report('Room: one tap on any control makes no click (broadband residue around the step)', worstC.join(', ') + ' dB', worst < -50); }
  // mono and stereo programme carry the same tail
  { const N = SR * 6 - (SR * 6) % B, L = rngArr(N, 5), R = rngArr(N, 6), g = { tail: nr('tail', 0), decay: nr('decay', 2) }, m = render(rp(g), L, L), s2 = render(rp(g), L, R), dm = render(patch({ out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] }), L, L), ds = render(patch({ out: { guard: 1, xover: 120, limit: 0, gain: 0, pan: [], lev: [] }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] }), L, R);
    const lv = (a, b) => db(rms(a.oL, SR * 2, N)) - db(rms(b.oL, SR * 2, N)), dmn = lv(m, dm), dst = lv(s2, ds); report('Room: mono and stereo programme come out at the same level (heavy tail)', `mono ${dmn.toFixed(2)} dB, stereo ${dst.toFixed(2)} dB`, Math.abs(dmn - dst) < 1.5 && Math.abs(dmn) < 2); } }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE11b ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }

// ===== Stage 12: lossless sources — header parsing and the Audius lossless rule =====
{ const H = require('./atelier-hires.js'), mk = (fn) => { const b = Buffer.alloc(64); fn(b); return new Uint8Array(b); };
  const wav = (sr, bits, ch, code, ext) => mk(b => { b.write('RIFF', 0); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(ext ? 40 : 16, 16); b.writeUInt16LE(ext ? 0xfffe : code, 20); b.writeUInt16LE(ch, 22); b.writeUInt32LE(sr, 24); b.writeUInt16LE(bits, 34); if (ext) b.writeUInt16LE(code, 44); });
  const flac = (sr, bits, ch) => mk(b => { b.write('fLaC', 0); const o = 8; b[o + 10] = (sr >> 12) & 255; b[o + 11] = (sr >> 4) & 255; b[o + 12] = ((sr & 15) << 4) | (((ch - 1) & 7) << 1) | (((bits - 1) >> 4) & 1); b[o + 13] = ((bits - 1) & 15) << 4; });
  const aiff = (sr, bits, ch) => mk(b => { b.write('FORM', 0); b.write('AIFF', 8); b.write('COMM', 12); b.writeUInt32BE(18, 16); b.writeUInt16BE(ch, 20); b.writeUInt16BE(bits, 26); let e = 16383 + 63, m = BigInt(sr); while (m < (1n << 63n)) { m <<= 1n; e--; } b.writeUInt16BE(e, 28); b.writeBigUInt64BE(m, 30); });
  const cases = [[wav(44100, 16, 2, 1), 'Lossless WAV · 16-bit · 44.1 kHz'], [wav(96000, 24, 2, 1, true), 'Lossless WAV · 24-bit · 96 kHz'], [wav(192000, 32, 1, 3, true), 'Lossless WAV · 32-bit float · 192 kHz · 1 ch'],
    [flac(96000, 24, 2), 'Lossless FLAC · 24-bit · 96 kHz'], [flac(44100, 16, 2), 'Lossless FLAC · 16-bit · 44.1 kHz'], [aiff(48000, 24, 2), 'Lossless AIFF · 24-bit · 48 kHz'], [new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0, 0]), 'MP3 (lossy)']];
  const bad = cases.filter(([b, want]) => H.describeSource(H.parseAudioHeader(b)) !== want);
  report('Source quality: WAV (incl. extensible/float), FLAC, AIFF and MP3 headers read correctly', `${cases.length - bad.length}/${cases.length} formats`, bad.length === 0);
  const T = [[{ is_original_available: true, is_downloadable: true, download_conditions: null, access: { download: true }, orig_filename: 'a.wav' }, true], [{ is_original_available: true, is_downloadable: true, download_conditions: { follow_user_id: 1 }, orig_filename: 'a.wav' }, false],
    [{ is_original_available: true, is_downloadable: true, orig_filename: 'a.mp3' }, false], [{ is_original_available: false, is_downloadable: false, orig_filename: 'a.flac' }, false], [{ is_original_available: true, is_downloadable: true, orig_filename: 'b.FLAC' }, true], [{ is_original_available: true, is_downloadable: true, orig_filename: 'c.aiff', access: { download: false } }, false]];
  const wrong = T.filter(([t, w]) => H.isLosslessTrack(t) !== w).length; report('Lossless rule: only free WAV/FLAC/AIFF originals (no follow gate, download allowed)', `${T.length - wrong}/${T.length} cases`, wrong === 0); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE12 ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }

// ===== Stage 13: Speaker tune — measurement pipeline on a simulated speaker in a room, and the engine's correction stage =====
{ const Tn = require('./atelier-tune.js'), filt = (x, list) => { const y = Float64Array.from(x); for (const c of list) { let z1 = 0, z2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i], o = c.b0 * v + z1; z1 = c.b1 * v - c.a1 * o + z2; z2 = c.b2 * v - c.a2 * o; y[i] = o; } } return y; };
  const hp2 = f => { const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * 0.707), a0 = 1 + al; return { b0: (1 + c) / 2 / a0, b1: -(1 + c) / a0, b2: (1 + c) / 2 / a0, a1: -2 * c / a0, a2: (1 - al) / a0 }; };
  // a coloured small speaker: bass roll-off below 75 Hz, +7 dB hump at 130 Hz, −6 dB hole at 2 kHz, −7 dB treble shelf; a room with early reflections; an imperfect phone mic; noise; unknown latency
  const speaker = [hp2(75), hp2(75), Tn.biquad('peak', 130, 0.9, 7, SR), Tn.biquad('peak', 2000, 0.8, -6, SR), Tn.biquad('high', 8000, 0.7, -7, SR)], mic = [hp2(35), Tn.biquad('peak', 6000, 2, 1.5, SR)];
  const refl = [[0, 1], [0.0042, 0.55], [0.0067, 0.45], [0.0091, 0.4], [0.0128, 0.3], [0.017, 0.25], [0.023, 0.2], [0.031, 0.15]];
  const sys = (x, pos, withMic) => { const s0 = filt(x, speaker), N = s0.length + Math.round(0.06 * SR) + 3000, y = new Float64Array(N), lat = withMic ? 1234 + pos * 7 : 0; for (const [t, g] of refl) { const d = Math.round(t * (1 + 0.08 * pos) * SR) + lat; for (let i = 0; i + d < N && i < s0.length; i++) y[i + d] += g * s0[i]; }
    if (!withMic) return Float32Array.from(y); const o = filt(y, mic), nz = D.mulberry(77 + pos); for (let i = 0; i < o.length; i++) o[i] = o[i] * 0.3 + (nz() * 2 - 1) * 0.3 * 0.003; return Float32Array.from(o); };
  const sw = Tn.makeSweep(SR, 20, 20000, 3), sig = new Float32Array(SR / 2 + sw.x.length + SR); sig.set(sw.x, SR / 2);
  const res = Tn.analyse([0, 1, 2].map(p => sys(sig, p, true)), sw, D.FFT), G = Tn.GRID, imp = new Float32Array(SR); imp[0] = 1;
  const truth = Tn.average([0, 1, 2].map(p => Tn.response(sys(imp, p, false).subarray(0, SR), SR, D.FFT)));
  const mid = G.map((f, i) => (f >= 400 && f <= 2500 ? i : -1)).filter(i => i >= 0), dev = (arr) => { const off = mid.reduce((s, i) => s + arr[i] - Tn.target(G[i]), 0) / mid.length, lo = Math.max(100, 1.5 * res.fLow); let w = 0, s2 = 0, n2 = 0; G.forEach((f, i) => { if (f < lo || f > 10000) return; const d = arr[i] - off - Tn.target(f); w = Math.max(w, Math.abs(d)); s2 += d * d; n2++; }); return { w, rms: Math.sqrt(s2 / n2) }; };
  const before = dev(truth), after = dev(G.map((f, i) => truth[i] + Tn.eqDb(res.filters, f, SR)));
  report('Speaker tune: a coloured speaker in a room is brought close to the target (true response, 3 positions)', `RMS ${before.rms.toFixed(2)} → ${after.rms.toFixed(2)} dB, worst ${before.w.toFixed(1)} → ${after.w.toFixed(1)} dB over the speaker's range; ${res.filters.length} filters`, after.rms < 0.4 * before.rms && after.w < 3.5 && res.filters.length <= 10);
  const eq = f => Tn.eqDb(res.filters, f, SR), boostMax = Math.max(...G.map(eq)), belowRoll = Math.max(...G.filter(f => f < 0.8 * res.fLow).map(eq)), treble = Math.max(...G.filter(f => f > 10500 && f < 20000).map(eq));
  report('Speaker tune: safety — at most +6 dB, no boost below the speaker’s bass roll-off, no treble boost above 10 kHz', `largest boost ${boostMax.toFixed(1)} dB; below roll-off (${res.fLow.toFixed(0)} Hz) ${belowRoll.toFixed(2)} dB; above 10.5 kHz ${treble.toFixed(2)} dB`, boostMax <= 6.05 && belowRoll <= 0.6 && treble <= 0.6);
  // engine: the applied correction matches the prediction (sines at 8 frequencies), and no correction = identical to stage 12
  const op = (peq) => patch({ out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [], peq, peqPre: peq ? res.preGain : 0 }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] });
  let worst = 0; for (const f of [60, 130, 300, 800, 2000, 4000, 8000, 12000]) { const s0 = sine(SR, f, 0.1), r = render(op(res.filters), s0, s0), got = db(rms(r.oL, SR / 2, SR)) - db(rms(s0, SR / 2, SR)), want = Tn.eqDb(res.filters, f, SR) + res.preGain; worst = Math.max(worst, Math.abs(got - want)); }
  report('Speaker tune: the engine applies exactly the predicted correction (with its headroom)', `worst ${worst.toFixed(3)} dB over 8 frequencies`, worst < 0.05);
  const x = rngArr(SR, 31), y = rngArr(SR, 32), pt = op(undefined), a = render(pt, x, y), e12 = new (require('/tmp/atelier-dsp.stage12.js').Engine)(SR); e12.setPatch(JSON.parse(JSON.stringify(pt))); const b = run(e12, x, y); let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(a.oL[i] - b.oL[i]), Math.abs(a.oR[i] - b.oR[i]));
  report('Speaker tune off: identical to the stage-12 engine', 'max diff ' + d, d === 0);
  // switching the correction on mid-tone: a 50 ms crossfade, no click
  { const e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(op(undefined)))); const t = sine(SR, 1000, 0.3), o = new Float32Array(t.length), bl = new Float32Array(B), br = new Float32Array(B);
    for (let i = 0; i < t.length; i += B) { if (i === SR / 2 - (SR / 2) % B) { e.out.peq = res.filters; e.out.peqPre = res.preGain; } e.process(t.subarray(i, i + B), t.subarray(i, i + B), bl, br); o.set(bl, i); }
    const F2 = new D.FFT(4096), re = new Float64Array(4096), im = new Float64Array(4096); for (let i = 0; i < 4096; i++) re[i] = o[SR / 2 - 2048 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096)); F2.run(re, im, false); let hf = 0, tot = 0; for (let q = 0; q < 2048; q++) { const p2 = re[q] ** 2 + im[q] ** 2; tot += p2; if (q * SR / 4096 > 5000) hf += p2; }
    report('Speaker tune: switching the correction on is click-free', `broadband residue ${(10 * Math.log10(hf / tot)).toFixed(1)} dB`, 10 * Math.log10(hf / tot) < -60); } }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE13 ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }
// ===== Stage 13b: Speaker tune review checks =====
{ const Tn = require('./atelier-tune.js'), G = Tn.GRID;
  // a perfect system (the recording is the sweep itself) measures flat — the sweep's own band edges are divided out
  { const sw = Tn.makeSweep(SR, 20, 20000, 3), rec = new Float32Array(SR / 2 + sw.x.length + SR); rec.set(sw.x, SR / 2); const w = Tn.windowIR(Tn.deconvolve(rec, sw, D.FFT), SR), r = Tn.response(w.ir, SR, D.FFT), ref = r[G.findIndex(f => f >= 1000)];
    let worst = 0; G.forEach((f, i) => { if (f >= 25 && f <= 18000) worst = Math.max(worst, Math.abs(r[i] - ref)); }); report('Speaker tune: a perfect system measures flat (25 Hz – 18 kHz)', `worst ${worst.toFixed(2)} dB`, worst < 0.5); }
  // a narrow seat null at 150 Hz is not mistaken for the speaker's bass roll-off (roll-off at ~60 Hz)
  { const meas = G.map(f => (f < 60 ? -24 * Math.log2(60 / f) : 0) - 12 * Math.exp(-((Math.log2(f / 150)) ** 2) / (2 * 0.05 ** 2)) + Tn.target(f)), c = Tn.correction(meas);
    report('Speaker tune: a seat null at 150 Hz is not taken for bass roll-off', `roll-off found at ${c.fLow.toFixed(0)} Hz`, c.fLow < 80); }
  // measured only to 3.8 kHz (a call-quality Bluetooth link): nothing above it is boosted, nothing spreads down from the missing band
  { const meas = G.map(f => (f > 3800 ? -40 : 0) + Tn.target(f)), c = Tn.correction(meas, { fMax: 0.5 * 5600 }), fl = Tn.fitPEQ(c.curve, SR, 10, c.boostLim), top = Math.max(...G.filter(f => f > 2800).map(f => Tn.eqDb(fl, f, SR)));
    report('Speaker tune: a narrowband measurement boosts nothing it did not measure', `largest boost above 2.8 kHz ${top.toFixed(2)} dB`, top < 0.3); }
  // 150 random rooms and speakers: the fitted EQ never exceeds its boost limits (≤ +6, ≤ +3 at 100–500 Hz, ≤ +4 above 500 Hz, 0 above 10 kHz and below the roll-off)
  { const r = D.mulberry(13); let worst = -99, wf = 0, t0 = Date.now();
    for (let k = 0; k < 150; k++) { const roll = 40 + 80 * r(), bumps = [0, 1, 2, 3, 4].map(() => [50 * Math.pow(300, r()), (r() * 2 - 1) * 9, 0.05 + 0.4 * r()]);
      const meas = G.map(f => (f < roll ? -24 * Math.log2(roll / f) : 0) + bumps.reduce((s, [fc, g, w]) => s + g * Math.exp(-((Math.log2(f / fc)) ** 2) / (2 * w * w)), 0) + Tn.target(f) + (r() - 0.5));
      const c = Tn.correction(meas), fl = Tn.fitPEQ(c.curve, SR, 10, c.boostLim), e = Tn.eqOn(fl, G, SR); G.forEach((f, i) => { if (f < 25 || f > 18000) return; const v = e[i] - c.boostLim[i]; if (v > worst) { worst = v; wf = f; } }); }
    report('Speaker tune: 150 random rooms — the EQ never exceeds its boost limits', `worst excess ${worst.toFixed(2)} dB (at ${wf.toFixed(0)} Hz); ${((Date.now() - t0) / 150).toFixed(0)} ms per fit`, worst <= 0.15); } }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE13b ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }
// ===== Stage 13c: Speaker tune engine — pass-through with a correction loaded, and a new correction crossfading in =====
{ const flat = [{ type: 'peak', f: 1000, q: 1, g: 0 }], x = rngArr(SR, 41), y = rngArr(SR, 42); let worst = 0; const txt = [];
  for (const C of [4, 8]) { const pt = patch({ lanes: C, out: { guard: 0, xover: 120, limit: 0, gain: 0, match: 0, sum: 0, pan: [], lev: [], peq: flat, peqPre: 0 }, procs: [{ id: 'b', type: 'band', bypass: true, g: {}, units: [{ uid: 1 }, { uid: 2 }], flags: { pairs: 1 } }] });
    const r = render(pt, x, y), lv = db(rms(r.oL, SR / 4, SR)) - db(rms(x, SR / 4, SR)); worst = Math.max(worst, Math.abs(lv)); txt.push(`${C} lanes ${lv.toFixed(3)} dB`); }
  report('Processing off with a correction loaded stays a pass-through (4 and 8 lanes)', txt.join(', '), worst < 0.01);
  const A = [{ type: 'peak', f: 800, q: 1, g: -6 }], Bf = [{ type: 'peak', f: 3000, q: 1, g: 4 }], e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(patch({ out: { guard: 0, xover: 120, limit: 0, gain: 0, pan: [], lev: [], peq: A, peqPre: -1 }, procs: [{ id: 'v', type: 'viz', bypass: false, g: {}, units: [] }] }))));
  const t = sine(SR, 1000, 0.3), o = new Float32Array(t.length), bl = new Float32Array(B), br = new Float32Array(B);
  for (let i = 0; i < t.length; i += B) { if (i === SR / 2 - (SR / 2) % B) { e.out.peq = Bf; e.out.peqPre = -4; } e.process(t.subarray(i, i + B), t.subarray(i, i + B), bl, br); o.set(bl, i); }
  const F2 = new D.FFT(4096), re = new Float64Array(4096), im = new Float64Array(4096); for (let i = 0; i < 4096; i++) re[i] = o[SR / 2 - 2048 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096)); F2.run(re, im, false); let hf = 0, tot = 0; for (let q = 0; q < 2048; q++) { const p2 = re[q] ** 2 + im[q] ** 2; tot += p2; if (q * SR / 4096 > 5000) hf += p2; }
  report('A new correction replacing the old one crossfades without a click', `broadband residue ${(10 * Math.log10(hf / tot)).toFixed(1)} dB`, 10 * Math.log10(hf / tot) < -60); }
{ const f = results.filter(r => !r.pass); console.log(`\nSTAGE13c ${results.length - f.length}/${results.length} passed`); require('fs').writeFileSync(__dirname + '/atelier-test-results.json', JSON.stringify(results, null, 1)); process.exitCode = f.length ? 1 : 0; }
