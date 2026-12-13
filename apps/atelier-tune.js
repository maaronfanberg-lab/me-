// Atelier: Speaker tune — measure the speakers in the room with the phone's microphone and derive a correction EQ.
// Method: exponential sine sweep and its amplitude-compensated inverse (Farina 2000), deconvolution by FFT, impulse-response window,
// fractional-octave smoothing, averaging over positions, a gently sloping in-room target, limited correction (no boost below the speaker's
// bass roll-off, broad trends only above the room's transition region, cut-only above 10 kHz), and a parametric-EQ fit.
// Shared by the page and the Node tests. Needs an FFT with run(re, im, inverse) (the engine's FFT).
'use strict';
(function (root) {
  const TAU = Math.PI * 2;
  // exponential sweep f1→f2 over T seconds, with 20 ms fades; and its inverse filter (time-reversed, −6 dB/octave envelope)
  function makeSweep(sr, f1 = 20, f2 = 20000, T = 3) {
    const N = Math.round(T * sr), L = T / Math.log(f2 / f1), x = new Float32Array(N), inv = new Float32Array(N), fade = Math.round(0.02 * sr);
    for (let i = 0; i < N; i++) { const t = i / sr; let v = Math.sin(TAU * f1 * L * (Math.exp(t / L) - 1)); if (i < fade) v *= 0.5 - 0.5 * Math.cos(Math.PI * i / fade); if (i > N - fade) v *= 0.5 - 0.5 * Math.cos(Math.PI * (N - i) / fade); x[i] = v; }
    for (let i = 0; i < N; i++) inv[i] = x[N - 1 - i] * Math.exp(-(i / sr) / L) ; // amplitude falls 6 dB/octave across the reversed sweep
    return { x, inv, sr, f1, f2, T, L }; }
  function nextPow2(n) { let p = 1; while (p < n) p <<= 1; return p; }
  // impulse response: recording ⊛ inverse filter, normalised so a perfect system gives a unit peak in the passband
  function deconvolve(rec, sw, FFT) {
    const n = nextPow2(rec.length + sw.inv.length), F = new FFT(n), ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n);
    ar.set(rec); br.set(sw.inv); F.run(ar, ai, false); F.run(br, bi, false);
    // reference: sweep ⊛ inverse, to scale the result to unity gain at 1 kHz
    // divide by the reference (sweep ⊛ inverse) at every bin, so the sweep's own band edges do not show up in the result; regularised where the reference is weak
    const cr = new Float64Array(n), ci = new Float64Array(n); cr.set(sw.x); F.run(cr, ci, false); let rmax = 0; const RR = new Float64Array(n), RI = new Float64Array(n);
    for (let k = 0; k < n; k++) { RR[k] = cr[k] * br[k] - ci[k] * bi[k]; RI[k] = cr[k] * bi[k] + ci[k] * br[k]; const m = RR[k] * RR[k] + RI[k] * RI[k]; if (m > rmax) rmax = m; }
    const eps = rmax * 1e-4; for (let k = 0; k < n; k++) { const r = ar[k] * br[k] - ai[k] * bi[k], i2 = ar[k] * bi[k] + ai[k] * br[k], d = RR[k] * RR[k] + RI[k] * RI[k] + eps; ar[k] = (r * RR[k] + i2 * RI[k]) / d; ai[k] = (i2 * RR[k] - r * RI[k]) / d; }
    F.run(ar, ai, true); const ir = new Float32Array(n); for (let k = 0; k < n; k++) ir[k] = ar[k]; return ir; }
  // window the linear impulse response around its main peak: 5 ms before, `after` seconds after (room included for the bass), half-Hann tails
  function windowIR(ir, sr, after = 0.3) {
    const sw = Math.round(ir.length / 2); let pk = 0, pi = 0; for (let i = 0; i < ir.length; i++) { const a = Math.abs(ir[i]); if (a > pk) { pk = a; pi = i; } }
    const pre = Math.round(0.005 * sr), post = Math.round(after * sr), n = pre + post, w = new Float32Array(n), fadeIn = pre, fadeOut = Math.round(0.3 * post);
    for (let i = 0; i < n; i++) { const j = pi - pre + i; if (j < 0 || j >= ir.length) continue; let g = 1; if (i < fadeIn) g = 0.5 - 0.5 * Math.cos(Math.PI * i / fadeIn); if (i > n - fadeOut) g = 0.5 + 0.5 * Math.cos(Math.PI * (i - (n - fadeOut)) / fadeOut); w[i] = ir[j] * g; }
    return { ir: w, peak: pk, at: pi }; }
  // magnitude response in dB on a log grid (48 per octave from 20 Hz), with fractional-octave power smoothing: 1/6 octave below 500 Hz, 1/3 above
  const GRID = (() => { const f = []; for (let v = 20; v <= 20000; v *= Math.pow(2, 1 / 48)) f.push(v); return f; })();
  function response(ir, sr, FFT) {
    const n = nextPow2(Math.max(ir.length, 8192) * 2), F = new FFT(n), re = new Float64Array(n), im = new Float64Array(n); re.set(ir); F.run(re, im, false);
    const P = new Float64Array(n / 2); for (let k = 0; k < n / 2; k++) P[k] = re[k] * re[k] + im[k] * im[k];
    const cum = new Float64Array(n / 2 + 1); for (let k = 0; k < n / 2; k++) cum[k + 1] = cum[k] + P[k];
    return GRID.map(f => { const oct = f < 500 ? 1 / 6 : 1 / 3, lo = Math.max(1, Math.floor(f * Math.pow(2, -oct / 2) * n / sr)), hi = Math.min(n / 2 - 1, Math.max(lo + 1, Math.ceil(f * Math.pow(2, oct / 2) * n / sr)));
      return 10 * Math.log10((cum[hi] - cum[lo]) / (hi - lo) + 1e-30); }); }
  // average several positions in power
  function average(list) { return GRID.map((_, i) => 10 * Math.log10(list.reduce((s, r) => s + Math.pow(10, r[i] / 10), 0) / list.length)); }
  // in-room target: flat to 100 Hz, then a gentle downward slope of 0.8 dB/octave (≈ −5 dB at 10 kHz), the shape listeners prefer in rooms (Toole; Olive)
  function target(f) { return f <= 100 ? 0 : -0.8 * Math.log2(f / 100); }
  // desired correction (dB per grid point), with the safety rules
  function correction(meas, opt = {}) {
    const maxBoost = opt.maxBoost ?? 6, maxCut = opt.maxCut ?? 12;
    const idx = (lo, hi) => GRID.map((f, i) => (f >= lo && f <= hi ? i : -1)).filter(i => i >= 0);
    const mid = idx(400, 2500), off = mid.reduce((s, i) => s + (meas[i] - target(GRID[i])), 0) / mid.length; // align measurement and target over the midrange
    const rel = meas.map((m, i) => m - off - target(GRID[i]));
    // bass roll-off: the lowest frequency, scanning down from 200 Hz, before the speaker falls 10 dB under the target — no boost below it (the speaker cannot play there)
    // bass roll-off: scanning up from 20 Hz, the first frequency from which the response stays within 10 dB of the target for a third of an octave (a narrow seat null higher up is not a roll-off)
    let fLow = 20; for (let i = 0; i < GRID.length && GRID[i] <= 300; i++) { let ok = true; for (let j = i; j < i + 16 && j < GRID.length; j++) if (rel[j] < -10) { ok = false; break; } if (ok) { fLow = GRID[i]; break; } }
    const fMax = opt.fMax || 20000; let c = rel.map((r, i) => (GRID[i] > fMax ? 0 : -r));
    // above the transition region (~500 Hz) only broad trends: smooth the correction to 1 octave and limit it to ±4 dB (directivity cannot be equalised; Toole)
    const smooth = (arr, octs, from) => arr.map((v, i) => { if (GRID[i] < from) return v; const w = Math.round(48 * octs / 2); let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(arr.length - 1, i + w); j++) { s += arr[j]; n++; } return s / n; });
    c = smooth(c, 1, 500);
    c = c.map((v, i) => { const f = GRID[i]; let lim = v;
      if (f < fLow) lim = Math.min(lim, 0);              // never boost what the speaker cannot reproduce
      else if (f < 1.5 * fLow) lim = Math.min(lim, maxBoost * Math.log2(f / fLow) / Math.log2(1.5)); // boost allowance eases in over half an octave
      if (f >= 100 && f <= 500) lim = Math.min(lim, 3);  // room-dominated region: dips are mostly reflections (non-minimum-phase) — cut peaks, boost little
      if (f > 500) lim = Math.max(-4, Math.min(4, lim));  // gentle in the treble region
      if (f > 10000) lim = Math.min(lim, 0);             // phone microphones are least reliable up here: cut only
      else if (f > 8000) lim = Math.min(lim, 4 * Math.log2(10000 / f) / Math.log2(10000 / 8000));
      if (f < 30) lim = Math.min(lim, 0);
      if (f > fMax) lim = 0;
      return Math.max(-maxCut, Math.min(maxBoost, lim)); });
    // the largest boost each frequency may receive (the fit must respect it too)
    const boostLim = GRID.map(f => { let b = maxBoost; if (f < fLow) b = 0; else if (f < 1.5 * fLow) b = Math.min(b, maxBoost * Math.log2(f / fLow) / Math.log2(1.5)); if (f >= 100 && f <= 500) b = Math.min(b, 3); if (f > 500) b = Math.min(b, 4); if (f > 8000) b = Math.min(b, 4 * Math.max(0, Math.log2(10000 / f) / Math.log2(10000 / 8000))); if (f > 10000 || f < 30 || f > fMax) b = 0; return b; }); // treble allowance eases to zero between 8 and 10 kHz
    return { curve: c, fLow, offset: off, boostLim }; }
  // RBJ biquads and their response
  function biquad(type, f, q, g, sr) { const A = Math.pow(10, g / 40), w = TAU * Math.min(f, 0.45 * sr) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q); let b0, b1, b2, a0, a1, a2;
    if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { const sq = 2 * Math.sqrt(A) * al; if (type === 'low') { b0 = A * ((A + 1) - (A - 1) * c + sq); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - sq); a0 = (A + 1) + (A - 1) * c + sq; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - sq; }
      else { b0 = A * ((A + 1) + (A - 1) * c + sq); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - sq); a0 = (A + 1) - (A - 1) * c + sq; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - sq; } }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 }; }
  function bqDb(c, f, sr) { const w = TAU * f / sr, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    const nr = c.b0 + c.b1 * c1 + c.b2 * c2, ni = -(c.b1 * s1 + c.b2 * s2), dr = 1 + c.a1 * c1 + c.a2 * c2, di = -(c.a1 * s1 + c.a2 * s2); return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di)); }
  function eqDb(filters, f, sr) { let s = 0; for (const p of filters) s += bqDb(biquad(p.type, p.f, p.q, p.g, sr), f, sr); return s; }
  // fit up to `max` peaking filters (plus nothing else) to the desired curve over 30 Hz – 16 kHz: greedy placement at the largest error, then refinement
  // response of a filter set on a fixed list of frequencies (coefficients computed once per filter)
  function eqOn(filters, fs, sr) { const out = new Float64Array(fs.length); for (const p of filters) { const c = biquad(p.type, p.f, p.q, p.g, sr); for (let i = 0; i < fs.length; i++) out[i] += bqDb(c, fs[i], sr); } return out; }
  function fitPEQ(curve, sr, max = 10, boostLim = null) {
    const idx = GRID.map((f, i) => i).filter(i => GRID[i] >= 25 && GRID[i] <= 18000), fs = idx.map(i => GRID[i]), want = idx.map(i => curve[i]), lim = idx.map(i => (boostLim ? boostLim[i] : 6)), filters = [], W = 8;
    const cost = () => { const e = eqOn(filters, fs, sr); let s = 0; for (let i = 0; i < fs.length; i++) { const d = want[i] - e[i], v = Math.max(0, e[i] - lim[i] - 0.1); s += d * d + 60 * v * v; } return s / fs.length; };
    const area = (e) => e.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - W); j <= Math.min(e.length - 1, i + W); j++) { s += e[j]; n++; } return s / n; });
    for (let k = 0; k < max; k++) { const cur = eqOn(filters, fs, sr), e = area(want.map((w, i) => w - cur[i])); let bi = 0; for (let i = 1; i < e.length; i++) if (Math.abs(e[i]) > Math.abs(e[bi])) bi = i; if (Math.abs(e[bi]) < 0.6) break;
      let lo = bi, hi = bi; while (lo > 0 && Math.sign(e[lo - 1]) === Math.sign(e[bi]) && Math.abs(e[lo - 1]) > Math.abs(e[bi]) / 2) lo--; while (hi < e.length - 1 && Math.sign(e[hi + 1]) === Math.sign(e[bi]) && Math.abs(e[hi + 1]) > Math.abs(e[bi]) / 2) hi++;
      const bwOct = Math.max(1 / 3, (hi - lo) / 48), q = Math.max(0.5, Math.min(fs[bi] > 500 ? 1.5 : 4, Math.sqrt(Math.pow(2, bwOct)) / (Math.pow(2, bwOct) - 1)));
      filters.push({ type: 'peak', f: fs[bi], q, g: e[bi] });
      for (let pass = 0; pass < 3; pass++) for (const p of filters) for (const [key, steps] of [['g', [0.5, -0.5, 0.2, -0.2]], ['f', [1.06, 0.94]], ['q', [1.25, 0.8]]]) for (const st of steps) {
        const c0 = cost(), old = p[key]; p[key] = key === 'g' ? old + st : old * st; if (key === 'q') p.q = Math.max(0.4, Math.min(p.f > 500 ? 1.5 : 4, p.q)); /* above 500 Hz only broad filters */ if (key === 'f') p.f = Math.max(25, Math.min(18000, p.f)); if (key === 'g') p.g = Math.max(-12, Math.min(6, p.g)); if (cost() >= c0) p[key] = old; } }
    // enforcement: wherever the summed boost still exceeds its limit, shrink the boosting filters that contribute there until it does not
    for (let it = 0; it < 400; it++) { const e = eqOn(filters, fs, sr); let wi = -1, wv = 0.05; for (let i = 0; i < fs.length; i++) if (e[i] - lim[i] > wv) { wv = e[i] - lim[i]; wi = i; } if (wi < 0) break;
      for (const p of filters) if (p.g > 0 && bqDb(biquad(p.type, p.f, p.q, p.g, sr), fs[wi], sr) > 0.002) p.g *= 0.9; } // every boosting filter that reaches the point shares the cut
    return filters.filter(p => Math.abs(p.g) >= 0.1).map(p => ({ type: 'peak', f: +p.f.toFixed(1), q: +p.q.toFixed(3), g: +p.g.toFixed(2) })); }
  // full pipeline from recordings (one per position) to filters
  function analyse(recs, sw, FFT, opt = {}) {
    const resp = recs.map(r => { const ir = deconvolve(r, sw, FFT), w = windowIR(ir, sw.sr, opt.after ?? 0.3); return { db: response(w.ir, sw.sr, FFT), peak: w.peak }; });
    const meas = average(resp.map(r => r.db)), corr = correction(meas, opt), filters = fitPEQ(corr.curve, sw.sr, opt.max ?? 10, corr.boostLim);
    const maxBoost = Math.max(0, ...GRID.map(f => eqDb(filters, f, sw.sr)));
    return { grid: GRID, meas, offset: corr.offset, desired: corr.curve, fLow: corr.fLow, boostLim: corr.boostLim, filters, preGain: -maxBoost, peaks: resp.map(r => r.peak) }; }
  const API = { makeSweep, deconvolve, windowIR, response, average, target, correction, biquad, eqDb, eqOn, fitPEQ, analyse, GRID };
  if (typeof module !== 'undefined') module.exports = API; else root.Tune = API;
})(typeof self !== 'undefined' ? self : this);
