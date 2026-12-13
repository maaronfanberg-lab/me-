// ATELIER (Iris build) — DSP engine. Pure JS, no DOM. Loaded by the AudioWorklet
// and by the offline test harness. Every random number comes from a seeded PRNG,
// so a patch + seed + input renders the same output every time.
'use strict';
(function (root) {
const TAU = Math.PI * 2;
const BLOCK = 128;

// ---------- utilities ----------
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(...xs) { let h = 2166136261 >>> 0; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 0x9e37; h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const dbToLin = d => d <= -60 ? 0 : Math.pow(10, d / 20);
// RBJ biquad from a type ('peak' | 'low' | 'high' shelf), frequency, Q and gain in dB — used by Speaker tune
function rbjFilter(type, f, q, g, sr) { const A = Math.pow(10, g / 40), w = TAU * Math.min(f, 0.45 * sr) / sr, c = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q); let b0, b1, b2, a0, a1, a2;
  if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else { const sq = 2 * Math.sqrt(A) * al; if (type === 'low') { b0 = A * ((A + 1) - (A - 1) * c + sq); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - sq); a0 = (A + 1) + (A - 1) * c + sq; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - sq; }
    else { b0 = A * ((A + 1) + (A - 1) * c + sq); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - sq); a0 = (A + 1) - (A - 1) * c + sq; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - sq; } }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 }; }
// Pade soft limiter (stmlib SoftLimit): unity slope at 0, saturates near |x| = 3
const softLimit = x => { if (x > 3) return 1; if (x < -3) return -1; return x * (27 + x * x) / (27 + 9 * x * x); };
// soft safety that is exactly linear below |x| = 2
const safe2 = x => { const a = Math.abs(x); if (a <= 2) return x; const s = 2 + softLimit(a - 2) ; return x < 0 ? -s : s; };
// 4-point (3rd-order) Lagrange read of a power-of-two ring at fractional delay d (d >= 1)
function lagrange(buf, mask, w, d) {
  const di = Math.floor(d), f = d - di; const i0 = w - di;
  const xm1 = buf[(i0 + 1) & mask], x0 = buf[i0 & mask], x1 = buf[(i0 - 1) & mask], x2 = buf[(i0 - 2) & mask];
  const fm1 = f + 1, f1 = f - 1, f2 = f - 2;
  return -xm1 * f * f1 * f2 / 6 + x0 * fm1 * f1 * f2 / 2 - x1 * fm1 * f * f2 / 2 + x2 * fm1 * f * f1 / 6;
}
// TPT state-variable filter (Zavalishin). Returns lp/bp/hp in o.
class SVF {
  constructor() { this.s1 = 0; this.s2 = 0; this.g = 0; this.k = 1; this.a1 = 0; this.a2 = 0; this.a3 = 0; this.lp = 0; this.bp = 0; this.hp = 0; }
  set(fc, q, sr) { const g = Math.tan(Math.PI * clamp(fc, 5, sr * 0.49) / sr); const k = 1 / Math.max(q, 0.05); this.g = g; this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  tick(x) { const v3 = x - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; this.lp = v2; this.bp = v1; this.hp = x - this.k * v1 - v2; return v1; }
}
// 2nd-order Butterworth biquad; two in series = Linkwitz-Riley 4th order
class Biquad { constructor() { this.z1 = 0; this.z2 = 0; this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; }
  set(type, fc, sr) { const w = TAU * fc / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Math.SQRT1_2), a0 = 1 + al;
    if (type === 'lp') { this.b0 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; this.b2 = this.b0; } else if (type === 'ap') { this.b0 = (1 - al) / a0; this.b1 = -2 * c / a0; this.b2 = (1 + al) / a0; } else { this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.b2 = this.b0; }
    this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0; }
  tick(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; } }
// RBJ peaking EQ (Bristow-Johnson cookbook), bandwidth form: BW in octaves holds at every sample rate (bilinear warping compensated); dB < 0 cuts
class PeakEQ { constructor() { this.z1 = 0; this.z2 = 0; this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; }
  set(fc, bw, dB, sr) { const A = Math.pow(10, dB / 40), w = TAU * Math.min(fc, 0.45 * sr) / sr, c = Math.cos(w), sw = Math.sin(w), al = sw * Math.sinh(Math.LN2 / 2 * bw * w / sw), a0 = 1 + al / A;
    this.b0 = (1 + al * A) / a0; this.b1 = -2 * c / a0; this.b2 = (1 - al * A) / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al / A) / a0; }
  tick(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
  reset() { this.z1 = this.z2 = 0; } }
class LR4 { constructor(type) { this.a = new Biquad(); this.b = new Biquad(); this.type = type; } set(fc, sr) { this.a.set(this.type, fc, sr); this.b.set(this.type, fc, sr); } tick(x) { return this.b.tick(this.a.tick(x)); } }

