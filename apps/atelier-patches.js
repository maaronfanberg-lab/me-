// ATELIER (Iris build) — patch builders and factory patches. Shared by atelier.html and the offline audit.
// Uses the global S (current state) like the UI does.
'use strict';
var D = (typeof window !== 'undefined' && window.AtelierDSP) || (typeof require !== 'undefined' ? require('./atelier-dsp.js') : globalThis.AtelierDSP), DEF = D.DEF;
const newGen = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function freshState() { return { patch: { lanes: 2, seed: (Math.random() * 1e9) | 0, gen: newGen(), out: { guard: 1, xover: 120, limit: 1, gain: 0, pan: [], lev: [] }, procs: [], mods: [], wires: [] }, snaps: {}, locks: {}, morph: 2, ramt: 0.3, sel: {}, collapsed: {}, nid: 1, uid: 1 }; }
function nid(p) { return p + (S.nid++); }
function defaults(type) { const d = DEF[type], g = {}; for (const k in d.glob) g[k] = d.glob[k].def; return g; }
function unitDefaults(type) { const d = DEF[type], u = { uid: S.uid++ }; for (const k in d.unit) u[k] = d.unit[k].def; return u; }
function newProc(type, units) { return { id: nid(type[0]), type, bypass: false, g: defaults(type), units: units || [], flags: { pairs: 1 }, lanes: 255 }; }
function newMod(type) { return { id: nid('m'), type, g: defaults(type), polyadic: true }; }
// ---------------- factory patches ----------------
const U = (type, o) => Object.assign(unitDefaults(type), o);
const nv = (type, key, v, unit) => D.unmapV(unit ? DEF[type].unit[key] : DEF[type].glob[key], v);
function base(lanes) { const s = freshState(); s.patch.lanes = lanes; s.patch.seed = 20261209; return s; }
const FACTORY = {
  'Bass-safe space (4 lanes)': () => { S = base(4); const p = S.patch;
    const b = newProc('band', [U('band', { pitch: nv('band', 'pitch', 440, 1), width: nv('band', 'width', 2 * 12 * Math.log2(1800 / 440), 1) }), U('band', { pitch: nv('band', 'pitch', 20000, 1), width: nv('band', 'width', 2 * 12 * Math.log2(20000 / 1800), 1) })]); b.g.slope = nv('band', 'slope', 4);
    b.units[0].width = nv('band', 'width', 2 * 12 * Math.log2(1800 / 20) , 1); b.units[0].pitch = nv('band', 'pitch', 20, 1);
    const t = newProc('time', [0.31, 0.83, 9.7, 14.3].map(ms => U('time', { delay: nv('time', 'delay', ms, 1), gain: nv('time', 'gain', 0, 1) }))); t.g.mix = 1; t.g.fade = 0;
    const ag = newMod('agitation'); ag.g.freq = nv('agitation', 'freq', 0.08); ag.g.amp = 0.06; const v = newProc('viz');
    p.procs.push(b, t, v); p.mods.push(ag); p.wires.push({ id: nid('w'), src: ag.id, dst: t.id, key: 'delay', unit: true, depth: 0.5 }); p.out.sum = 1; return S; },
  'Granular air on highs (4 lanes)': () => { S = base(4); const p = S.patch;
    const b = newProc('band', [U('band', { pitch: nv('band', 'pitch', 20, 1), width: nv('band', 'width', 2 * 12 * Math.log2(3000 / 20), 1) }), U('band', { pitch: nv('band', 'pitch', 20000, 1), width: nv('band', 'width', 2 * 12 * Math.log2(20000 / 3000), 1) })]); b.g.slope = nv('band', 'slope', 5);
    const pt = newProc('pitch', [[140, 0, 0], [155, 0, 0], [260, 12, -9], [280, 12, -9]].map(([d, st, g]) => U('pitch', { delay: nv('pitch', 'delay', d, 1), pitch: nv('pitch', 'pitch', st, 1), gain: nv('pitch', 'gain', g, 1) }))); // a unison and an octave voice on each side
    pt.lanes = 0b1100; pt.g.gain = nv('pitch', 'gain', 5.5); pt.g.feedback = 0.55; pt.g.window = nv('pitch', 'window', 90); pt.g.detect = 0.25; pt.g.rotate = 0.6; pt.g.mix = 0.45;
    const t = newProc('time', [U('time', { delay: nv('time', 'delay', 0.001, 1) }), U('time', { delay: nv('time', 'delay', 0.6, 1) })]); t.lanes = 0b0011; t.g.mix = 1; t.g.fade = 0; t.units.forEach(u => u.gain = nv('time', 'gain', 0, 1));
    const ag = newMod('agitation'); ag.g.freq = nv('agitation', 'freq', 0.15); ag.g.amp = 0.2;
    p.procs.push(b, t, pt, newProc('viz')); p.mods.push(ag); p.wires.push({ id: nid('w'), src: ag.id, dst: pt.id, key: 'delay', unit: true, depth: 0.4 }); p.out.sum = 1; p.out.xover = 150; return S; }, // 150 Hz: the 0.6 ms low-lane delay's L−R stays out of the bass
  'Resonant halo': () => { S = base(2); const p = S.patch;
    const c = newProc('comb', [110, 165, 220, 277.18].map(f => U('comb', { pitch: nv('comb', 'pitch', f, 1), decay: nv('comb', 'decay', 4, 1), gain: nv('comb', 'gain', -18, 1) }))); c.g.damp = 0.4; c.g.warp = 0.12; c.g.mix = 0.25; c.g.spread = 1;
    const ag = newMod('agitation'); ag.g.freq = nv('agitation', 'freq', 0.05); ag.g.amp = 0.03;
    p.procs.push(c, newProc('viz')); p.mods.push(ag); p.wires.push({ id: nid('w'), src: ag.id, dst: c.id, key: 'transpose', unit: false, depth: 1 }); return S; },
  'Precedence lab (0.001 ms steps)': () => { S = base(2); const p = S.patch;
    const t = newProc('time', [U('time', { delay: nv('time', 'delay', 0.001, 1), gain: nv('time', 'gain', 0, 1) }), U('time', { delay: nv('time', 'delay', 0.5, 1), gain: nv('time', 'gain', 0, 1) })]); t.g.mix = 1; t.g.fade = 0;
    p.procs.push(t, newProc('viz')); return S; },
  'Kick from Peak + Gen (no input needed)': () => { S = base(2); const p = S.patch;
    const g = newProc('gen', [U('gen', { pitch: nv('gen', 'pitch', 50, 1), gain: 0 })]); g.g.mix = 1; g.g.duck = 0.5; g.g.gain = nv('gen', 'gain', -6); g.g.ratio = nv('gen', 'ratio', 1);
    const pa = newMod('peak'), pp = newMod('peak'); for (const m of [pa, pp]) { m.g.trigger = 0; m.g.infinite = 1; m.g.slant = 0; m.g.ease = 1; m.g.time = nv('peak', 'time', 0.5); } pp.g.time = nv('peak', 'time', 0.5); pp.g.amp = 0.4; pp.g.ease = 0.75;
    p.procs.push(g); g.g.duck = nv('gen', 'duck', 0); p.mods.push(pa, pp);
    p.wires.push({ id: nid('w'), src: pa.id, dst: g.id, key: 'gain', unit: true, depth: 0.8 }, { id: nid('w'), src: pp.id, dst: g.id, key: 'ratio', unit: false, depth: 0.5 }); return S; },
  'Evolving drone (multiscale agitation)': () => { S = base(4); const p = S.patch;
    const g = newProc('gen', [55, 82.5, 110, 165, 220, 330].map(f => U('gen', { pitch: nv('gen', 'pitch', f, 1), gain: nv('gen', 'gain', -12, 1) }))); g.g.mix = 1; g.g.duck = nv('gen', 'duck', 0); g.g.triG = 0.4; g.g.sineT = 0.2;
    const c = newProc('comb', [U('comb', { pitch: nv('comb', 'pitch', 55, 1), decay: nv('comb', 'decay', 6, 1), gain: nv('comb', 'gain', -20, 1) })]); c.g.mix = 0.3; c.g.spread = 1;
    const slow = newMod('agitation'), mid = newMod('agitation'), fast = newMod('agitation');
    slow.g.freq = nv('agitation', 'freq', 0.1); slow.g.amp = 0.6; mid.g.freq = nv('agitation', 'freq', 1); mid.g.amp = 0.3; fast.g.freq = nv('agitation', 'freq', 10); fast.g.amp = 0.05;
    p.procs.push(g, c, newProc('viz')); p.mods.push(slow, mid, fast);
    for (const m of [slow, mid, fast]) p.wires.push({ id: nid('w'), src: m.id, dst: g.id, key: 'sineT', unit: false, depth: 0.6 }, { id: nid('w'), src: m.id, dst: g.id, key: 'gain', unit: true, depth: 0.25 }); return S; },
  'Wide air, mono-safe (Space)': () => { S = base(2); const p = S.patch;
    const sp = newProc('space'); sp.g.midW = nv('space', 'midW', 1.15); sp.g.highW = nv('space', 'highW', 1.35); sp.g.midD = 0.25; sp.g.highD = 0.55; sp.g.motion = 0.35;
    p.procs.push(sp, newProc('viz')); return S; },
  'Whole picture: bass kept, wide mids, air overhead (8 lanes)': () => { S = base(8); const p = S.patch; const bw = (lo, hi) => U('band', { pitch: nv('band', 'pitch', Math.sqrt(lo * hi), 1), width: nv('band', 'width', 12 * Math.log2(hi / lo), 1) });
    const b = newProc('band', [bw(20, 300), bw(300, 2000), bw(2000, 7000), bw(7000, 20000)]); b.g.slope = nv('band', 'slope', 4); // four bands, one per lane pair
    const sp = newProc('space'); sp.lanes = 0b00111100; sp.g.midW = nv('space', 'midW', 1.45); sp.g.highW = nv('space', 'highW', 1.25); sp.g.midD = 0.3; sp.g.highD = 0.35; sp.g.motion = 0.3; // mids: wide and gently diffuse
    const pt = newProc('pitch', [[120, 0, 0], [135, 0, 0], [230, 12, -10], [250, 12, -10]].map(([d, st, g]) => U('pitch', { delay: nv('pitch', 'delay', d, 1), pitch: nv('pitch', 'pitch', st, 1), gain: nv('pitch', 'gain', g, 1) }))); // units alternate lanes: a unison and an octave voice on each side
    pt.lanes = 0b11000000; pt.g.gain = nv('pitch', 'gain', 4.5); pt.g.feedback = 0.45; pt.g.window = nv('pitch', 'window', 90); pt.g.detect = 0.25; pt.g.rotate = 0.6; pt.g.mix = 0.5; // highs: granular shimmer (wet level set so the top octave stays full: interpolated grains lose some top end)
    const g = newProc('gain'); g.lanes = 0b11000000; g.g.height = nv('gain', 'height', 0.6); // ... lifted overhead
    const ag = newMod('agitation'); ag.g.freq = nv('agitation', 'freq', 0.05); ag.g.amp = 0.3;
    p.procs.push(b, sp, pt, g, newProc('viz')); p.mods.push(ag); p.wires.push({ id: nid('w'), src: ag.id, dst: pt.id, key: 'delay', unit: true, depth: 0.3 }, { id: nid('w'), src: ag.id, dst: sp.id, key: 'motion', unit: false, depth: 0.3 });
    p.out.sum = 1; S.evolve = { amount: 0.15, tau: 300, home: {} }; return S; },
  'Overhead shimmer (4 lanes)': () => { S = base(4); const p = S.patch; const bw = (lo, hi) => U('band', { pitch: nv('band', 'pitch', Math.sqrt(lo * hi), 1), width: nv('band', 'width', 12 * Math.log2(hi / lo), 1) });
    const b = newProc('band', [bw(20, 5000), bw(5000, 20000)]); b.g.slope = nv('band', 'slope', 4);
    const g = newProc('gain'); g.lanes = 0b1100; g.g.height = nv('gain', 'height', 0.8);
    const sp = newProc('space'); sp.g.highW = nv('space', 'highW', 1.3); sp.g.highD = 0.5; sp.g.motion = 0.2;
    p.procs.push(b, g, sp, newProc('viz')); p.out.sum = 1; return S; },
  'Height drift (works on one speaker)': () => { S = base(2); const p = S.patch; const g = newProc('gain'), a = newMod('agitation');
    a.g.freq = nv('agitation', 'freq', 0.05); a.g.cyclic = 1; a.g.amp = 1; a.polyadic = false; p.procs.push(g, newProc('viz')); p.mods.push(a);
    p.wires.push({ id: nid('w'), src: a.id, dst: g.id, key: 'height', unit: false, depth: 0.9 }); return S; },
  'Headphones: out of your head (Room)': () => { S = base(2); const p = S.patch; const r = newProc('room'); p.procs.push(r, newProc('viz')); return S; },
  'Clean start (Viz only)': () => { S = base(2); S.patch.procs.push(newProc('viz')); return S; },
};

