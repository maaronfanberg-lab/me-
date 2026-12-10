// Atelier endurance soak: every factory patch runs for minutes of simulated playback while every control drifts hard
// (Evolve at Amount 100 %, 10 s time scale), units are added and removed, processors bypassed and restored, and Peak fires.
// The last 30 s are silence (denormal / runaway check). Run: node --expose-gc apps/atelier-soak.js [seconds]
'use strict';
const D = require(process.argv[3] || './atelier-dsp.js'); /* optional: path to another engine build, to show the checks fail on it */ globalThis.S = null; const P = require('./atelier-patches.js');
const SR = 48000, B = D.BLOCK, SEC = +(process.argv[2] || 240), SIL = 30, OUT = [];
const log = (...a) => console.log(...a);

// 16 s loop of a deterministic stereo "song" (kick, bass, chords, hats)
function song(sec) { const N = Math.floor(sec * SR / B) * B, L = new Float32Array(N), R = new Float32Array(N), r = D.mulberry(7); let bph = 0, lp = 0, hx = 0, hy = 0; const ph = new Float64Array(6), bn = [41.2, 55, 49, 61.7], ch = [[220, 277.2, 329.6], [196, 246.9, 293.7]];
  for (let i = 0; i < N; i++) { const t = i / SR, bf = (t * 2) % 1, kick = Math.sin(2 * Math.PI * (25 * bf / 2 + 1.8 * (1 - Math.exp(-bf / 0.06)))) * Math.exp(-bf / 0.36) * 0.55;
    bph = (bph + bn[Math.floor(t * 2) % 4] / SR) % 1; lp += 0.02 * (2 * bph - 1 - lp); const c = ch[Math.floor(t / 2) % 2]; let cl = 0, cr = 0;
    for (let k = 0; k < 3; k++) { ph[k] = (ph[k] + c[k] * 1.003 / SR) % 1; ph[k + 3] = (ph[k + 3] + c[k] * 0.997 / SR) % 1; cl += 2 * ph[k] - 1; cr += 2 * ph[k + 3] - 1; }
    const w = r() * 2 - 1; hy = 0.9 * (hy + w - hx); hx = w; const hat = hy * Math.exp(-((t * 4) % 1) / 0.03) * 0.12;
    L[i] = kick + lp * 0.35 + cl * 0.03 + hat * 0.7; R[i] = kick + lp * 0.35 + cr * 0.03 + hat * 1.3; } return { L, R }; }

function subnormals(o, seen = new Set()) { if (o === null || typeof o !== 'object' || seen.has(o)) return 0; seen.add(o); let n = 0;
  if (o instanceof Float64Array || o instanceof Float32Array) { const lim = o instanceof Float64Array ? 2.2250738585072014e-308 : 1.1754943508222875e-38; for (const v of o) if (v !== 0 && Math.abs(v) < lim) n++; return n; }
  if (ArrayBuffer.isView(o)) return 0; if (o instanceof Map) { for (const v of o.values()) n += subnormals(v, seen); return n; }
  for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'number') { if (v !== 0 && Math.abs(v) < 2.2250738585072014e-308) n++; } else if (k !== 'eng' && k !== 'patch' && k !== 'spec') n += subnormals(v, seen); } return n; }