// ---------- parameter definitions ----------
// map: lin [min,max] | log [min,max] | db [min,max] (n=0 -> -inf) | st (semitones lin)
// inst: true = a global with one modulatable instance per unit (Atelier's rule)
const P = (min, max, def, map = 'lin', extra = {}) => Object.assign({ min, max, def, map }, extra);
const DEF = {
  band: { max: 16, latency: 'fft', unit: { pitch: P(20, 20000, 0.5, 'log', { u: 'Hz' }), width: P(-240, 240, 0.525, 'lin', { u: 'st' }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB' }) },
    glob: { transpose: P(-48, 48, 0.5, 'lin', { u: 'st', inst: 1 }), slope: P(0.1, 24, 0.25, 'log', { u: 'st', inst: 1 }), bump: P(0, 2, 0, 'lin', { u: '×', inst: 1 }), spread: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB', inst: 1 }), mix: P(0, 1, 1, 'lin', { u: '%' }) },
    flags: { pairs: 1 } },
  time: { max: 32, unit: { delay: P(0.001, 10000, 0.75, 'log', { u: 'ms' }), gain: P(-60, 12, 0.75, 'db', { u: 'dB' }), cutoff: P(20, 20000, 0.6, 'log', { u: 'Hz' }) },
    glob: { scale: P(0.0625, 4, 2 / 3, 'log', { u: '×', inst: 1 }), transpose: P(-48, 48, 0.5, 'lin', { u: 'st', inst: 1 }), spread: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB', inst: 1 }),
      feedback: P(0, 1, 0, 'lin', { u: '%' }), rotate: P(0, 1, 0, 'lin', { u: '%' }), bandpass: P(0, 1, 0, 'lin', { u: '%' }), fade: P(0, 1000, 0.1, 'sq', { u: 'ms' }), speed: P(0.25, 4, 0.5, 'log', { u: '×' }), mix: P(0, 1, 0.5, 'lin', { u: '%' }) } },
  pitch: { max: 8, unit: { delay: P(0, 10000, 0, 'sq', { u: 'ms' }), pitch: P(-48, 48, 0.5, 'lin', { u: 'st', ninf: 1 }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB' }), freeze: P(0, 1, 0, 'bool') },
    glob: { ratio: P(0.0625, 4, 2 / 3, 'log', { u: '×', inst: 1 }), rate: P(-2, 2, 0.75, 'lin', { u: '×', inst: 1 }), spread: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB', inst: 1 }), feedback: P(0, 0.99, 0, 'lin', { u: '%', inst: 1 }),
      window: P(4, 2000, 0.45, 'log', { u: 'ms' }), detect: P(0, 1, 1, 'lin', { u: '%' }), rotate: P(0, 1, 0, 'lin', { u: '%' }), mix: P(0, 1, 0.5, 'lin', { u: '%' }) } },
  comb: { max: 16, unit: { pitch: P(2, 5000, 0.6, 'log', { u: 'Hz' }), decay: P(0.01, 20, 0.6, 'log', { u: 's', inf: 1 }), gain: P(-60, 12, 0.6, 'db', { u: 'dB' }) },
    glob: { transpose: P(-48, 48, 0.5, 'lin', { u: 'st', inst: 1 }), dscale: P(0.1, 10, 0.5, 'log', { u: '×', inst: 1 }), spread: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB', inst: 1 }),
      damp: P(0, 1, 0.3, 'lin', { u: '%' }), warp: P(0, 1, 0, 'lin', { u: '%' }), phase: P(0, 1, 0, 'lin', { u: '%' }), predelay: P(0, 500, 0, 'sq', { u: 'ms' }), mix: P(0, 1, 0.5, 'lin', { u: '%' }) } },
  gen: { max: 16, unit: { pitch: P(0.5, 8000, 0.55, 'log', { u: 'Hz' }), gain: P(-60, 12, 0.75, 'db', { u: 'dB' }) },
    glob: { sineG: P(0, 1, 1, 'lin', { u: '', inst: 1 }), sineT: P(0, 1, 0, 'lin', { u: '', inst: 1 }), triG: P(0, 1, 0, 'lin', { u: '', inst: 1 }), triT: P(0, 1, 1, 'lin', { u: '', inst: 1 }),
      rectG: P(0, 1, 0, 'lin', { u: '', inst: 1 }), rectT: P(0, 1, 0, 'lin', { u: '', inst: 1 }), noiseG: P(0, 1, 0, 'lin', { u: '', inst: 1 }), noiseT: P(0, 1, 0.5, 'lin', { u: '', inst: 1 }),
      ratio: P(0, 4, 0.25, 'lin', { u: '×', inst: 1 }), spread: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), gain: P(-60, 12, 0.6, 'db', { u: 'dB', inst: 1 }),
      duck: P(-1, 1, 0.5, 'lin', { u: '%' }), react: P(0, 2, 0.1, 'sq', { u: 's' }), select: P(0, 40, 0, 'sq', { u: 'Q' }), mix: P(0, 1, 0.5, 'lin', { u: '%' }) } },
  gain: { max: 0, unit: {}, perLane: 1,
    glob: { gain: P(-60, 0, 1, 'db', { u: 'dB', inst: 1 }), trim: P(-24, 24, 0.5, 'lin', { u: 'dB', inst: 1 }), muffle: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), distance: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), height: P(-1, 1, 0.5, 'lin', { u: '%', inst: 1 }) } },
  play: { max: 16, unit: { start: P(-1, 2, 0.3333, 'lin', { u: '%' }), pitch: P(-24, 24, 0.5, 'lin', { u: 'st' }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB' }), play: P(0, 1, 0, 'bool') },
    glob: { position: P(0, 1, 0.5, 'lin', { u: '%', inst: 1 }), duration: P(0.001, 1, 1, 'log', { u: '%', inst: 1 }), rate: P(-4, 4, 0.625, 'lin', { u: '×', inst: 1 }), spread: P(0, 1, 0, 'lin', { u: '%', inst: 1 }), gain: P(-60, 12, 5 / 6, 'db', { u: 'dB', inst: 1 }),
      fade: P(0, 1, 0.1, 'lin', { u: '%' }), slant: P(0, 1, 0.5, 'lin', { u: '%' }), ease: P(0, 1, 0, 'lin', { u: '%' }), declick: P(0, 50, 0.2, 'sq', { u: 'ms' }), loop: P(0, 1, 1, 'bool'), all: P(0, 1, 0, 'bool'), mix: P(0, 1, 1, 'lin', { u: '%' }) } },
  viz: { max: 0, unit: {}, glob: {} },
  // Iris addition: mono-safe frequency-dependent width. Mid (L+R) is never changed; only the side (L−R) is reshaped per band.
  space: { max: 0, unit: {}, pairs: 1, glob: { lowW: P(0, 2, 0.5, 'lin', { u: '×' }), midW: P(0, 2, 0.5, 'lin', { u: '×' }), highW: P(0, 2, 0.5, 'lin', { u: '×' }),
    lowD: P(0, 1, 0, 'lin', { u: '%' }), midD: P(0, 1, 0, 'lin', { u: '%' }), highD: P(0, 1, 0, 'lin', { u: '%' }),
    xlo: P(80, 1000, Math.log(250 / 80) / Math.log(12.5), 'log', { u: 'Hz' }), xhi: P(1000, 12000, Math.log(4) / Math.log(12), 'log', { u: 'Hz' }),
    motion: P(0, 1, 0, 'lin', { u: '%' }), crossfeed: P(0, 1, 0, 'lin', { u: '%' }), mix: P(0, 1, 1, 'lin', { u: '%' }) } },
  // Iris addition: each lane pair played as two virtual speakers in a shoebox room, heard at two ears (image sources to 2nd order + decorrelated tail)
  room: { max: 0, unit: {}, pairs: 1, glob: { size: P(0.4, 3, Math.log(1 / 0.4) / Math.log(7.5), 'log', { u: '×' }), distance: P(0.3, 6, Math.log(1.5 / 0.3) / Math.log(20), 'log', { u: 'm' }), angle: P(5, 80, 1 / 3, 'lin', { u: '°' }),
    early: P(-60, 6, 57 / 66, 'db', { u: 'dB' }), tail: P(-60, 6, 54 / 66, 'db', { u: 'dB' }), decay: P(0.1, 3, Math.log(4) / Math.log(30), 'log', { u: 's' }), damp: P(0, 1, 0.4, 'lin', { u: '%' }), mix: P(0, 1, 1, 'lin', { u: '%' }) } },
  // modulators
  agitation: { mod: 1, bip: 1, glob: { amp: P(0, 1, 1, 'lin', { u: '%' }), freq: P(0, 50, 0.3, 'cube', { u: 'Hz' }), ease: P(-1, 1, 0.5, 'lin', { u: '%' }), slant: P(-1, 1, 0.5, 'lin', { u: '%' }), cyclic: P(0, 1, 0, 'lin', { u: '%' }), jitter: P(0, 1, 0, 'lin', { u: '%' }), running: P(0, 1, 1, 'bool') } },
  control: { mod: 1, bip: 1, glob: { value: P(-1, 1, 0.5, 'lin', { u: '' }), smooth: P(0, 30, 0.1, 'sq', { u: 's' }), slant: P(-1, 1, 0.5, 'lin', { u: '%' }), delay: P(0, 10, 0, 'sq', { u: 's' }), loop: P(0, 1, 0, 'lin', { u: '%' }), running: P(0, 1, 1, 'bool') } },
  peak: { mod: 1, bip: 0, glob: { trigger: P(0, 1, 0, 'bool'), time: P(0, 20, 0.2, 'sq', { u: 's' }), slant: P(-1, 1, 0.25, 'lin', { u: '%' }), ease: P(0, 4, 0.5, 'lin', { u: '' }), delay: P(0, 10, 0, 'sq', { u: 's' }),
    repeat: P(0, 16, 0, 'int', { u: '' }), chance: P(0, 1, 1, 'lin', { u: '%' }), amp: P(0, 1, 1, 'lin', { u: '%' }), hold: P(0, 1, 0, 'bool'), infinite: P(0, 1, 0, 'bool'), running: P(0, 1, 1, 'bool') } },
};
// every processor except Viz gets a modulatable snapshot selector (1–8); the UI performs the recall
for (const t of ['band', 'time', 'pitch', 'comb', 'gen', 'gain', 'play', 'space']) DEF[t].glob.snap = P(1, 8, 0, 'int', { u: '', ui: 1 });
function mapN(d, n) {
  n = clamp(n, 0, 1);
  switch (d.map) {
    case 'log': return d.min * Math.pow(d.max / d.min, n);
    case 'db': return n <= 0 ? -Infinity : d.min + (d.max - d.min) * n;
    case 'sq': return d.min + (d.max - d.min) * n * n;
    case 'cube': return d.min + (d.max - d.min) * n * n * n;
    case 'int': return Math.round(d.min + (d.max - d.min) * n);
    case 'bool': return n >= 0.5 ? 1 : 0;
    default: return d.min + (d.max - d.min) * n;
  }
}
function unmapV(d, v) {
  switch (d.map) {
    case 'log': return clamp(Math.log(v / d.min) / Math.log(d.max / d.min), 0, 1);
    case 'db': return v === -Infinity ? 0 : clamp((v - d.min) / (d.max - d.min), 0, 1);
    case 'sq': return clamp(Math.sqrt((v - d.min) / (d.max - d.min)), 0, 1);
    case 'cube': return clamp(Math.cbrt((v - d.min) / (d.max - d.min)), 0, 1);
    case 'bool': return v ? 1 : 0;
    default: return clamp((v - d.min) / (d.max - d.min), 0, 1);
  }
}

// ---------- unit -> lane assignment (Atelier fanning / folding, + stereo-pair option) ----------
function assign(U, C, pairs) {
  const A = []; // A[i] = Uint8Array(C) of 0/1
  for (let i = 0; i < U; i++) A.push(new Uint8Array(C));
  if (U === 0) return A;
  if (U === 1) { A[0].fill(1); return A; }
  if (pairs && C >= 4 && U <= C / 2) { const K = C / 2; for (let p = 0; p < K; p++) { const i = p % U; A[i][2 * p] = 1; A[i][2 * p + 1] = 1; } return A; }
  if (U < C) { for (let c = 0; c < C; c++) A[c % U][c] = 1; return A; }
  for (let i = 0; i < U; i++) A[i][i % C] = 1;
  return A;
}

// ---------- FFT (radix-2, in place) ----------
class FFT {
  constructor(N) { this.N = N; const lg = Math.log2(N) | 0; this.rev = new Uint32Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < lg; b++) r |= ((i >> b) & 1) << (lg - 1 - b); this.rev[i] = r; }
    this.cos = new Float64Array(N / 2); this.sin = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) { this.cos[i] = Math.cos(TAU * i / N); this.sin[i] = Math.sin(TAU * i / N); } }
  run(re, im, inv) { const N = this.N, rev = this.rev;
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) { const half = size >> 1, step = N / size;
      for (let s = 0; s < N; s += size) for (let k = 0; k < half; k++) { const wr = this.cos[k * step], wi = inv ? this.sin[k * step] : -this.sin[k * step];
        const a = s + k, b = a + half, tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
    if (inv) for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; } }
}

// ---------- base processor ----------
class Proc {
  constructor(eng, spec) { this.eng = eng; this.id = spec.id; this.type = spec.type; this.def = DEF[spec.type]; this.latency = 0; this.us = new Map(); this.rps = {}; }
  g(key, i = 0) { return this.eng.val(this, key, -1, i); }
  u(key, i) { return this.eng.val(this, key, i, i); }
  units() { return this.spec.units.length; }
  // per-unit state follows the unit's stable id (uid), so removing a unit never hands its buffers to another
  ukey(i) { const u = this.spec.units[i]; return u && u.uid !== undefined ? 'u' + u.uid : 'i' + i; }
  ust(i, make) { const k = this.ukey(i); let s = this.us.get(k); if (!s && make) { s = make(); this.us.set(k, s); } return s; }
  prune() { if (!this.spec.units) return; const keep = new Set(this.spec.units.map((u, i) => this.ukey(i))); for (const k of this.us.keys()) if (!keep.has(k)) this.us.delete(k); }
  // linear ramp across one block from the previous target: no zipper steps
  rp(k, t) { const s = this.rps[k]; this.rps[k] = t; return (s === undefined || !isFinite(s) || !isFinite(t)) ? [t, 0] : [s, (t - s) / BLOCK]; }
  mixOut(lanes, C, arr, arrIsDry) { const [m0, mi] = this.rp('mix', this.g('mix'));
    for (let c = 0; c < C; c++) { const o = arr[c], x = lanes[c]; for (let n = 0; n < BLOCK; n++) { const m = m0 + mi * n; x[n] = arrIsDry ? (1 - m) * o[n] + m * x[n] : (1 - m) * x[n] + m * o[n]; } } }
}

// ===== BAND: linear-phase FFT filter bank, bands combined additively =====
class Band extends Proc {
  constructor(eng, spec) { super(eng, spec); const N = 2048; this.N = N; this.H = 512; this.fft = new FFT(N); this.latency = N - 1; // measured: peak of a unit band arrives N-1 samples late
    this.win = new Float64Array(N); for (let i = 0; i < N; i++) this.win[i] = Math.sqrt(0.5 - 0.5 * Math.cos(TAU * i / N));
    this.norm = 2 * this.H / N; // sum of sqrt-hann^2 at 75% overlap = N/(2H)
    this.re = new Float64Array(N); this.im = new Float64Array(N); this.resp = []; this.lanes = []; this.cnt = 0;
    this.lg = new Float64Array(N / 2 + 1); for (let k = 0; k <= N / 2; k++) this.lg[k] = Math.log2(Math.max(k, 0.5) * eng.sr / N); }
  ensure(C) { while (this.lanes.length < C) this.lanes.push({ inR: new Float64Array(this.N), acc: new Float64Array(this.N), outQ: new Float64Array(this.H), mask: new Float64Array(this.N / 2 + 1), dry: new Float64Array(4096), dpos: 0, pos: 0, cnt: 0 }); }
  shape(i, Hk) { const N = this.N, fc = this.u('pitch', i) * Math.pow(2, this.g('transpose', i) / 12), w = this.u('width', i), s = this.g('slope', i), b = this.g('bump', i);
    const half = Math.abs(w) / 2, lfc = Math.log2(fc), bw = Math.max(s, 0.5);
    for (let k = 0; k <= N / 2; k++) { const d = 12 * Math.abs(this.lg[k] - lfc), x = half - d; let p;
      if (s < 0.02) p = x >= 0 ? 1 : 0; else p = x >= s / 2 ? 1 : x <= -s / 2 ? 0 : 0.5 + 0.5 * Math.sin(Math.PI * x / s);
      if (w < 0) p = 1 - p; let bell = 0; if (b > 0 && Math.abs(x) < bw) { const c = Math.cos(Math.PI * x / (2 * bw)); bell = b * c * c; }
      Hk[k] = p + bell; } }
  // masks for all lanes (computed at most once per block)
  masks(C) { if (this.maskAt === this.blk) return; this.maskAt = this.blk; const U = this.units(), N = this.N, A = this.eng.assignOf(this, !!this.spec.flags.pairs);
    while (this.resp.length < U) this.resp.push(new Float64Array(N / 2 + 1));
    const gains = []; for (let i = 0; i < U; i++) { this.shape(i, this.resp[i]); gains.push(dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i))); }
    for (let c = 0; c < C; c++) { const m = this.lanes[c].mask; m.fill(0); for (let i = 0; i < U; i++) { const sp = this.g('spread', i), a = A[i][c] ? 1 : sp; if (a <= 0) continue; const w = a * gains[i], r = this.resp[i]; for (let k = 0; k <= N / 2; k++) m[k] += w * r[k]; } } }
  // one FFT frame for the lane pair starting at c (two real lanes packed in one complex FFT)
  framePair(c) { const N = this.N, L0 = this.lanes[c], L1 = this.lanes[c + 1], re = this.re, im = this.im, win = this.win;
    for (let n = 0; n < N; n++) { const idx = (L0.pos + n) & (N - 1); re[n] = L0.inR[idx] * win[n]; im[n] = L1 ? L1.inR[idx] * win[n] : 0; }
    this.fft.run(re, im, false);
    const m0 = L0.mask, m1 = L1 ? L1.mask : m0;
    for (let k = 0; k <= N / 2; k++) { const kk = (N - k) & (N - 1); const xr = re[k], xi = im[k], yr = re[kk], yi = im[kk];
      const ar = (xr + yr) / 2, ai = (xi - yi) / 2, br = (xi + yi) / 2, bi = -(xr - yr) / 2;
      const Ar = ar * m0[k], Ai = ai * m0[k], Br = br * m1[k], Bi = bi * m1[k];
      re[k] = Ar - Bi; im[k] = Ai + Br; if (kk !== k) { re[kk] = Ar + Bi; im[kk] = -Ai + Br; } }
    this.fft.run(re, im, true);
    for (const [L, arr] of [[L0, re], [L1, im]]) { if (!L) continue; const acc = L.acc; for (let n = 0; n < N; n++) acc[n] += arr[n] * win[n] * this.norm;
      for (let n = 0; n < this.H; n++) L.outQ[n] = acc[n]; acc.copyWithin(0, this.H); acc.fill(0, N - this.H); } }
  process(lanes, C) { this.ensure(C); const N = this.N, H = this.H; const [m0, mi] = this.rp('mix', this.g('mix')); this.blk = (this.blk || 0) + 1;
    // lane pair j runs its frame on block j of every 4-block hop, so FFT work is spread evenly across blocks
    if (!this.cnt0) { this.cnt0 = true; for (let c = 0; c < C; c += 2) { const L = this.lanes[c]; L.cnt = (H - ((c >> 1) % (H / BLOCK)) * BLOCK) % H; L.pos = 0; if (this.lanes[c + 1]) { this.lanes[c + 1].pos = 0; } } }
    for (let c = 0; c < C; c += 2) { const L0 = this.lanes[c], L1 = this.lanes[c + 1];
      for (let n = 0; n < BLOCK; n++) {
        L0.inR[L0.pos] = lanes[c][n]; if (L1) L1.inR[L0.pos] = lanes[c + 1][n]; L0.pos = (L0.pos + 1) & (N - 1);
        if (++L0.cnt >= H) { L0.cnt = 0; this.masks(C); this.framePair(c); }
        for (const [L, ci] of [[L0, c], [L1, c + 1]]) { if (!L) continue; const x = lanes[ci][n], wet = L.outQ[L0.cnt];
          L.dry[L.dpos] = x; const dry = L.dry[(L.dpos - this.latency + 4096 * 4) & 4095]; L.dpos = (L.dpos + 1) & 4095;
          const mix = m0 + mi * n; lanes[ci][n] = mix >= 1 ? wet : (1 - mix) * dry + mix * wet; } } } }
}