// ---------- Evolve: every unlocked control drifts around its home value (Ornstein–Uhlenbeck, exact discretisation) ----------
// x' = home + (x - home)·e^(-dt/tau) + sigma·sqrt(1 - e^(-2dt/tau))·z, z ~ N(0,1) from a seeded generator.
// Stationary spread = sigma, correlation time = tau, independent of the update rate.
// Each control walks inside its safe range [lo, hi]: never onto an 'infinite' or 'off' special value, feedback never above max(0.85, home).
// Near an edge the spread narrows to a third of the distance to it, so the walk stays symmetric about home (no wall pushing the mean inward);
// a control sitting at an edge (dry, off, fully wet) therefore stays exactly where it is.
const EVOLVE_SKIP = { snap: 1, running: 1, trigger: 1 }, EVOLVE_CAP = { feedback: 0.85 }, EVOLVE_HOLD_NEUTRAL = { height: 1 }; // Height left at level stays level (exact bypass); once moved, it drifts
function evolveTargets(st, isLocked) { const out = [];
  for (const p of st.patch.procs) { if (p.bypass || p.type === 'viz') continue; const d = DEF[p.type];
    for (const k in d.glob) { const q = d.glob[k]; if (EVOLVE_SKIP[k] || q.map === 'bool' || q.map === 'int' || isLocked(p, k, 'g') || (EVOLVE_HOLD_NEUTRAL[k] && (p.g[k] ?? q.def) === q.def)) continue; out.push({ o: p, k, unit: -1, d: q }); }
    p.units.forEach((u, i) => { for (const k in d.unit) { const q = d.unit[k]; if (q.map === 'bool' || q.map === 'int' || isLocked(p, k, 'u')) continue; out.push({ o: p, k, unit: i, d: q }); } }); }
  for (const m of st.patch.mods) { const d = DEF[m.type]; for (const k in d.glob) { const q = d.glob[k]; if (EVOLVE_SKIP[k] || q.map === 'bool' || q.map === 'int' || isLocked(m, k, 'g')) continue; out.push({ o: m, k, unit: -1, d: q }); } }
  return out; }