function soak(name) {
  globalThis.S = { nid: 1, uid: 1000 }; const st = P.FACTORY[name](), patch = st.patch; patch.gen = 'soak'; const e = new D.Engine(SR); e.setPatch(JSON.parse(JSON.stringify(patch)));
  const loop = song(16), N = loop.L.length, rng = D.mulberry(D.hash(11, name)), z = () => P.gaussPair(rng);
  const bl = new Float32Array(B), br = new Float32Array(B), ol = new Float32Array(B), or = new Float32Array(B), blocks = Math.floor(SEC * SR / B), silFrom = Math.floor((SEC - SIL) * SR / B), perMin = Math.round(60 * SR / B);
  const mins = []; let cur = null, bad = 0, peak = 0, events = 0; if (global.gc) global.gc(); const heap0 = process.memoryUsage().heapUsed; const evHome = {};
  const stepEvery = Math.round(0.1 * SR / B), evtEvery = Math.round(20 * SR / B);
  for (let b = 0, pos = 0; b < blocks; b++) {
    if (b % perMin === 0 || b === silFrom) { cur = { t: [], max: 0, s: 0, s2: 0, n: 0, sil: b >= silFrom }; mins.push(cur); }
    // Evolve-style drift on the engine's live spec (what setMany does), Amount 100 %, tau 10 s
    if (b % stepEvery === 0) { const live = { patch: e.patch }; for (const t of P.evolveTargets(live, () => false)) { const k = P.evolveKey(t); if (evHome[k] === undefined) evHome[k] = P.evolveGet(t); const [lo, hi] = P.evolveBounds(t, evHome[k]);
        const y = P.evolveStep(P.evolveGet(t), evHome[k], 0.1, 10, 0.2, z(), lo, hi); if (t.unit >= 0) t.o.units[t.unit][t.k] = y; else t.o.g[t.k] = y; } }
    // structural events every 20 s: add/remove a unit, bypass/restore a processor, fire Peak
    if (b > 0 && b < silFrom && b % evtEvery === 0) { /* no structural changes during the closing silence: it is compared with the last music minute */ events++; const pt = JSON.parse(JSON.stringify(e.patch)); const procs = pt.procs.filter(p => p.type !== 'viz');
      if (procs.length) { const p = procs[Math.floor(rng() * procs.length)], d = D.DEF[p.type], kind = events % 3;
        if (kind === 0 && p.units && d.unit && Object.keys(d.unit).length && p.units.length < (d.max || 16)) { const u = { uid: 5000 + events }; for (const k in d.unit) u[k] = rng(); p.units.push(u); }
        else if (kind === 1 && p.units && p.units.length > 1) p.units.splice(Math.floor(rng() * p.units.length), 1);
        else p.bypass = !p.bypass; }
      for (const m of pt.mods) if (m.type === 'peak') m.trig = !m.trig; e.setPatch(pt); }
    if (b < silFrom) { bl.set(loop.L.subarray(pos, pos + B)); br.set(loop.R.subarray(pos, pos + B)); pos = (pos + B) % N; } else { bl.fill(0); br.fill(0); }
    const t0 = process.hrtime.bigint(); e.process(bl, br, ol, or); cur.t.push(Number(process.hrtime.bigint() - t0) / 1e6);
    for (let n = 0; n < B; n++) { const a = ol[n], c = or[n]; if (!Number.isFinite(a) || !Number.isFinite(c)) { bad++; continue; } const m = Math.max(Math.abs(a), Math.abs(c)); if (m > cur.max) cur.max = m; cur.s += a + c; cur.s2 += a * a + c * c; cur.n += 2; } }
  if (global.gc) global.gc(); const heap1 = process.memoryUsage().heapUsed;
  const rows = mins.map(m => { const s = m.t.slice().sort((a, b) => a - b); return { sil: m.sil, max: m.max, dc: m.s / Math.max(1, m.n), rms: Math.sqrt(m.s2 / Math.max(1, m.n)), p99: s[Math.floor(s.length * 0.99)] || 0, mean: s.reduce((a, b) => a + b, 0) / Math.max(1, s.length) }; });
  for (const r of rows) peak = Math.max(peak, r.max);
  const music = rows.filter(r => !r.sil), first = music[0], last = music[music.length - 1], sil = rows.find(r => r.sil), budget = B / SR * 1000;
  const steady = music.length > 1 ? music.slice(1).map(r => r.mean).sort((a, b) => a - b)[Math.floor((music.length - 1) / 2)] : first.mean; // median after the warm-up minute
  const sub = subnormals(e);
  const ceiling = patch.out.limit ? Math.pow(10, -1 / 20) + 1e-6 : 4;
  const checks = { finite: bad === 0, ceiling: peak <= ceiling, dc: rows.every(r => Math.abs(r.dc) < 0.01), cpuStable: music.length > 1 ? last.mean <= steady * 2 + 0.02 : true, silenceCpu: sil.mean <= last.mean * 2 + 0.02, /* vs the last music minute (same patch state). Shared-machine timing wanders ±30 %; denormal slowdowns are 4–13×. The exact check is the subnormal scan. */ subnormals: sub === 0, heap: (heap1 - heap0) < 20e6 };
  const pass = Object.values(checks).every(Boolean);
  const row = { name, seconds: SEC, events, nonFinite: bad, peak: +peak.toFixed(4), worstDc: +Math.max(...rows.map(r => Math.abs(r.dc))).toExponential(2), cpuFirstMs: +first.mean.toFixed(3), cpuLastMs: +last.mean.toFixed(3), cpuSilenceMs: +sil.mean.toFixed(3), cpuSteadyMs: +steady.toFixed(3), subnormals: sub, cpuStableCheck: music.length > 1 ? 'measured' : 'n/a (one music minute)', p99WorstMs: +Math.max(...rows.map(r => r.p99)).toFixed(3), budgetMs: +budget.toFixed(3), heapGrowthMB: +((heap1 - heap0) / 1e6).toFixed(2), checks, pass };
  OUT.push(row); log(`${pass ? 'PASS' : 'FAIL'} ${name}: ${SEC}s, ${events} structural events, non-finite ${bad}, peak ${row.peak}, worst DC ${row.worstDc}, block ms first/steady/last/silence ${row.cpuFirstMs}/${row.cpuSteadyMs}/${row.cpuLastMs}/${row.cpuSilenceMs}, subnormals ${sub}, heap +${row.heapGrowthMB} MB` + (pass ? '' : '  FAILED: ' + Object.keys(checks).filter(k => !checks[k]).join(', ')));
}
for (const name of Object.keys(P.FACTORY)) soak(name);
require('fs').writeFileSync(__dirname + '/atelier-soak-results.json', JSON.stringify(OUT, null, 1));
const f = OUT.filter(r => !r.pass).length; log(`\nSOAK DONE: ${OUT.length - f}/${OUT.length} patches pass`); process.exitCode = f ? 1 : 0;