// ===== TIME: shared buffer per lane, up to 32 granular taps, summed feedback =====
class Time extends Proc {
  constructor(eng, spec) { super(eng, spec); this.latency = 2; this.L = []; this.w = 0; this.dw = 0; this.varEpoch = 0; this.wet = []; for (let c = 0; c < 8; c++) this.wet.push(new Float64Array(BLOCK)); }
  prepare() { const C = this.Cs, size = C <= 4 ? 1 << 20 : 1 << 19; this.mask = size - 1;
    while (this.L.length < C) this.L.push({ buf: new Float32Array(size), fb: 0, dc: 0, dcx: 0, dry: new Float64Array(8) }); }
  process(lanes, C) { const speed = this.g('speed'); if (speed !== 1 && Math.abs(speed - 1) > 1e-9) return this.processVar(lanes, C, speed);
    if (this.varMode) { this.varMode = false; this.w = Math.floor(this.wpos) + 1;
      if (this.g('fade') > 0.05) for (const [, T] of this.us) if (T.pA !== undefined) { T.dB = Math.max(2, this.w - T.pA); T.x = 0; } } // crossfade from the grain's real position
    const U = this.units(), sr = this.eng.sr, mask = this.mask, A = this.eng.assignOf(this, false);
    const fbAmt = this.g('feedback'), rot = this.g('rotate'), bp = this.g('bandpass'), fadeMs = this.g('fade'), fadeS = Math.max(1, fadeMs * sr / 1000), useFade = fadeMs > 0.05;
    const maxD = mask - 8, q = 0.5 + bp * bp * 40, bpw = bp; // filtering amount and resonance both spread over the whole control
    let gsum = 0; const tp = this.tp || (this.tp = []); tp.length = 0;
    for (let i = 0; i < U; i++) { const T = this.ust(i, () => ({ dA: -1, dB: -1, x: 1, svf: [] }));
      const D = clamp(this.u('delay', i) * this.g('scale', i) * sr / 1000 + 2, 2, maxD);
      const gl = dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i)); gsum += Math.abs(gl);
      const fc = this.u('cutoff', i) * Math.pow(2, this.g('transpose', i) / 12); if (bp > 0) for (let c = 0; c < C; c++) { if (!T.svf[c]) T.svf[c] = new SVF(); T.svf[c].set(fc, q, sr); }
      if (T.dA < 0) { T.dA = D; T.dB = D; T.x = 1; }
      const [g0, gi] = this.rp('g' + this.ukey(i), gl);
      tp.push({ T, D, g0, gi, sp: this.g('spread', i), A: A[i] }); }
    const comp = 1 / Math.sqrt(Math.max(1, gsum)); const glide = 1 - Math.exp(-1 / (0.03 * sr)); const wet = this.wet;
    const [f0, fi] = this.rp('fb', fbAmt * comp);
    for (let n = 0; n < BLOCK; n++) { const fb = f0 + fi * n;
      for (let c = 0; c < C; c++) { const L = this.L[c]; const fbSig = (1 - rot) * L.fb + rot * this.L[(c - 1 + C) % C].fb; L.buf[this.w & mask] = lanes[c][n] + fb * fbSig; }
      for (let c = 0; c < C; c++) wet[c][n] = 0;
      for (let t = 0; t < tp.length; t++) { const e = tp[t], T = e.T, gl = e.g0 + e.gi * n;
        if (!useFade) { T.dA += (e.D - T.dA) * glide; T.x = 1; }
        else if (T.x >= 1 && Math.abs(e.D - T.dA) > 0.25) { T.dB = T.dA; T.dA = e.D; T.x = 0; }
        if (T.x < 1) T.x = Math.min(1, T.x + 1 / fadeS);
        const s = Math.sin(T.x * Math.PI / 2), gA = s * s, gB = 1 - gA;
        for (let c = 0; c < C; c++) { const a = e.A[c] ? 1 : e.sp; if (a <= 0) continue; const buf = this.L[c].buf;
          let v = gA * lagrange(buf, mask, this.w, T.dA); if (gB > 1e-6) v += gB * lagrange(buf, mask, this.w, T.dB);
          if (bp > 0) { const f = T.svf[c]; f.tick(v); v = (1 - bpw) * v + bpw * f.bp * f.k; }
          wet[c][n] += a * gl * v; } }
      for (let c = 0; c < C; c++) { const L = this.L[c], y = wet[c][n];
        const s = softLimit(y), hp0 = s - L.dcx + 0.9987 * L.dc, hp = Math.abs(hp0) < 1e-30 ? 0 : hp0; L.dcx = s; L.dc = hp; L.fb = hp; // soft clip + 10 Hz DC blocker in feedback
        const dry = L.dry[(this.dw - 2) & 7]; L.dry[this.dw & 7] = lanes[c][n]; wet[c][n] = dry; lanes[c][n] = y; } // wet[] now carries the 2-sample-aligned dry
      this.w++; this.dw++; }
    this.mixOut(lanes, C, wet, true); }
  // Speed != 1: the buffer transport runs at `speed` cells per sample. Input is resampled into the buffer (linear, no
  // anti-alias filter: below 1x fewer cells hold the input, so fidelity drops, as in Atelier). With Repitch/Fade = 0 the
  // taps ride the transport (no pitch change, delay = D / speed). With Fade > 0 tap grains play at speed 1, so the sound
  // is repitched by 1/speed and grains restart every Fade period at the delay point.
  processVar(lanes, C, speed) { const U = this.units(), sr = this.eng.sr, mask = this.mask, A = this.eng.assignOf(this, false);
    const fbAmt = this.g('feedback'), rot = this.g('rotate'), bp = this.g('bandpass'), fadeMs = this.g('fade'), fadeS = Math.max(1, fadeMs * sr / 1000), useFade = fadeMs > 0.05;
    // grains fall behind the write head by (speed-1) cells per sample for up to one Fade period: keep that inside the buffer
    const maxD = mask - 8 - 4 * BLOCK - (useFade && speed > 1 ? Math.ceil(2 * (speed - 1) * fadeS) + 4 : 0), q = 0.5 + bp * bp * 40, bpw = bp;
    if (!this.varMode) { this.varMode = true; this.varEpoch++; this.wpos = this.w - 1; for (let c = 0; c < C; c++) this.L[c].px = this.L[c].buf[(this.w - 1) & mask]; }
    let gsum = 0; const tp = this.tp || (this.tp = []); tp.length = 0;
    for (let i = 0; i < U; i++) { const T = this.ust(i, () => ({ dA: -1, dB: -1, x: 1, svf: [] }));
      const D = clamp(this.u('delay', i) * this.g('scale', i) * sr / 1000 + 2, 2, maxD);
      const gl = dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i)); gsum += Math.abs(gl);
      const fc = this.u('cutoff', i) * Math.pow(2, this.g('transpose', i) / 12); if (bp > 0) for (let c = 0; c < C; c++) { if (!T.svf[c]) T.svf[c] = new SVF(); T.svf[c].set(fc, q, sr); }
      if (T.dA < 0) { T.dA = D; T.dB = D; T.x = 1; }
      if (T.pA === undefined || T.pmode !== this.varEpoch) { T.pA = this.wpos - T.dA; T.pB = this.wpos - T.dB; T.age = 0; T.pmode = this.varEpoch; }
      const [g0, gi] = this.rp('g' + this.ukey(i), gl);
      tp.push({ T, D, g0, gi, sp: this.g('spread', i), A: A[i] }); }
    const comp = 1 / Math.sqrt(Math.max(1, gsum)), glide = 1 - Math.exp(-1 / (0.03 * sr)), wet = this.wet; const [f0, fi] = this.rp('fb', fbAmt * comp);
    for (let n = 0; n < BLOCK; n++) { const fb = f0 + fi * n, w0 = this.wpos, w1 = w0 + speed, k0 = Math.floor(w0) + 1, k1 = Math.floor(w1);
      for (let c = 0; c < C; c++) { const L = this.L[c]; const fbSig = (1 - rot) * L.fb + rot * this.L[(c - 1 + C) % C].fb; const x = lanes[c][n] + fb * fbSig;
        if (speed >= 1) { for (let k = k0; k <= k1; k++) { const t = (k - w0) / speed; L.buf[k & mask] = L.px + (x - L.px) * t; } }
        else { L.acc = (L.acc || 0) + x; L.na = (L.na || 0) + 1; if (k1 >= k0) { L.buf[k1 & mask] = L.acc / L.na; L.acc = 0; L.na = 0; } } // below 1x: each cell holds the mean of its input samples
        L.px = x; }
      this.wpos = w1; const wi = k1;
      for (let c = 0; c < C; c++) wet[c][n] = 0;
      for (let t = 0; t < tp.length; t++) { const e = tp[t], T = e.T, gl = e.g0 + e.gi * n; let pA, pB, gA, gB;
        if (!useFade) { T.dA += (e.D - T.dA) * glide; pA = w1 - T.dA; gA = 1; gB = 0; pB = pA; }
        else { T.pA += 1; T.pB += 1; T.age++;
          if (T.x >= 1 && (T.age >= fadeS || Math.abs(e.D - T.dA) > 0.25 || T.pA > w1 - 2)) { T.pB = T.pA; T.dB = T.dA; T.dA = e.D; T.pA = w1 - e.D; T.x = 0; T.age = 0; }
          if (T.x < 1) T.x = Math.min(1, T.x + 1 / fadeS); if (T.pB > w1 - 2) T.pB = w1 - 2; if (T.pA > w1 - 2) T.pA = w1 - 2;
          const s = Math.sin(T.x * Math.PI / 2); gA = s * s; gB = 1 - gA; pA = T.pA; pB = T.pB; }
        for (let c = 0; c < C; c++) { const a = e.A[c] ? 1 : e.sp; if (a <= 0) continue; const buf = this.L[c].buf;
          let v = gA * lagrange(buf, mask, wi, Math.max(1, wi - pA)); if (gB > 1e-6) v += gB * lagrange(buf, mask, wi, Math.max(1, wi - pB));
          if (bp > 0) { const f = T.svf[c]; f.tick(v); v = (1 - bpw) * v + bpw * f.bp * f.k; }
          wet[c][n] += a * gl * v; } }
      for (let c = 0; c < C; c++) { const L = this.L[c], y = wet[c][n];
        const s = softLimit(y), hp0 = s - L.dcx + 0.9987 * L.dc, hp = Math.abs(hp0) < 1e-30 ? 0 : hp0; L.dcx = s; L.dc = hp; L.fb = hp;
        const dry = L.dry[(this.dw - 2) & 7]; L.dry[this.dw & 7] = lanes[c][n]; wet[c][n] = dry; lanes[c][n] = y; }
      this.dw++; }
    this.mixOut(lanes, C, wet, true); }
}

// ===== PITCH: up to 8 granular pitch shifters (two heads, WSOLA-style alignment) =====
class Pitch extends Proc {
  constructor(eng, spec) { super(eng, spec); this.out = []; for (let c = 0; c < 8; c++) this.out.push(new Float64Array(BLOCK)); }
  prepare() { const U = this.units(), C = this.Cs; this.size = C * U > 16 ? 1 << 17 : 1 << 19;
    for (let i = 0; i < U; i++) { const S = this.ust(i, () => ({ phi: 0, dA: 0, dB: 0, w: 0, bufs: [], fbv: new Float64Array(8) })); if (S.size !== this.size) { S.size = this.size; S.bufs = []; } for (let c = 0; c < C; c++) if (!S.bufs[c]) S.bufs[c] = new Float32Array(this.size); } }
  search(S, buf, mask, dOther, dCand, W) { const det = this.g('detect'); if (det <= 0) return 0; const R = Math.floor(det * Math.min(W / 2, 0.015 * this.eng.sr)); if (R < 2) return 0;
    const Lc = Math.min(Math.floor(W / 2), 384); let best = 0, bv = -Infinity;
    for (let off = -R; off <= R; off += 2) { const dc = dCand + off; if (dc < 4) continue; let ab = 0, bb = 0;
      for (let k = 0; k < Lc; k += 4) { const a = buf[(S.w - Math.floor(dOther) - k) & mask], b = buf[(S.w - Math.floor(dc) - k) & mask]; ab += a * b; bb += b * b; }
      const v = ab / Math.sqrt(bb + 1e-9); if (v > bv) { bv = v; best = off; } }
    return best; }
  process(lanes, C) { const U = this.units(), sr = this.eng.sr, A = this.eng.assignOf(this, false);
    const W = Math.max(8, this.g('window') * sr / 1000), rot = this.g('rotate');
    for (let c = 0; c < C; c++) this.out[c].fill(0);
    for (let i = 0; i < U; i++) { const S = this.ust(i), mask = S.size - 1, d = this.u('pitch', i), rate = this.g('rate', i);
      const r = (d === -Infinity ? 0 : Math.pow(2, d / 12)) * rate, D = clamp(this.u('delay', i) * this.g('ratio', i) * sr / 1000, 0, mask - W - 1000) + 4;
      const gl = dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i)), fb = this.g('feedback', i), frz = this.u('freeze', i) >= 0.5, sp = this.g('spread', i);
      const [g0, gi] = this.rp('g' + this.ukey(i), gl);
      const inc = (1 - r) / W, used = []; for (let c = 0; c < C; c++) { const a = A[i][c] ? 1 : sp; if (a > 0) used.push(c, a); }
      if (!used.length) continue; const ref = S.bufs[used[0]];
      for (let n = 0; n < BLOCK; n++) {
        if (!frz) for (let q = 0; q < used.length; q += 2) { const c = used[q]; const src = rot > 0 ? (1 - rot) * S.fbv[c] + rot * S.fbv[(c - 1 + C) % C] : S.fbv[c]; S.bufs[c][S.w & mask] = lanes[c][n] + fb * softLimit(src); }
        let phi = S.phi + inc, wrapA = false, wrapB = false;
        if (phi >= 1 || phi < 0) { phi -= Math.floor(phi); wrapA = true; }
        const pB0 = (S.phi + 0.5) % 1, pB = (phi + 0.5) % 1; if (Math.abs(pB - pB0) > 0.5) wrapB = true;
        if (wrapA) S.dA = this.search(S, ref, mask, D + pB * W + S.dB, D + phi * W, W);
        if (wrapB) S.dB = this.search(S, ref, mask, D + phi * W + S.dA, D + pB * W, W);
        S.phi = phi; const sA = Math.sin(Math.PI * phi), wA = sA * sA, wB = 1 - wA, dA = D + phi * W + S.dA, dB = D + pB * W + S.dB, gl2 = g0 + gi * n;
        for (let q = 0; q < used.length; q += 2) { const c = used[q], a = used[q + 1], b = S.bufs[c]; const v = wA * lagrange(b, mask, S.w, Math.max(2, dA)) + wB * lagrange(b, mask, S.w, Math.max(2, dB)); S.fbv[c] = v; this.out[c][n] += a * gl2 * v; }
        if (!frz) S.w++; } }
    this.mixOut(lanes, C, this.out, false); }
}

// ===== COMB: damped waveguide resonators with dispersive warp and pickup phase =====
function apPhaseDelay(c, w) { const nr = c + Math.cos(w), ni = -Math.sin(w), dr = 1 + c * Math.cos(w), di = -c * Math.sin(w); return -(Math.atan2(ni, nr) - Math.atan2(di, dr)) / w; }
function lpPhaseDelay(a, w) { return Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w; }
class Comb extends Proc {
  constructor(eng, spec) { super(eng, spec); this.pre = []; this.pw = 0; this.out = []; this.preBlk = []; for (let c = 0; c < 8; c++) { this.out.push(new Float64Array(BLOCK)); this.preBlk.push(new Float64Array(BLOCK)); } }
  prepare() { const U = this.units(), C = this.Cs; while (this.pre.length < C) this.pre.push(new Float32Array(1 << 15));
    for (let i = 0; i < U; i++) { const row = this.ust(i, () => []); for (let c = 0; c < C; c++) if (!row[c]) row[c] = { buf: new Float32Array(32768), w: 0, lp: 0, ap: new Float64Array(8), dcx: 0, dcy: 0, leak: 0, M: -1, g: 0 }; } }
  process(lanes, C) { const U = this.units(), sr = this.eng.sr, A = this.eng.assignOf(this, false);
    const damp = this.g('damp'), warp = this.g('warp'), ph = this.g('phase'), preD = this.g('predelay') * sr / 1000, a = damp * 0.85, NAP = 4;
    for (let c = 0; c < C; c++) this.out[c].fill(0);
    const pre = this.preBlk;
    for (let c = 0; c < C; c++) { const pb = this.pre[c]; for (let n = 0; n < BLOCK; n++) { pb[(this.pw + n) & 32767] = lanes[c][n]; pre[c][n] = preD < 1 ? lanes[c][n] : lagrange(pb, 32767, this.pw + n, Math.max(1, preD)); } }
    this.pw += BLOCK;
    for (let i = 0; i < U; i++) { const f0 = clamp(this.u('pitch', i) * Math.pow(2, this.g('transpose', i) / 12), 1.5, sr * 0.45), w0 = TAU * f0 / sr, P0 = sr / f0;
      const dec = this.u('decay', i), inf = dec === Infinity, T60 = inf ? Infinity : dec * this.g('dscale', i);
      // warp: shrink the allpass coefficient until its delay fits inside the loop (keeps the fundamental in tune)
      let cw = -warp * 0.75; const lpd = lpPhaseDelay(a, w0); for (let k = 0; k < 12 && cw !== 0 && NAP * apPhaseDelay(cw, w0) + lpd > P0 - 3; k++) cw *= 0.7;
      if (NAP * apPhaseDelay(cw, w0) + lpd > P0 - 3) cw = 0;
      const comp = (cw ? NAP * apPhaseDelay(cw, w0) : 0) + lpd, Mt = clamp(P0 - comp, 2.5, 32700), gt = inf ? 1 : Math.pow(10, -3 * P0 / (sr * Math.max(T60, 1e-3)));
      const gl = dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i)), sp = this.g('spread', i); const [g0, gi] = this.rp('g' + this.ukey(i), gl);
      const row = this.ust(i);
      for (let c = 0; c < C; c++) { const wgt = A[i][c] ? 1 : sp; if (wgt <= 0) continue; const S = row[c]; if (S.M < 0) { S.M = Mt; S.g = gt; }
        const buf = S.buf, o = this.out[c], x = pre[c], Mi = (Mt - S.M) / BLOCK, Gi = (gt - S.g) / BLOCK; let M = S.M, g = S.g;
        for (let n = 0; n < BLOCK; n++) { M += Mi; g += Gi; let v = lagrange(buf, 32767, S.w, M);
          S.lp = (1 - a) * v + a * S.lp; v = S.lp;
          if (cw) for (let k = 0; k < NAP; k++) { const xi = v, y = cw * xi + S.ap[2 * k] - cw * S.ap[2 * k + 1]; S.ap[2 * k] = xi; S.ap[2 * k + 1] = y; v = y; }
          let y = x[n] + g * v; if (inf) { S.leak += 2e-6 * (y - S.leak); y -= S.leak; } y = safe2(y);
          buf[S.w & 32767] = y; S.w++;
          const out = ph > 0 ? (y - ph * lagrange(buf, 32767, S.w - 1, Math.max(1, (M + comp) / 2))) / (1 + ph) : y;
          const hp = out - S.dcx + 0.9998 * S.dcy; S.dcx = out; S.dcy = hp; o[n] += wgt * (g0 + gi * n) * hp; }
        S.M = Mt; S.g = gt; } }
    this.mixOut(lanes, C, this.out, false); }
}