function evolveBounds(t, home) { const q = t.d || (t.unit >= 0 ? DEF[t.o.type].unit[t.k] : DEF[t.o.type].glob[t.k]); let lo = (q.ninf || q.map === 'db') ? 0.002 : 0, hi = q.inf ? 0.97 : 1;
  if (EVOLVE_CAP[t.k] !== undefined) hi = Math.min(hi, Math.max(EVOLVE_CAP[t.k], home)); return [lo, hi]; }
function evolveKey(t) { return t.o.id + '|' + t.k + '|' + (t.unit >= 0 ? (t.o.units[t.unit].uid ?? t.unit) : 'g'); }
function evolveGet(t) { const d = t.unit >= 0 ? DEF[t.o.type].unit[t.k] : DEF[t.o.type].glob[t.k]; const v = t.unit >= 0 ? t.o.units[t.unit][t.k] : t.o.g[t.k]; return v === undefined ? d.def : v; }
function gaussPair(rng) { let u = 0; while (u <= 1e-12) u = rng(); const v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function evolveStep(x, home, dt, tau, sigma, z, lo = 0, hi = 1) { if (!(home > lo && home < hi)) return home; // at or beyond an edge: hold home exactly
  const s = Math.min(sigma, (home - lo) / 3, (hi - home) / 3), a = Math.exp(-dt / tau); if (!(x >= lo && x <= hi)) x = home;
  const y = home + (x - home) * a + s * Math.sqrt(1 - a * a) * z; return Math.min(hi, Math.max(lo, y)); }

if (typeof module !== 'undefined' && module.exports) module.exports = { evolveTargets, evolveBounds, evolveKey, evolveGet, evolveStep, gaussPair, EVOLVE_CAP, FACTORY, freshState, newProc, newMod, unitDefaults, newGen, setS: v => { globalThis.S = v; }, getS: () => globalThis.S };