// ===== GEN: up to 16 four-waveform generators with band-selective envelope following =====
const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
class Gen extends Proc {
  constructor(eng, spec) { super(eng, spec); this.out = []; for (let c = 0; c < 8; c++) this.out.push(new Float64Array(BLOCK)); this.rng = mulberry(hash(eng.seed, spec.id, 'noise')); }
  process(lanes, C) { const U = this.units(), sr = this.eng.sr, A = this.eng.assignOf(this, false);
    const duck = this.g('duck'), react = this.g('react'), sel = this.g('select'), rc = react <= 0.0005 ? 1 : 1 - Math.exp(-1 / (react * sr));
    for (let c = 0; c < C; c++) this.out[c].fill(0);
    for (let i = 0; i < U; i++) { const G = this.ust(i, () => ({ ph: 0, nf: new SVF(), df: new SVF(), env: 0 })), f = this.u('pitch', i) * this.g('ratio', i);
      const [d0, di] = this.rp('f' + this.ukey(i), f / sr);
      const sG = this.g('sineG', i), sT = this.g('sineT', i), tG = this.g('triG', i), tT = this.g('triT', i), rG = this.g('rectG', i), rT = this.g('rectT', i), nG = this.g('noiseG', i), nT = this.g('noiseT', i);
      const gl = dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i)), sp = this.g('spread', i); const [g0, gi] = this.rp('g' + this.ukey(i), gl);
      const used = []; for (let c = 0; c < C; c++) { const a = A[i][c] ? 1 : sp; if (a > 0) used.push(c, a); }
      if (!used.length || (g0 === 0 && gi === 0)) continue;
      G.nf.set(Math.max(20, f), 0.707 + nT * nT * 40, sr); if (sel > 0) G.df.set(clamp(f, 20, sr * 0.45), sel, sr);
      const sym = 0.5 * tT, nU = nT * nT * (3 - 2 * nT);
      for (let n = 0; n < BLOCK; n++) { const p = G.ph, dt = d0 + di * n, period = dt > 0 ? 1 / dt : 1e9, duty = 0.5 * (1 - rT) + rT * Math.min(0.5, 1 / period); let v = 0;
        if (sG > 0) v += sG * Math.sin(TAU * p + sT * 4 * Math.sin(TAU * p));
        if (tG > 0) { let t; if (sym < 2 * dt) t = -(2 * p - 1 - blep(p, dt)); else t = p < sym ? -1 + 2 * p / sym : 1 - 2 * (p - sym) / (1 - sym); v += tG * t; }
        if (rG > 0) { let r; if (duty * period < 1.5) r = p < dt ? 1 : 0; else r = (p < duty ? 1 : -1) + blep(p, dt) - blep((p - duty + 1) % 1, dt); v += rG * r; }
        if (nG > 0) { G.nf.tick(this.rng() * 2 - 1); v += nG * ((1 - nU) * G.nf.lp + nU * G.nf.bp * G.nf.k); }
        let xin = 0; for (let q = 0; q < used.length; q += 2) xin += lanes[used[q]][n]; xin /= used.length / 2;
        if (sel > 0) { G.df.tick(xin); xin = G.df.bp * G.df.k; }
        G.env += rc * (Math.abs(xin) - G.env); const e = Math.min(4, G.env * 2), gm = duck >= 0 ? (1 - duck) + duck * e : 1 + duck * Math.min(1, e);
        const s = v * (g0 + gi * n) * gm; for (let q = 0; q < used.length; q += 2) this.out[used[q]][n] += used[q + 1] * s;
        G.ph += dt; if (G.ph >= 1) G.ph -= Math.floor(G.ph); } }
    this.mixOut(lanes, C, this.out, false); }
}

// ===== GAIN: per-lane gain with distance cues (muffle, propagation delay, near reflections) =====
class Gain extends Proc {
  constructor(eng, spec) { super(eng, spec); this.L = []; }
  units() { return this.Cs; }
  prepare() { while (this.L.length < this.Cs) this.L.push({ buf: new Float32Array(1 << 15), w: 0, lp: 0, d: 0, g: 1, t: 1, h: 0, eq: new PeakEQ(), hOn: false }); }
  process(lanes, C) { const sr = this.eng.sr, sm = 1 - Math.exp(-1 / (0.03 * sr)), REF = [2.9, 5.3, 7.7, 11.3], RG = [1, -0.8, 0.6, -0.45];
    for (let c = 0; c < C; c++) { const L = this.L[c], gdb = this.g('gain', c), trim = dbToLin(this.g('trim', c)), muf = this.g('muffle', c), dist = this.g('distance', c);
      const att = gdb === -Infinity ? 60 : -gdb, gt = dbToLin(gdb), fc = Math.max(200, 20000 * Math.pow(2, -muf * att / 6)), lpA = Math.exp(-TAU * fc / sr);
      // Height: median-plane spectral cues that work from a single speaker (Blauert 1969/70; Hebrank & Wright 1974).
      // Up: 1/4-octave peak at 8 kHz, +10 dB at full height. Down: 1-octave notch, −12 dB at full depth, sliding from 8 kHz down to 4.6 kHz.
      const ht = this.g('height', c); L.h += (ht - L.h) * (1 - Math.exp(-BLOCK / (0.03 * sr))); if (Math.abs(ht) < 1e-9 && Math.abs(L.h) < 1e-4) L.h = 0;
      const hOn = L.h !== 0; if (hOn) { if (!L.hOn) L.eq.reset(); if (L.h > 0) L.eq.set(8000, 0.25, 10 * L.h, sr); else L.eq.set(8000 * Math.pow(2, 0.8 * L.h), 1, 12 * L.h, sr); } L.hOn = hOn;
      const dm = Math.pow(10, att / 20), Dt = dist > 0 ? Math.min(0.3, dist * 3 * (dm - 1) / 343) * sr : 0, rg = dist * 0.18 * (1 - 1 / dm), x = lanes[c];
      for (let n = 0; n < BLOCK; n++) { L.t += (trim - L.t) * sm; let v = x[n] * L.t; L.g += (gt - L.g) * sm;
        L.buf[L.w & 32767] = v; // always written, so switching Distance on never replays old audio
        if (dist > 0 || L.d > 0.01) { L.d += (Dt - L.d) * sm; v = lagrange(L.buf, 32767, L.w, L.d + 1);
          if (rg > 0) for (let k = 0; k < 4; k++) v += rg * RG[k] * lagrange(L.buf, 32767, L.w, L.d + 1 + REF[k] * sr / 1000 * (1 + 0.07 * c)); }
        L.w++;
        if (muf > 0 && att > 0) { L.lp = (1 - lpA) * v + lpA * L.lp; v = L.lp; } else L.lp = v;
        if (hOn) v = L.eq.tick(v); x[n] = v * L.g; }
      if (gt === 0 && Math.abs(L.g) < 1e-15) L.g = 0; } } // a fade to silence lands exactly on 0 instead of decaying into subnormals (other targets untouched: bit-identical)
}

// ===== PLAY: 60 s stereo recorder with up to 16 enveloped, looping playheads =====
class Play extends Proc {
  constructor(eng, spec) { super(eng, spec); this.rec = null; this.len = 0; this.recording = false; this.out = []; for (let c = 0; c < 8; c++) this.out.push(new Float64Array(BLOCK)); this.wp = 0; }
  setRec(on) { if (on) { if (!this.rec) { const n = this.eng.sr * 60; this.rec = [new Float32Array(n), new Float32Array(n)]; } this.recording = true; this.wp = 0; this.len = 0; } else this.recording = false; }
  // load an audio file / track (already decoded at the context rate); keeps up to 60 s
  load(L, R) { const n = this.eng.sr * 60; if (!this.rec) this.rec = [new Float32Array(n), new Float32Array(n)]; const m = Math.min(n, L.length); this.rec[0].set(L.subarray(0, m)); this.rec[1].set((R || L).subarray(0, m)); this.len = m; this.wp = m; this.recording = false;
    for (const [, H] of this.us) { H.v = []; H.on = false; H.done = false; } }
  read(ch, p) { const b = this.rec[ch], i = Math.floor(p), f = p - i, n = this.len; const at = k => b[clamp(i + k, 0, n - 1)];
    const xm1 = at(-1), x0 = at(0), x1 = at(1), x2 = at(2), fm1 = f + 1, f1 = f - 1, f2 = f - 2;
    return -xm1 * f * f1 * f2 / 6 + x0 * fm1 * f1 * f2 / 2 - x1 * fm1 * f * f2 / 2 + x2 * fm1 * f * f1 / 6; }
  process(lanes, C) { const U = this.units(), sr = this.eng.sr, A = this.eng.assignOf(this, false);
    if (this.recording) { const r = this.rec, n0 = r[0].length; for (let n = 0; n < BLOCK && this.wp < n0; n++) { let l = 0, rr = 0, nl = 0, nr = 0; for (let c = 0; c < C; c++) { if (c & 1) { rr += lanes[c][n]; nr++; } else { l += lanes[c][n]; nl++; } } r[0][this.wp] = l / nl; r[1][this.wp] = nr ? rr / nr : l / nl; this.wp++; } this.len = this.wp; if (this.wp >= n0) this.recording = false; }
    for (let c = 0; c < C; c++) this.out[c].fill(0);
    if (this.len > 64) {
      const F = this.g('fade'), sl = this.g('slant'), ease = this.g('ease'), dcS = this.g('declick') * sr / 1000, loop = this.g('loop') >= 0.5, all = this.g('all') >= 0.5, kStep = 1 / Math.max(1, dcS);
      const env = (u, fi, fo) => { let e = 1; if (u < fi) e = u / fi; else if (u > 1 - fo) e = (1 - u) / fo; e = clamp(e, 0, 1); return clamp((e - 0.5) / (1 - ease + 1e-3) + 0.5, 0, 1); };
      for (let i = 0; i < U; i++) { const H = this.ust(i, () => ({ on: false, wait: 0, v: [], done: false, u0: 0 })); const want = (this.u('play', i) >= 0.5) !== all;
        const pos = this.g('position', i), dur = this.g('duration', i), r = this.g('rate', i) * Math.pow(2, this.u('pitch', i) / 12), gl = dbToLin(this.u('gain', i)) * dbToLin(this.g('gain', i)), sp = this.g('spread', i);
        const regLen = Math.max(64, dur * this.len), rs = clamp(pos * this.len - regLen / 2, 0, Math.max(0, this.len - regLen)), absr = Math.abs(r), du = absr / regLen;
        const outLen = absr > 1e-9 ? regLen / absr : 1e9, uMin = Math.min(0.45, dcS / outLen), fi = clamp(Math.max(F * sl, uMin), 1e-6, 0.95), fo = clamp(Math.max(F * (1 - sl), uMin), 1e-6, 0.95);
        if (want && !H.on) { H.on = true; H.done = false; const st = this.u('start', i); H.wait = Math.ceil(st < 0 ? -st * outLen : st > 1 ? (st - 1) * outLen : 0); H.u0 = clamp(st, 0, 1); for (const v of H.v) v.kill = true; H.fresh = true; }
        if (!want && H.on) { H.on = false; for (const v of H.v) v.kill = true; }
        const [g0, gi] = this.rp('g' + this.ukey(i), gl);
        for (let n = 0; n < BLOCK; n++) {
          if (H.on && H.wait > 0) H.wait--; else if (H.on && H.fresh && !H.done) { H.fresh = false; H.v.push({ u: H.u0, k: H.u0 > 0 ? 0 : 1, kill: false, spawned: false }); }
          let s0 = 0, s1 = 0, spawn = false;
          for (const v of H.v) { if (v.kill) v.k = Math.max(0, v.k - kStep); else if (v.k < 1) v.k = Math.min(1, v.k + kStep);
            const p = r >= 0 ? rs + v.u * regLen : rs + (1 - v.u) * regLen, e = env(v.u, fi, fo) * v.k;
            s0 += e * this.read(0, p); s1 += e * this.read(1, p); const before = v.u; v.u += du;
            if (loop && H.on && !v.kill && !v.spawned && before < 1 - fo && v.u >= 1 - fo) { v.spawned = true; spawn = true; } }
          if (H.v.length) { let k = 0; for (const v of H.v) if (v.u < 1 && v.k > 0) H.v[k++] = v; H.v.length = k; }
          if (spawn && H.v.length < 4) H.v.push({ u: 0, k: 1, kill: false, spawned: false }); // added after the loop: never grows while iterating
          if (!loop && H.on && !H.fresh && H.wait <= 0 && H.v.length === 0) H.done = true;
          const gg = g0 + gi * n; for (let c = 0; c < C; c++) { const a = A[i][c] ? 1 : sp; if (a > 0) this.out[c][n] += a * gg * ((c & 1) ? s1 : s0); } } } }
    this.mixOut(lanes, C, this.out, false); }
}

// ===== VIZ: passes audio, measures per-lane RMS/peak and pairwise correlation =====
class Viz extends Proc {
  constructor(eng, spec) { super(eng, spec); this.rms = new Float64Array(8); this.pk = new Float64Array(8); this.clip = new Float64Array(8); this.cov = new Float64Array(64); this.ring = null; this.rw = 0; this.paused = false; }
  // oscilloscope: 10 s per lane, allocated when the scope is first opened
  scopeOn() { if (!this.ring) { this.rlen = 1 << Math.ceil(Math.log2(this.eng.sr * 10)); this.ring = []; for (let c = 0; c < this.Cs; c++) this.ring.push(new Float32Array(this.rlen)); } }
  scope(q) { if (!this.ring) this.scopeOn(); if (q.paused && this.paused && this.lastScope) return this.lastScope; this.paused = !!q.paused; const sr = this.eng.sr, M = this.rlen - 1, span = clamp(Math.round(q.span * sr), 32, Math.floor(sr * 10) - 1), cols = q.cols || 300, tl = clamp(q.lane | 0, 0, this.Cs - 1), ref = this.ring[tl];
    let end = this.rw, period = 0;
    if (q.trig === 'edge' || q.trig === 'auto') { // newest rising crossing of the threshold (or of zero) that leaves a full span before it
      const thr = q.trig === 'auto' ? 0 : (q.thr || 0); let found = -1;
      if (q.trig === 'auto') { const N = 2048, x = this.acx || (this.acx = new Float32Array(2048)); let e0 = 1e-12; for (let i = 0; i < N; i++) { x[i] = ref[(this.rw - N + i) & M]; e0 += x[i] * x[i]; } let best = 0, bv = 0, dipped = false;
        for (let lag = 16; lag < 1000; lag++) { let r = 0; for (let i = 0; i + lag < N; i += 4) r += x[i] * x[i + lag]; r = 4 * r / e0; if (!dipped && r < 0.2) dipped = true; if (dipped && r > bv) { bv = r; best = lag; } if (dipped && bv > 0.3 && r < bv * 0.5) break; }
        period = bv > 0.3 ? best : 0; }
      // trigger point sits at the left edge: newest rising crossing that still leaves a full span after it
      for (let back = span; back < span + sr * 0.5; back++) { const i = this.rw - back; if (ref[(i - 1) & M] < thr && ref[i & M] >= thr) { found = i; break; } }
      if (found >= 0) end = found + span; }
    const start = end - span, out = { t: 'scope', id: this.id, span: span / sr, period: period ? sr / period : 0, lanes: [] };
    for (let c = 0; c < this.Cs; c++) { if (q.mask !== undefined && !((q.mask >> c) & 1)) { out.lanes.push(null); continue; } const r = this.ring[c];
      if (span <= cols * 2) { const a = new Float32Array(span); for (let i = 0; i < span; i++) a[i] = r[(start + i) & M]; out.lanes.push({ raw: a }); }
      else { const mn = new Float32Array(cols), mx = new Float32Array(cols); for (let k = 0; k < cols; k++) { let lo = Infinity, hi = -Infinity; const i0 = start + Math.floor(k * span / cols), i1 = start + Math.floor((k + 1) * span / cols); for (let i = i0; i < i1; i++) { const v = r[i & M]; if (v < lo) lo = v; if (v > hi) hi = v; } mn[k] = lo; mx[k] = hi; } out.lanes.push({ mn, mx }); } }
    this.lastScope = out; return out; }
  process(lanes, C) { const a = 1 - Math.exp(-BLOCK / (0.3 * this.eng.sr));
    if (this.ring && !this.paused) { const M = this.rlen - 1; for (let n = 0; n < BLOCK; n++) { for (let c = 0; c < C; c++) this.ring[c][(this.rw + n) & M] = lanes[c][n]; } this.rw += BLOCK; }
    for (let c = 0; c < C; c++) { let s = 0, p = 0; const x = lanes[c]; for (let n = 0; n < BLOCK; n++) { const v = x[n]; s += v * v; const q = Math.abs(v); if (q > p) p = q; } this.rms[c] += a * (s / BLOCK - this.rms[c]); this.pk[c] = Math.max(p, this.pk[c] * 0.97); this.clip[c] = p > 1 ? 750 : Math.max(0, this.clip[c] - 1); }
    for (let c = 0; c < C; c++) for (let d = c; d < C; d++) { let s = 0; const x = lanes[c], y = lanes[d]; for (let n = 0; n < BLOCK; n += 2) s += x[n] * y[n]; this.cov[c * 8 + d] += a * (s * 2 / BLOCK - this.cov[c * 8 + d]); } }
  report() { const C = this.Cs, rho = []; for (let c = 0; c < C; c++) { rho.push([]); for (let d = 0; d < C; d++) { const i = Math.min(c, d) * 8 + Math.max(c, d), den = Math.sqrt(this.cov[c * 9] * this.cov[d * 9]); rho[c].push(den > 1e-12 ? this.cov[i] / den : 0); } }
    return { lanes: this.sel, rms: Array.from(this.rms.slice(0, C), v => Math.sqrt(v)), pk: Array.from(this.pk.slice(0, C)), clip: Array.from(this.clip.slice(0, C), v => v > 0 ? 1 : 0), rho }; }
}

// ===== SPACE: mono-safe, frequency-dependent width and decorrelation per L/R lane pair =====
// M = (L+R)/2 is only delayed, never changed, so L+R is an exact delayed copy for any setting (crossfeed aside).
// The side is reshaped per band with zero-phase FFT masks that sum exactly to 1 (no phase rotation, so a panned source never flips):
// S' = S + IFFT( W·FFT(S) + Dw·FFT(D(M)) ),  W = Σ_b (w_b − 1)·mask_b,  Dw = Σ_b d_b·mask_b.
// D is a seeded cascade of Schroeder allpasses (flat magnitude, scrambled phase; Kendall 1995). Latency N − 1 = 2047 samples.
class Space extends Proc {
  constructor(eng, spec) { super(eng, spec); const N = 2048; this.N = N; this.H = 512; this.latency = N - 1; this.fft = new FFT(N); this.P = []; this.t = 0; this.blk = 0;
    this.win = new Float64Array(N); for (let i = 0; i < N; i++) this.win[i] = Math.sqrt(0.5 - 0.5 * Math.cos(TAU * i / N)); this.norm = 2 * this.H / N;
    this.re = new Float64Array(N); this.im = new Float64Array(N); this.W = new Float64Array(N / 2 + 1); this.Dw = new Float64Array(N / 2 + 1);
    this.lf = new Float64Array(N / 2 + 1); for (let k = 0; k <= N / 2; k++) this.lf[k] = Math.log2(Math.max(k, 0.5) * eng.sr / N); }
  prepare() { const C = this.Cs, sr = this.eng.sr, N = this.N, H = this.H;
    for (let k = 0; k * 2 + 1 < C; k++) { if (this.P[k]) continue; const r = mulberry(hash(this.eng.seed, this.id, k, 'space')), ap = [];
      for (const ms of [1.7, 2.9, 4.3, 5.9, 7.1]) { const d = Math.round(ms * (1 + 0.25 * (r() - 0.5)) * sr / 1000); ap.push({ d, buf: new Float32Array(1024), w: 0, g0: (r() < 0.5 ? -1 : 1) * (0.45 + 0.2 * r()), g: 0, f: 0.08 + 0.32 * r(), ph: r() * TAU }); }
      this.P.push({ ap, inS: new Float64Array(N), inD: new Float64Array(N), acc: new Float64Array(N), outQ: new Float64Array(H), dM: new Float64Array(4096), dS: new Float64Array(4096), dw: 0, pos: 0, cnt: (H - (k % (H / BLOCK)) * BLOCK) % H, xf: { l: 0, r: 0, bl: new Float32Array(64), br: new Float32Array(64), w: 0 } }); } }
  masks() { if (this.maskAt === this.blk) return; this.maskAt = this.blk; const N = this.N, t = 1 / 3; // 1/3-octave raised-cosine crossovers, complementary
    const w = [this.g('lowW'), this.g('midW'), this.g('highW')], d = [this.g('lowD'), this.g('midD'), this.g('highD')], lo = Math.log2(this.g('xlo')), hi = Math.max(Math.log2(this.g('xhi')), lo + t);
    const rc = x => x <= -t / 2 ? 1 : x >= t / 2 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (x + t / 2) / t); // 1 below the edge, 0 above
    for (let k = 0; k <= N / 2; k++) { const f = this.lf[k], ml = rc(f - lo), mh = 1 - rc(f - hi), mm = Math.max(0, 1 - ml - mh); this.W[k] = (w[0] - 1) * ml + (w[1] - 1) * mm + (w[2] - 1) * mh; this.Dw[k] = d[0] * ml + d[1] * mm + d[2] * mh; } }
  frame(Pk) { const N = this.N, re = this.re, im = this.im, win = this.win, W = this.W, Dw = this.Dw;
    for (let n = 0; n < N; n++) { const i = (Pk.pos + n) & (N - 1); re[n] = Pk.inS[i] * win[n]; im[n] = Pk.inD[i] * win[n]; }
    this.fft.run(re, im, false);
    for (let k = 0; k <= N / 2; k++) { const kk = (N - k) & (N - 1), xr = re[k], xi = im[k], yr = re[kk], yi = im[kk];
      const ar = (xr + yr) / 2, ai = (xi - yi) / 2, br = (xi + yi) / 2, bi = -(xr - yr) / 2; // A = FFT(S), B = FFT(D(M))
      const Yr = W[k] * ar + Dw[k] * br, Yi = W[k] * ai + Dw[k] * bi; re[k] = Yr; im[k] = Yi; if (kk !== k) { re[kk] = Yr; im[kk] = -Yi; } }
    this.fft.run(re, im, true);
    const acc = Pk.acc; for (let n = 0; n < N; n++) acc[n] += re[n] * win[n] * this.norm; for (let n = 0; n < this.H; n++) Pk.outQ[n] = acc[n]; acc.copyWithin(0, this.H); acc.fill(0, N - this.H); }
  process(lanes, C) { const sr = this.eng.sr, N = this.N, Lt = this.latency, mot = this.g('motion'), [x0, xi] = this.rp('xf', this.g('crossfeed')), [m0, mi] = this.rp('mix', this.g('mix'));
    const xfA = Math.exp(-TAU * 700 / sr), xfD = Math.round(0.3e-3 * sr); this.blk++;
    for (let k = 0; k * 2 + 1 < C; k++) { const Pk = this.P[k], L = lanes[2 * k], R = lanes[2 * k + 1];
      for (const a of Pk.ap) a.g = clamp(a.g0 + mot * 0.5 * Math.sin(a.ph + TAU * a.f * this.t / sr), -0.9, 0.9); // |g| < 1 keeps every allpass stable
      for (let n = 0; n < BLOCK; n++) { const l = L[n], r = R[n], M = 0.5 * (l + r), Sd = 0.5 * (l - r);
        let v = M; for (const a of Pk.ap) { const xd = a.buf[(a.w - a.d) & 1023], y = -a.g * v + xd; a.buf[a.w & 1023] = v + a.g * y; a.w++; v = y; }
        Pk.inS[Pk.pos] = Sd; Pk.inD[Pk.pos] = v; Pk.pos = (Pk.pos + 1) & (N - 1);
        if (++Pk.cnt >= this.H) { Pk.cnt = 0; this.masks(); this.frame(Pk); }
        Pk.dM[Pk.dw] = M; Pk.dS[Pk.dw] = Sd; const Md = Pk.dM[(Pk.dw - Lt + 4096) & 4095], Sdd = Pk.dS[(Pk.dw - Lt + 4096) & 4095]; Pk.dw = (Pk.dw + 1) & 4095;
        const S2 = Sdd + Pk.outQ[Pk.cnt]; let lo2 = Md + S2, ro2 = Md - S2; const c = x0 + xi * n;
        if (c > 0) { const X = Pk.xf; X.l = (1 - xfA) * lo2 + xfA * X.l; X.r = (1 - xfA) * ro2 + xfA * X.r; X.bl[X.w & 63] = X.l; X.br[X.w & 63] = X.r; const dl = X.bl[(X.w - xfD) & 63], dr = X.br[(X.w - xfD) & 63]; X.w++; const nrm = 1 / (1 + 0.5 * c); lo2 = (lo2 + 0.5 * c * dr) * nrm; ro2 = (ro2 + 0.5 * c * dl) * nrm; }
        const m = m0 + mi * n, ld = Md + Sdd, rd = Md - Sdd; L[n] = (1 - m) * ld + m * lo2; R[n] = (1 - m) * rd + m * ro2; } }
    this.t += BLOCK; }
}

// ===== ROOM: headphone externalization. Each lane pair = two virtual speakers at ±angle, `distance` ahead, in a shoebox room (6 × 5 × 3 m × size,
// enlarged if the speakers would not fit). Image sources to 2nd order (Allen & Berkley 1979) give every path its own arrival time at each ear (ears 17.5 cm
// apart, plus Woodworth's path around the head for the far ear). Direct and first-order paths pass a Brown & Duda (1998) spherical-head filter for their
// direction; walls darken with each bounce. A 4-line feedback delay network adds a tail decorrelated between the ears (decay = T60), fed by each speaker
// separately so mono and stereo carry the same tail. A per-frequency analysis sets two shelves and the wet level so the room is level and tonally even.
// Below 1.6 × the crossover the signal stays dry (LR4 split; the engine gives the guarded bass the same allpass, so nothing moves in phase).
// Settings glide: parameters are smoothed (40 ms) and every path glides its delay, level and filter. Latency 0. Basis: Hartmann & Wittenberg 1996; Catic et al. 2015.
function bqResp(b0, b1, b2, a1, a2, w) { const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = 1 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2), dd = dr * dr + di * di; return [(nr * dr + ni * di) / dd, (ni * dr - nr * di) / dd]; }
function shelf(type, f0, gdb, sr) { const A = Math.pow(10, gdb / 40), w = TAU * Math.min(f0, 0.45 * sr) / sr, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * al;
  let b0, b1, b2, a0, a1, a2;
  if (type === 'low') { b0 = A * ((A + 1) - (A - 1) * c + q); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - q); a0 = (A + 1) + (A - 1) * c + q; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - q; }
  else { b0 = A * ((A + 1) + (A - 1) * c + q); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - q); a0 = (A + 1) - (A - 1) * c + q; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - q; }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 }; }
class Room extends Proc {
  constructor(eng, spec) { super(eng, spec); this.latency = 0; this.P = []; this.taps = null; this.sp = null; this.cnt = 0; this.norm = 1; this.eqLo = 0; this.eqHi = 0; this.tl = 0; }
  prepare() { for (let k = 0; k * 2 + 1 < this.Cs; k++) if (!this.P[k]) { const r = mulberry(hash(this.eng.seed, this.id, k, 'room'));
      this.P.push({ xs: [new LR4('lp'), new LR4('lp'), new LR4('hp'), new LR4('hp')], bL: new Float32Array(16384), bR: new Float32Array(16384), w: 0, st: new Float64Array(64), eq: [0, 1, 2, 3].map(() => ({ z1: 0, z2: 0 })), wz: new Float64Array(8),
        fd: [0, 1, 2, 3].map(() => ({ buf: new Float32Array(16384), w: 0, z: 0, dc: -1 })), fdJ: [0, 1, 2, 3].map(() => 0.85 + 0.3 * r()) }); } }
  target() { return { size: this.g('size'), distance: this.g('distance'), angle: this.g('angle'), damp: this.g('damp'), early: dbToLin(this.g('early')), tail: dbToLin(this.g('tail')), decay: this.g('decay') }; }
  geometry(sp) { const sr = this.eng.sr, sz = sp.size, D0 = sp.distance, ang = sp.angle * Math.PI / 180, c = 343, a = 0.0875, taps = [];
    const Lx = Math.max(6 * sz, 2 * (D0 * Math.sin(ang) + 0.3)), Ly = Math.max(5 * sz, (D0 * Math.cos(ang) + 0.3) / 0.62), Lz = 3 * sz, lx = Lx / 2, ly = Ly * 0.62, lz = 1.2 * Math.min(1, sz + 0.2); // room grows to fit the speakers
    for (const side of [-1, 1]) { const sx = lx + side * D0 * Math.sin(ang), sy = ly - D0 * Math.cos(ang), sz0 = lz;
      for (let kx = -1; kx <= 1; kx++) for (let px = 0; px <= 1; px++) for (let ky = -1; ky <= 1; ky++) for (let py = 0; py <= 1; py++) for (let kz = -1; kz <= 1; kz++) for (let pz = 0; pz <= 1; pz++) {
        const ord = Math.abs(2 * kx - px) + Math.abs(2 * ky - py) + Math.abs(2 * kz - pz); if (ord > 2) continue;
        const ix = (px ? -sx : sx) + 2 * kx * Lx, iy = (py ? -sy : sy) + 2 * ky * Ly, iz = (pz ? -sz0 : sz0) + 2 * kz * Lz, dx = ix - lx, dy = iy - ly, dz = iz - lz;
        const lat = Math.sin(Math.atan2(dx, -dy)) * Math.cos(Math.atan2(dz, Math.hypot(dx, dy))), phi = Math.asin(Math.min(1, Math.abs(lat))); // lateral component: +1 = fully right
        for (const ear of [-1, 1]) { const far = ear * lat < 0, d = Math.hypot(ix - (lx + ear * a), iy - ly, iz - lz) + (far ? a * (phi - Math.sin(phi)) : 0); // Woodworth: the far ear's path wraps round the head
          const th = Math.acos(clamp(ear * lat, -1, 1)) * 180 / Math.PI, al = 1.05 + 0.95 * Math.cos(th * Math.PI / 150), K = sr / (c / a), a0 = 1 + K;
          const t = { src: side, ear, ord, d: Math.min(16000, d / c * sr), g: (D0 / d) * Math.pow(0.85, ord) * (ord ? sp.early : 1), b0: 1, b1: 0, a1: 0 };
          if (ord <= 1) { t.b0 = (1 + al * K) / a0; t.b1 = (1 - al * K) / a0; t.a1 = (1 - K) / a0; } // head filter on direct and first-order paths
          taps.push(t); } } }
    // pack: filtered taps first (direct + first order), then plain second-order taps; group = source*6 + ear*3 + order
    taps.sort((p, q) => (p.ord > 1) - (q.ord > 1)); const n = taps.length, T = { n, nf: taps.filter(t => t.ord <= 1).length, d: new Float64Array(n), g: new Float64Array(n), b0: new Float64Array(n), b1: new Float64Array(n), a1: new Float64Array(n), grp: new Uint8Array(n), raw: taps, sp };
    taps.forEach((t, j) => { T.d[j] = t.d; T.g[j] = t.g; T.b0[j] = t.b0; T.b1[j] = t.b1; T.a1[j] = t.a1; T.grp[j] = (t.src > 0 ? 6 : 0) + (t.ear > 0 ? 3 : 0) + t.ord; }); return T; }
  // per-frequency analysis of the left ear (both speakers, uncorrelated): two shelves flatten the wet spectrum, then the wet level n gives unity power with the dry low part
  analyse(T) { const sr = this.eng.sr, sp = T.sp, taps = T.raw, damp = sp.damp, out = this.eng.out || {}, fx = 1.6 * Math.max(40, out.xover || 120), fLo = out.guard ? Math.max(40, out.xover || 120) : 30, NF = 40;
    const wa1 = Math.exp(-TAU * Math.min(0.45 * sr, 16000 * (1 - 0.6 * damp)) / sr), wa2 = Math.exp(-TAU * Math.min(0.45 * sr, 16000 * (1 - 0.6 * damp) ** 2) / sr);
    let ed = 0; for (const t of taps) if (t.ord === 0 && t.src === -1) ed += t.g * t.g; const tailE = sp.tail * sp.tail * sp.decay / 0.4 * (sp.distance / 1.5) ** 2 * ed;
    // the tail's spectrum: the loop lowpass darkens it on every pass, so S(f) ∝ 1 / (1 − g²|LP(f)|²); scaled so its linear-frequency mean (= impulse energy, the calibration) is 1
    const fa = Math.exp(-TAU * 12000 * (1 - 0.8 * damp) / sr), gl = Math.pow(10, -3 * 0.0379 * Math.sqrt(sp.size) / sp.decay), g2 = gl * gl, lp2 = w => (1 - fa) ** 2 / (1 - 2 * fa * Math.cos(w) + fa * fa), S = w => (1 - g2) / (1 - g2 * lp2(w));
    let Sm = 0; for (let q = 0; q < 64; q++) Sm += S(Math.PI * (q + 0.5) / 64) / 64;
    const lp = new Biquad(), hp = new Biquad(); lp.set('lp', fx, sr); hp.set('hp', fx, sr); const F = [];
    for (let q = 0; q < NF; q++) { const f = fLo * Math.pow(16000 / fLo, q / (NF - 1)), w = TAU * f / sr, cw = Math.cos(w), sw = Math.sin(w);
      const l2 = bqResp(lp.b0, lp.b1, lp.b2, lp.a1, lp.a2, w), h2 = bqResp(hp.b0, hp.b1, hp.b2, hp.a1, hp.a2, w), LPc = [l2[0] * l2[0] - l2[1] * l2[1], 2 * l2[0] * l2[1]], HPc = [h2[0] * h2[0] - h2[1] * h2[1], 2 * h2[0] * h2[1]];
      const pole = (aa) => { const dr = 1 - aa * cw, di = aa * sw, m = (1 - aa) / (dr * dr + di * di); return [m * dr, -m * di]; }, W1 = pole(wa1), P2 = pole(wa2), W2 = [P2[0] * P2[0] - P2[1] * P2[1], 2 * P2[0] * P2[1]];
      const H = [[0, 0], [0, 0]];
      for (const t of taps) { if (t.ear !== -1) continue; const nr = t.b0 + t.b1 * cw, ni = -t.b1 * sw, dr = 1 + t.a1 * cw, di = -t.a1 * sw, dd = dr * dr + di * di; let Hr = (nr * dr + ni * di) / dd, Hi = (ni * dr - nr * di) / dd;
        const Wf = t.ord === 1 ? W1 : t.ord === 2 ? W2 : null; if (Wf) { const xr = Hr * Wf[0] - Hi * Wf[1]; Hi = Hr * Wf[1] + Hi * Wf[0]; Hr = xr; }
        const ph = -w * t.d, s = t.src < 0 ? 0 : 1; H[s][0] += t.g * (Hr * Math.cos(ph) - Hi * Math.sin(ph)); H[s][1] += t.g * (Hr * Math.sin(ph) + Hi * Math.cos(ph)); }
      const tE = tailE * S(w) / Sm; F.push({ f, w, LPc, HPc, H, tE, wet: H[0][0] ** 2 + H[0][1] ** 2 + H[1][0] ** 2 + H[1][1] ** 2 + tE }); }
    const band = (lo, hi) => { let s = 0, c = 0; for (const x of F) if (x.f >= lo && x.f <= hi) { s += 10 * Math.log10(x.wet); c++; } return c ? s / c : 0; };
    const mid = band(600, 2500), eqLo = clamp(mid - band(Math.max(fx, fLo), 450), -12, 12), eqHi = clamp(mid - band(4000, 12000), -12, 12);
    const sl = shelf('low', 350, eqLo, sr), sh = shelf('high', 3500, eqHi, sr); let A = 0, C = 0, B = 0;
    for (const x of F) { const e1 = bqResp(sl.b0, sl.b1, sl.b2, sl.a1, sl.a2, x.w), e2 = bqResp(sh.b0, sh.b1, sh.b2, sh.a1, sh.a2, x.w), Er = e1[0] * e2[0] - e1[1] * e2[1], Ei = e1[0] * e2[1] + e1[1] * e2[0];
      const HEr = x.HPc[0] * Er - x.HPc[1] * Ei, HEi = x.HPc[0] * Ei + x.HPc[1] * Er, ar = x.LPc[0], ai = x.LPc[1];
      const b0r = HEr * x.H[0][0] - HEi * x.H[0][1], b0i = HEr * x.H[0][1] + HEi * x.H[0][0], b1r = HEr * x.H[1][0] - HEi * x.H[1][1], b1i = HEr * x.H[1][1] + HEi * x.H[1][0];
      A += (ar * ar + ai * ai) / NF; C += (ar * b0r + ai * b0i) / NF; B += (b0r * b0r + b0i * b0i + b1r * b1r + b1i * b1i + x.tE * (HEr * HEr + HEi * HEi)) / NF; }
    const disc = C * C - B * (A - 1); return { norm: disc > 0 ? Math.max(1e-4, (-C + Math.sqrt(disc)) / B) : 1 / Math.sqrt(B + 1e-12), sl, sh, eqLo, eqHi }; }
  process(lanes, C) { const sr = this.eng.sr, tgt = this.target(), out = this.eng.out || {}, fx = 1.6 * Math.max(40, out.xover || 120);
    // smooth the settings (40 ms), rebuild the paths while they move; re-analyse level/EQ when they settle or every 8 blocks
    let moving = false; if (!this.sp) this.sp = Object.assign({}, tgt); else { const k = 1 - Math.exp(-BLOCK / (0.04 * sr)); for (const q in tgt) { const d = tgt[q] - this.sp[q]; if (Math.abs(d) <= 1e-5 * (Math.abs(tgt[q]) + 1e-3)) this.sp[q] = tgt[q]; else { this.sp[q] += d * k; moving = true; } } }
    const O = this.taps, key = Object.values(this.sp).join() + '|' + (out.guard ? 1 : 0) + (out.xover || 120); let T = O;
    if (!O || key !== this.key) { T = this.geometry(this.sp); this.key = key; if (!moving || !O || ++this.cnt % 8 === 0) { const an = this.analyse(T); this.normT = an.norm; this.eqT = an; } this.taps = T; }
    if (this.fxAt !== fx) { this.fxAt = fx; for (const Pk of this.P) for (const f of Pk.xs) f.set(fx, sr); }
    const ks = 1 - Math.exp(-BLOCK / (0.03 * sr)), n0 = this.norm, nt = this.normT === undefined ? n0 : this.normT, n1 = this.normInit ? n0 + (nt - n0) * ks : nt; this.normInit = true; this.norm = n1; // level and tone glide (30 ms) toward each new analysis
    if (this.eqT) { const lo = this.eqLoC === undefined ? this.eqT.eqLo : this.eqLoC + (this.eqT.eqLo - this.eqLoC) * ks, hi = this.eqHiC === undefined ? this.eqT.eqHi : this.eqHiC + (this.eqT.eqHi - this.eqHiC) * ks;
      if (lo !== this.eqLoC || hi !== this.eqHiC) { this.eqLoC = lo; this.eqHiC = hi; this.eqCur = { sl: shelf('low', 350, lo, sr), sh: shelf('high', 3500, hi, sr) }; } }
    const eq = this.eqCur, tl0 = this.tl, tl1 = this.sp.tail * 4.6 * this.sp.distance / 1.5; this.tl = tl1;
    const glide = O && O !== T && O.n === T.n, [m0, mi] = this.rp('mix', this.g('mix')), damp = this.sp.damp, sz = this.sp.size, T60 = this.sp.decay, sq = Math.sqrt(sz);
    const base = [29.7, 37.1, 41.1, 43.7], fa = Math.exp(-TAU * 12000 * (1 - 0.8 * damp) / sr), outv = this.o12 || (this.o12 = new Float64Array(12));
    const wa1 = Math.exp(-TAU * Math.min(0.45 * sr, 16000 * (1 - 0.6 * damp)) / sr), wa2 = Math.exp(-TAU * Math.min(0.45 * sr, 16000 * (1 - 0.6 * damp) ** 2) / sr);
    for (let k = 0; k * 2 + 1 < C; k++) { const Pk = this.P[k], L = lanes[2 * k], R = lanes[2 * k + 1], X = Pk.xs, q0 = Pk.fd[0], q1 = Pk.fd[1], q2 = Pk.fd[2], q3 = Pk.fd[3], J = Pk.fdJ, st = Pk.st.length >= 2 * T.n ? Pk.st : (Pk.st = new Float64Array(2 * T.n)), wz = Pk.wz;
      const dl = base.map((ms, i) => Math.min(15000, ms * sq * J[i] * sr / 1000)); if (q0.dc < 0) { q0.dc = dl[0]; q1.dc = dl[1]; q2.dc = dl[2]; q3.dc = dl[3]; }
      const gT = dl.map(d => Math.pow(10, -3 * d / (T60 * sr))), gP = Pk.gP || gT; Pk.gP = gT; // feedback gains ramp across the block (no step when decay moves)
      const E = Pk.eq, sl = eq ? eq.sl : null, sh = eq ? eq.sh : null;
      for (let n = 0; n < BLOCK; n++) { const l0 = L[n], r0 = R[n], lowL = X[0].tick(l0), lowR = X[1].tick(r0), l = X[2].tick(l0), r = X[3].tick(r0), M = Pk.w; Pk.bL[M & 16383] = l; Pk.bR[M & 16383] = r;
        const x = (n + 1) / BLOCK, y0 = 1 - x; outv.fill(0); const bL = Pk.bL, bR = Pk.bR;
        if (glide) for (let j = 0; j < T.n; j++) { const gp = T.grp[j], b = gp >= 6 ? bR : bL, dj = O.d[j] * y0 + T.d[j] * x, pos = M - dj, i0 = Math.floor(pos), f = pos - i0, a0 = b[i0 & 16383], v = a0 + (b[(i0 + 1) & 16383] - a0) * f;
          const gj = O.g[j] * y0 + T.g[j] * x;
          if (j < T.nf) { const B0 = O.b0[j] * y0 + T.b0[j] * x, B1 = O.b1[j] * y0 + T.b1[j] * x, A1 = O.a1[j] * y0 + T.a1[j] * x;
            const y = B0 * v + B1 * st[2 * j] - A1 * st[2 * j + 1]; st[2 * j] = v; st[2 * j + 1] = y; outv[gp] += gj * y; } else outv[gp] += gj * v; }
        else { const Td = T.d, Tg = T.g, Tb0 = T.b0, Tb1 = T.b1, Ta1 = T.a1, Tgr = T.grp, nf = T.nf, nt = T.n; // settings still: the lean path
          for (let j = 0; j < nf; j++) { const gp = Tgr[j], b = gp >= 6 ? bR : bL, pos = M - Td[j], i0 = pos | 0, f = pos - i0, a0 = b[i0 & 16383], v = a0 + (b[(i0 + 1) & 16383] - a0) * f;
            const y = Tb0[j] * v + Tb1[j] * st[2 * j] - Ta1[j] * st[2 * j + 1]; st[2 * j] = v; st[2 * j + 1] = y; outv[gp] += Tg[j] * y; }
          for (let j = nf; j < nt; j++) { const gp = Tgr[j], b = gp >= 6 ? bR : bL, pos = M - Td[j], i0 = pos | 0, f = pos - i0, a0 = b[i0 & 16383]; outv[gp] += Tg[j] * (a0 + (b[(i0 + 1) & 16383] - a0) * f); } }
        const e1L = outv[1] + outv[7], e2L = outv[2] + outv[8], e1R = outv[4] + outv[10], e2R = outv[5] + outv[11];
        wz[0] = e1L + wa1 * (wz[0] - e1L); wz[1] = e1R + wa1 * (wz[1] - e1R); wz[2] = e2L + wa2 * (wz[2] - e2L); wz[3] = wz[2] + wa2 * (wz[3] - wz[2]); wz[4] = e2R + wa2 * (wz[4] - e2R); wz[5] = wz[4] + wa2 * (wz[5] - wz[4]);
        let wL = outv[0] + outv[6] + wz[0] + wz[3], wR = outv[3] + outv[9] + wz[1] + wz[5];
        // tail: 4-line FDN (Hadamard/2), delays glide slowly (~100 ms) when size moves, gains and input level ramp per sample
        q0.dc += (dl[0] - q0.dc) * 2e-4; q1.dc += (dl[1] - q1.dc) * 2e-4; q2.dc += (dl[2] - q2.dc) * 2e-4; q3.dc += (dl[3] - q3.dc) * 2e-4;
        let p = q0.w - q0.dc, i = Math.floor(p), fr = p - i, v0 = q0.buf[i & 16383] + (q0.buf[(i + 1) & 16383] - q0.buf[i & 16383]) * fr;
        p = q1.w - q1.dc; i = Math.floor(p); fr = p - i; const v1 = q1.buf[i & 16383] + (q1.buf[(i + 1) & 16383] - q1.buf[i & 16383]) * fr;
        p = q2.w - q2.dc; i = Math.floor(p); fr = p - i; const v2 = q2.buf[i & 16383] + (q2.buf[(i + 1) & 16383] - q2.buf[i & 16383]) * fr;
        p = q3.w - q3.dc; i = Math.floor(p); fr = p - i; const v3 = q3.buf[i & 16383] + (q3.buf[(i + 1) & 16383] - q3.buf[i & 16383]) * fr;
        q0.z = v0 + fa * (q0.z - v0); q1.z = v1 + fa * (q1.z - v1); q2.z = v2 + fa * (q2.z - v2); q3.z = v3 + fa * (q3.z - v3);
        const o0 = q0.z * (gP[0] * y0 + gT[0] * x), o1 = q1.z * (gP[1] * y0 + gT[1] * x), o2 = q2.z * (gP[2] * y0 + gT[2] * x), o3 = q3.z * (gP[3] * y0 + gT[3] * x), tk = tl0 * y0 + tl1 * x;
        q0.buf[q0.w & 16383] = 0.5 * (o0 + o1 + o2 + o3) + l * tk; q1.buf[q1.w & 16383] = 0.5 * (o0 - o1 + o2 - o3) + r * tk; q2.buf[q2.w & 16383] = 0.5 * (o0 + o1 - o2 - o3) - l * tk; q3.buf[q3.w & 16383] = 0.5 * (o0 - o1 - o2 + o3) - r * tk;
        q0.w++; q1.w++; q2.w++; q3.w++;
        wL += 0.35 * (o0 + o1 - o2 - o3); wR += 0.35 * (o0 - o1 + o2 - o3);
        if (sl) { let y = sl.b0 * wL + E[0].z1; E[0].z1 = sl.b1 * wL - sl.a1 * y + E[0].z2; E[0].z2 = sl.b2 * wL - sl.a2 * y; wL = y; y = sh.b0 * wL + E[1].z1; E[1].z1 = sh.b1 * wL - sh.a1 * y + E[1].z2; E[1].z2 = sh.b2 * wL - sh.a2 * y; wL = y;
          y = sl.b0 * wR + E[2].z1; E[2].z1 = sl.b1 * wR - sl.a1 * y + E[2].z2; E[2].z2 = sl.b2 * wR - sl.a2 * y; wR = y; y = sh.b0 * wR + E[3].z1; E[3].z1 = sh.b1 * wR - sh.a1 * y + E[3].z2; E[3].z2 = sh.b2 * wR - sh.a2 * y; wR = y; }
        const nn = n0 * y0 + n1 * x, m = m0 + mi * n; L[n] = (1 - m) * l0 + m * (lowL + wL * nn); R[n] = (1 - m) * r0 + m * (lowR + wR * nn); Pk.w++; } } }
  // the allpass the guarded bass needs so it lines up with this Room's LR4 split (LP + HP of an LR4 pair = 2nd-order Butterworth allpass)
  splitFreq() { return 1.6 * Math.max(40, (this.eng.out && this.eng.out.xover) || 120); }
}

// ---------- modulators ----------
function easeShape(x, e) { if (e >= 0) x = e >= 0.999 ? 1 : Math.min(1, x / (1 - e)); else x = e <= -0.999 ? (x >= 1 ? 1 : 0) : Math.max(0, (x + e) / (1 + e)); return 0.5 - 0.5 * Math.cos(Math.PI * x); }
const PEAK_CURVES = [x => Math.log1p(9 * x) / Math.log(10), x => Math.sin(x * Math.PI / 2), x => x, x => x * x * (3 - 2 * x), x => (Math.exp(3 * x) - 1) / (Math.exp(3) - 1)];
function peakCurve(x, e) { const i = clamp(Math.floor(e), 0, 3), f = clamp(e - i, 0, 1); return (1 - f) * PEAK_CURVES[i](x) + f * PEAK_CURVES[i + 1](x); }
class ModState {
  constructor(type, seed) { this.type = type; this.rng = mulberry(seed); this.init(); }
  init() { const r = this.rng;
    if (this.type === 'agitation') { this.v0 = r() * 2 - 1; this.v1 = r() * 2 - 1; this.x = r(); this.dir = this.v1 > this.v0; this.jf = 1; this.out = this.v0; }
    else if (this.type === 'control') { this.s = 0; this.buf = new Float32Array(4096); this.w = 0; this.out = 0; }
    else { this.stage = 0; this.t = 0; this.out = 0; this.from = 0; this.prevTrig = false; this.reps = 0; } }
  agT(p) { const rising = this.v1 > this.v0, share = clamp(rising ? 1 + p.slant : 1 - p.slant, 0.02, 1.98); return Math.max(1e-4, share / (2 * p.freq)) * this.jf; }
  agNext(p) { const r = this.rng; this.v0 = this.v1; this.dir = !this.dir;
    if (r() < p.cyclic) { const u = p.cyclic >= 0.999 ? 1 : 0.3 + 0.7 * (p.cyclic + (1 - p.cyclic) * r()); this.v1 = this.dir ? this.v0 + (1 - this.v0) * u : this.v0 - (1 + this.v0) * u; }
    else this.v1 = r() * 2 - 1;
    this.jf = 1 + p.jitter * (r() * 2 - 1) * 0.9; }
  step(p, dt) {
    if (this.type === 'agitation') {
      if (p.freq > 0 && !(p.running < 0.5 && this.x >= 1)) {
        let T = this.agT(p); this.x += dt / T; let guard = 0; // T recomputed every block, remainder carried in seconds
        while (this.x >= 1 && guard++ < 512) { if (p.running < 0.5) { this.x = 1; break; } const excess = (this.x - 1) * T; this.agNext(p); T = this.agT(p); this.x = excess / T; } }
      return this.out = (this.v0 + (this.v1 - this.v0) * easeShape(Math.min(this.x, 1), p.ease)) * p.amp; }
    if (this.type === 'control') {
      if (p.running >= 0.5) { const up = p.value > this.s, tau = p.smooth * (up ? 1 + p.slant : 1 - p.slant); this.s = tau <= 1e-4 ? p.value : this.s + (p.value - this.s) * (1 - Math.exp(-dt / tau)); if (Math.abs(this.s - p.value) < 1e-12) this.s = p.value; }
      const D = Math.round(p.delay / dt); if (D < 1) return this.out = this.s;
      const N = 4096, old = this.buf[(this.w - Math.min(D, N - 1)) & (N - 1)]; this.buf[this.w & (N - 1)] = clamp(this.s + p.loop * old, -4, 4); this.w++; return this.out = clamp(old, -4, 4); }
    // peak
    const trig = p.trigger >= 0.5, rise = trig && !this.prevTrig; this.prevTrig = trig;
    if (p.running >= 0.5 && (rise || (p.infinite >= 0.5 && this.stage === 0))) { if (rise ? this.rng() < p.chance : true) { this.stage = 1; this.t = 0; this.reps = 0; this.from = this.out; } }
    const reps = Math.max(0, p.repeat | 0), segT = Math.max(p.infinite >= 0.5 ? 0.005 : 0, p.time / (reps + 1)), rT = segT * (1 + p.slant) / 2, fT = segT - rT;
    if (this.stage === 1) { if (this.t < p.delay) this.t += dt; else { this.stage = 2; this.t = 0; } }
    if (this.stage === 2) { this.t += dt; const x = rT <= 1e-4 ? 1 : Math.min(1, this.t / rT); this.out = this.from + (p.amp - this.from) * peakCurve(x, p.ease); if (x >= 1) { this.stage = (p.hold >= 0.5 && trig) ? 3 : 4; this.t = 0; } }
    else if (this.stage === 3) { this.out = p.amp; if (!trig) { this.stage = 4; this.t = 0; } }
    else if (this.stage === 4) { this.t += dt; const x = fT <= 1e-4 ? 1 : Math.min(1, this.t / fT); this.out = p.amp * (1 - peakCurve(x, p.ease)); if (x >= 1) { this.out = 0; this.reps++;
        if (this.reps <= reps) { this.stage = 1; this.t = 0; this.from = 0; }
        else if (p.infinite >= 0.5 && (p.hold < 0.5 || trig) && p.running >= 0.5) { this.stage = 1; this.t = 0; this.from = 0; this.reps = 0; }
        else this.stage = 0; } }
    return this.out; }
}

// ---------- engine ----------
const PROC = { band: Band, time: Time, pitch: Pitch, comb: Comb, gen: Gen, gain: Gain, play: Play, viz: Viz, space: Space, room: Room };
const BASSN = 1 << 16; // 1.36 s at 48 kHz: room for the latency of 32 Band modules
class Engine {
  constructor(sr) { this.sr = sr; this.C = 2; this.seed = 1; this.procs = []; this.mods = []; this.wires = []; this.byId = {}; this.mstate = {}; this.modOut = {}; this.lanes = []; for (let c = 0; c < 8; c++) this.lanes.push(new Float64Array(BLOCK));
    this.hpL = new LR4('hp'); this.hpR = new LR4('hp'); this.lpM = new LR4('lp'); this.bassBuf = new Float64Array(BASSN); this.bw = 0; this.lcCur = -1; this.lcOld = 0; this.lcX = 1; this.bassBlk = new Float64Array(BLOCK);
    this.limBuf = [new Float64Array(128), new Float64Array(128)]; this.lw = 0; this.limG = 1; this.msIn = 0; this.msOut = 0; this.matchG = 1; this.out = { guard: 1, xover: 120, limit: 1, gain: 0, pan: [] }; this.patch = null; this.gen = null; this.assignCache = {}; this.pobj = {}; }
  setPatch(pt) {
    if (pt.gen !== this.gen) { this.gen = pt.gen; this.dz = mulberry(0x5eed); this.byId = {}; this.mstate = {}; this.modOut = {}; this.bassBuf.fill(0); this.limBuf[0].fill(0); this.limBuf[1].fill(0); this.limG = 1; this.lcCur = -1; } // new patch: no state carries over
    this.patch = pt; this.C = pt.lanes; this.seed = pt.seed >>> 0; this.out = pt.out;
    this.hpL.set(pt.out.xover, this.sr); this.hpR.set(pt.out.xover, this.sr); this.lpM.set(pt.out.xover, this.sr);
    const old = this.byId; this.byId = {}; this.procs = []; this.assignCache = {};
    for (const s of pt.procs) { const sel = []; for (let c = 0; c < pt.lanes; c++) if (s.lanes === undefined || (s.lanes >> c) & 1) sel.push(c); if (!sel.length) sel.push(0);
      let p = old[s.id]; const key = pt.lanes + ':' + sel.join(',');
      const fresh = !p || p.type !== s.type || p.laneKey !== key || (p.spec.bypass && !s.bypass); // un-bypass starts clean: no stale buffers replay
      if (fresh) { const q = new PROC[s.type](this, s); if (p && p.type === 'play' && s.type === 'play') { q.rec = p.rec; q.len = p.len; } p = q; p.laneKey = key; }
      p.spec = s; p.sel = sel; p.Cs = sel.length; p.sub = sel.map(c => this.lanes[c]); p.prune(); if (p.prepare) p.prepare(); this.procs.push(p); this.byId[s.id] = p; }
    this.mods = pt.mods.map(m => Object.assign({}, m, { def: DEF[m.type] })); for (const m of this.mods) this.byId[m.id] = { spec: m, def: m.def, mod: true };
    this.wires = pt.wires.filter(w => this.byId[w.src] && this.byId[w.dst]);
    this.buildModGraph();
    const live = new Set(this.mods.map(m => m.id + ':' + m.type)); for (const k in this.mstate) if (!live.has(k)) delete this.mstate[k]; }
  instCount(target, key, unitScope) { const t = this.byId[target]; if (!t) return 0; if (t.mod) return this.modInst[target] || 1;
    const d = t.def; if (t.type === 'gain') return t.Cs; if (unitScope || (d.glob[key] && d.glob[key].inst)) return Math.max(1, t.spec.units.length); return 1; }
  buildModGraph() { const mods = this.mods, ids = mods.map(m => m.id), deps = {}; for (const id of ids) deps[id] = [];
    for (const w of this.wires) if (this.byId[w.dst].mod && this.byId[w.src].mod) deps[w.dst].push(w.src);
    const order = [], seen = {}, temp = {}; let cyc = false; const visit = id => { if (seen[id]) return; if (temp[id]) { cyc = true; return; } temp[id] = 1; for (const s of deps[id]) visit(s); temp[id] = 0; seen[id] = 1; order.push(id); };
    ids.forEach(visit); this.cyclic = cyc; this.modOrder = order;
    this.modInst = {}; for (let k = order.length - 1; k >= 0; k--) { const id = order[k]; let n = 0; for (const w of this.wires) if (w.src === id) { w.n = this.instCount(w.dst, w.key, w.unit); n += w.n; } this.modInst[id] = Math.max(1, n); }
    for (const w of this.wires) { if (!this.byId[w.src].mod) continue; w.n = this.instCount(w.dst, w.key, w.unit); if (!w.vals || w.vals.length !== w.n) w.vals = new Float64Array(w.n); }
    this.outW = {}; this.instKeys = {}; for (const id of ids) { let off = 0; this.outW[id] = []; const ks = this.instKeys[id] = [];
      for (const w of this.wires) if (w.src === id) { w.off = off; off += w.n; this.outW[id].push(w); const t = this.byId[w.dst], perUnit = !t.mod && t.type !== 'gain' && t.ukey && w.n === t.spec.units.length;
        for (let k = 0; k < w.n; k++) ks.push(w.dst + '|' + w.key + '|' + (w.unit ? 1 : 0) + '|' + (perUnit ? t.ukey(k) : k)); } } // instance state follows its destination unit, not its position
    this.inW = {}; for (const w of this.wires) { const k = w.dst + '|' + w.key + '|' + (w.unit ? 1 : 0); (this.inW[k] || (this.inW[k] = [])).push(w); } }
  assignOf(p, pairs) { const C = p.Cs, U = p.type === 'gain' ? C : p.spec.units.length, k = p.id + ':' + U + ':' + C + ':' + (pairs ? 1 : 0); return this.assignCache[k] || (this.assignCache[k] = assign(U, C, pairs && C % 2 === 0)); }
  // effective value: nominal + sum(depth * scale * m), clamped in normalized space, then mapped (booleans threshold at 0.5)
  modSum(id, key, unitScope, inst) { const ws = this.inW[id + '|' + key + '|' + unitScope]; if (!ws) return 0; let s = 0; for (const w of ws) s += w.depth * (w.vals[Math.min(inst, w.n - 1)] || 0) * (this.byId[w.src].def.bip ? 0.5 : 1); return s; }
  val(p, key, unit, inst) { const d = unit >= 0 ? p.def.unit[key] : p.def.glob[key]; if (!d) return 0;
    const us = unit >= 0 ? p.spec.units[unit] : null; let n = us ? us[key] : p.spec.g[key]; if (n === undefined) n = d.def;
    n = clamp(n + this.modSum(p.id, key, unit >= 0 ? 1 : 0, inst), 0, 1);
    let v = mapN(d, n); if (d.ninf && n <= 0) v = -Infinity; if (d.inf && n >= 0.98) v = Infinity; return v; }
  runMods() { const dt = BLOCK / this.sr;
    for (const id of this.modOrder) { const m = this.byId[id].spec, d = m.def, N = this.modInst[id], ows = this.outW[id]; if (!ows.length) continue;
      const poly = m.polyadic !== false, K = poly ? N : 1, sk = id + ':' + m.type; let st = this.mstate[sk];
      const ks = this.instKeys[id], sig = poly ? ks.join('#') : '1';
      if (!st || st.sig !== sig) { const prev = st ? st.byKey : {}, byKey = {}; st = []; for (let j = 0; j < K; j++) { const kk = poly ? ks[j] : 'mono'; const s0 = prev[kk] || new ModState(m.type, hash(this.seed, id, j)); byKey[kk] = s0; st.push(s0); } st.sig = sig; st.byKey = byKey; this.mstate[sk] = st; }
      let outs = this.modOut[sk]; if (!outs || outs.length !== N) outs = this.modOut[sk] = new Float64Array(N);
      const p = this.pobj[m.type] || (this.pobj[m.type] = {});
      for (let j = 0; j < K; j++) { for (const k in d.glob) { const dd = d.glob[k]; let n = m.g[k]; if (n === undefined) n = dd.def; p[k] = mapN(dd, clamp(n + this.modSum(id, k, 0, j), 0, 1)); } if (m.type === 'peak' && m.trig) p.trigger = 1; outs[j] = st[j].step(p, dt); }
      if (!poly) outs.fill(outs[0]);
      for (const w of ows) for (let k = 0; k < w.n; k++) w.vals[k] = outs[w.off + k]; } }
  latency() { let L = 0; for (const p of this.procs) if (!p.spec.bypass) L += p.latency; return L; }
  active() { return this.procs.some(p => !p.spec.bypass); }
  process(inL, inR, outL, outR) { const C = this.C, o = this.out, lanes = this.lanes;
    if (!this.patch || (!this.active() && !o.guard && !o.limit && !o.gain && !(o.peq && (o.peq.length || o.peqPre)) && !this.peqX)) { outL.set(inL); outR.set(inR); return; }
    this.runMods();
    const bass = this.bassBlk, Lc = Math.min(this.latency(), BASSN - BLOCK - 1);
    if (this.lcCur < 0) { this.lcCur = Lc; this.lcX = 1; } else if (Lc !== this.lcCur) { this.lcOld = this.lcCur; this.lcCur = Lc; this.lcX = 0; } // latency changed: crossfade the bass read point
    if (o.match) { let e = 0; for (let n = 0; n < BLOCK; n++) e += inL[n] * inL[n] + inR[n] * inR[n]; this.msIn += (e / BLOCK - this.msIn) * (1 - Math.exp(-BLOCK / (3 * this.sr))); if (this.msIn < 1e-30) this.msIn = 0; }
    // denormal guard: a silent input lets every filter's memory decay into subnormal numbers, which CPUs process many times slower.
    // While the input is digitally silent, a −400 dB seeded noise floor keeps all state normal; any real signal leaves the path untouched (bit-identical).
    let silent = true; for (let n = 0; n < BLOCK; n++) if (inL[n] !== 0 || inR[n] !== 0) { silent = false; break; } const dz = this.dz || (this.dz = mulberry(0x5eed));
    // each Room that covers every lane splits at its own frequency with an LR4 pair (LP + HP = allpass); the guarded bass gets the same allpass so the two still sum flat
    const aps = this.bassAP || (this.bassAP = []); let nap = 0; if (o.guard) for (const p of this.procs) if (p.type === 'room' && !p.spec.bypass && p.Cs === C) { const f = p.splitFreq(); let ap = aps[nap]; if (!ap) ap = aps[nap] = new Biquad(); if (ap.f !== f) { ap.set('ap', f, this.sr); ap.f = f; } nap++; }
    for (let n = 0; n < BLOCK; n++) { let l = inL[n], r = inR[n]; if (silent) { l = (dz() - 0.5) * 2e-20; r = (dz() - 0.5) * 2e-20; }
      if (o.guard) { const m = this.lpM.tick(0.5 * (l + r)), M = BASSN - 1; this.bassBuf[this.bw & M] = m; let b = this.bassBuf[(this.bw - this.lcCur) & M];
        if (this.lcX < 1) { b = this.lcX * b + (1 - this.lcX) * this.bassBuf[(this.bw - this.lcOld) & M]; this.lcX = Math.min(1, this.lcX + 1 / 2048); } for (let q = 0; q < nap; q++) b = aps[q].tick(b); bass[n] = b; this.bw++; l = this.hpL.tick(l); r = this.hpR.tick(r); }
      for (let c = 0; c < C; c++) lanes[c][n] = (c & 1) ? r : l; }
    for (const p of this.procs) { if (p.spec.bypass) continue;
      const zc = p.zc || (p.zc = new Int32Array(8)); // same floor for a lane silenced mid-chain (e.g. a Gain at −∞): at once if the lane has carried signal, else after 0.25 s (start-up latency gaps stay bit-identical)
      for (const c of p.sel) { const x = lanes[c]; let z = true; for (let n = 0; n < BLOCK; n++) if (x[n] !== 0) { z = false; break; } if (!z) { zc[c] = -1; continue; }
        if (zc[c] >= 0 && zc[c] < 1e6) zc[c]++; if (zc[c] < 0 || zc[c] > 0.25 * this.sr / BLOCK) for (let n = 0; n < BLOCK; n++) x[n] = (dz() - 0.5) * 2e-20; }
      p.process(p.Cs === C ? lanes : p.sub, p.Cs);
      if (p.Cs < C && p.latency > 0) { if (!p.pad) { p.pad = []; p.padW = 0; } const Lt = p.latency;
        for (let c = 0; c < C; c++) { if (p.sel.includes(c)) continue; const pb = p.pad[c] || (p.pad[c] = new Float64Array(4096)), x = lanes[c];
          for (let n = 0; n < BLOCK; n++) { const w = (p.padW + n) & 4095; pb[w] = x[n]; x[n] = pb[(w - Lt) & 4095]; } }
        p.padW = (p.padW + BLOCK) & 4095; } }
    // lane sum: averaged copies (K = pairs) by default; with out.sum, K follows the splitting Band's live mix and spread so the whole stays at unity,
    // and K glides (30 ms) instead of stepping. Settled at the default, the original path runs untouched (bit-identical).
    const Pp = C / 2; let Kt = Pp; if (o.sum) { const sb = this.splitBand(C); Kt = sb ? Pp * (1 - sb.m) + sb.m * (sb.r + sb.s * (Pp - sb.r)) : 1; }
    if (this.Kc === undefined || this.KcC !== C) { this.Kc = Kt; this.KcC = C; } const k0 = Pp / this.Kc; this.Kc += (Kt - this.Kc) * (1 - Math.exp(-BLOCK / (0.03 * this.sr))); if (Math.abs(this.Kc - Kt) < 1e-9 * Kt) this.Kc = Kt;
    const k1 = Pp / this.Kc, kfi = (k1 - k0) / BLOCK, kr = !(k0 === 1 && k1 === 1);
    const K = Pp, pan = o.pan || [], gl = this.gl || (this.gl = new Float64Array(8)), gr = this.gr || (this.gr = new Float64Array(8));
    for (let c = 0; c < C; c++) { const pp = clamp(pan[c] === undefined ? ((c & 1) ? 1 : -1) : pan[c], -1, 1), th = (pp + 1) * Math.PI / 4, lev = (o.lev && o.lev[c] !== undefined) ? o.lev[c] : 1; gl[c] = Math.cos(th) * lev / K; gr[c] = Math.sin(th) * lev / K; }
    // loudness match: compare 3 s mean-square of input and of the mix, move the gain slowly (2 s), never more than ±12 dB
    let mg0 = this.matchG, mgi = 0; if (o.match) { let e = 0; for (let n = 0; n < BLOCK; n++) { let l = 0, r = 0; for (let c = 0; c < C; c++) { const v = lanes[c][n]; l += gl[c] * v; r += gr[c] * v; } if (kr) { const kf = k0 + kfi * n; l *= kf; r *= kf; } if (o.guard) { l += bass[n]; r += bass[n]; } e += l * l + r * r; }
      this.msOut += (e / BLOCK - this.msOut) * (1 - Math.exp(-BLOCK / (3 * this.sr))); if (this.msOut < 1e-30) this.msOut = 0; const want = this.msOut > 1e-10 && this.msIn > 1e-10 ? clamp(Math.sqrt(this.msIn / this.msOut), 0.25, 4) : this.matchG;
      const next = this.matchG + (want - this.matchG) * (1 - Math.exp(-BLOCK / (2 * this.sr))); mgi = (next - this.matchG) / BLOCK; this.matchG = next; } else this.matchG = 1;
    // speaker correction (Speaker tune): parametric filters measured in the room, applied to the final left/right before the limiter, with their pre-gain;
    // switching it on or off crossfades over 50 ms. With no correction the path is untouched.
    // a new filter set (or headroom) crossfades from the old one over 50 ms; the comparison 'off' state keeps the headroom with no filters, so on/off compares tone, not level
    const act = !!(o.peq && (o.peq.length || o.peqPre)); if (o.peq !== this.peqRef || (o.peqPre || 0) !== this.peqPreRef) { this.peqRef = o.peq; this.peqPreRef = o.peqPre || 0;
      const mk = () => ({ F: o.peq.map(f => { const c = rbjFilter(f.type, f.f, f.q, f.g, this.sr); c.zl = [0, 0]; c.zr = [0, 0]; return c; }), G: dbToLin(o.peqPre || 0) });
      if (act) { if (this.peqCur && (this.peqX || 0) > 0) { this.peqOld = this.peqCur; this.peqXf = 0; } this.peqCur = mk(); } }
    const peqT = act ? 1 : 0; if (this.peqX === undefined) this.peqX = peqT; const px0 = this.peqX; if (px0 !== peqT) this.peqX = peqT > px0 ? Math.min(1, px0 + BLOCK / (0.05 * this.sr)) : Math.max(0, px0 - BLOCK / (0.05 * this.sr)); const px1 = this.peqX, pC = this.peqCur;
    const pO = this.peqOld, xf0 = this.peqXf === undefined ? 1 : this.peqXf, xf1 = pO ? Math.min(1, xf0 + BLOCK / (0.05 * this.sr)) : 1; this.peqXf = xf1; if (pO && xf1 >= 1) this.peqOld = null;
    const runPeq = (P, l, r) => { let cl = l * P.G, cr = r * P.G; for (let q = 0; q < P.F.length; q++) { const c = P.F[q], zl = c.zl, zr = c.zr; let y = c.b0 * cl + zl[0]; zl[0] = c.b1 * cl - c.a1 * y + zl[1]; zl[1] = c.b2 * cl - c.a2 * y; cl = y; y = c.b0 * cr + zr[0]; zr[0] = c.b1 * cr - c.a1 * y + zr[1]; zr[1] = c.b2 * cr - c.a2 * y; cr = y; } this.p2[0] = cl; this.p2[1] = cr; };
    if (!this.p2) this.p2 = new Float64Array(2);
    const og = dbToLin(o.gain || 0), LA = 64, ceil = 0.891, att = 1 - Math.exp(-4 / LA), rel = 1 - Math.exp(-1 / (0.08 * this.sr)), B0 = this.limBuf[0], B1 = this.limBuf[1];
    for (let n = 0; n < BLOCK; n++) { let l = 0, r = 0; for (let c = 0; c < C; c++) { const v = lanes[c][n]; l += gl[c] * v; r += gr[c] * v; } if (kr) { const kf = k0 + kfi * n; l *= kf; r *= kf; }
      if (o.guard) { l += bass[n]; r += bass[n]; } const mg = o.match ? mg0 + mgi * n : 1; l *= og * mg; r *= og * mg;
      if ((px0 > 0 || px1 > 0) && pC) { runPeq(pC, l, r); let cl = this.p2[0], cr = this.p2[1];
        if (pO) { runPeq(pO, l, r); const y = xf0 + (xf1 - xf0) * (n + 1) / BLOCK; cl = this.p2[0] + (cl - this.p2[0]) * y; cr = this.p2[1] + (cr - this.p2[1]) * y; }
        const x = px0 + (px1 - px0) * (n + 1) / BLOCK; l = l + (cl - l) * x; r = r + (cr - r) * x; }
      if (o.limit) { // 64-sample lookahead: gain settles within the lookahead, no instant steps; final clamp guarantees the ceiling
        B0[this.lw & 127] = l; B1[this.lw & 127] = r; let pk = 0; for (let k = 0; k < LA; k++) { const i = (this.lw - k) & 127, a = Math.max(Math.abs(B0[i]), Math.abs(B1[i])); if (a > pk) pk = a; }
        const tgt = pk > ceil ? ceil / pk : 1; this.limG += (tgt - this.limG) * (tgt < this.limG ? att : rel);
        l = clamp(B0[(this.lw - LA) & 127] * this.limG, -ceil, ceil); r = clamp(B1[(this.lw - LA) & 127] * this.limG, -ceil, ceil); this.lw++; }
      outL[n] = l; outR[n] = r; } }
  // the Band that splits bands across lane pairs (pairs mode, on all lanes, unit count dividing the pairs): its live mix, mean spread, copies per unit
  splitBand(C) { const Pp = C / 2; if (C < 4) return null; for (const p of this.procs) { if (p.type !== 'band' || p.spec.bypass || !p.spec.flags || !p.spec.flags.pairs || p.Cs !== C) continue;
      const U = p.spec.units.length; if (U < 2 || Pp % U) continue; let s = 0; for (let i = 0; i < U; i++) s += clamp(p.g('spread', i), 0, 1); return { m: clamp(p.g('mix'), 0, 1), s: s / U, r: Pp / U }; } return null; }
  modDisplay() { const o = {}; for (const w of this.wires) if (this.byId[w.src] && this.byId[w.src].mod) o[w.id] = Array.from(w.vals.slice(0, 16)); return o; }
}

const API = { PeakEQ, Engine, DEF, mapN, unmapV, assign, BLOCK, softLimit, lagrange, hash, mulberry, ModState, easeShape, FFT };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.AtelierDSP = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
