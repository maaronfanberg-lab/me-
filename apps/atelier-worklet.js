// ATELIER (Iris build) — AudioWorklet wrapper around atelier-dsp.js (loaded first via addModule).
class AtelierProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.eng = new globalThis.AtelierDSP.Engine(sampleRate);
    this.tick = 0; this.zero = new Float32Array(128); this.busy = 0; this.load = 0; this.peakLoad = 0; this.win = 0;
    this.port.onmessage = e => {
      const m = e.data, eng = this.eng;
      if (m.t === 'patch') eng.setPatch(m.patch);
      else if (m.t === 'set' && eng.patch) {
        const o = eng.byId[m.id]; if (!o) return;
        if (!Number.isFinite(m.n) || !o.def) return; const spec = o.spec; if (m.unit >= 0) { if (spec.units && spec.units[m.unit]) spec.units[m.unit][m.key] = m.n; } else spec.g[m.key] = m.n;
      }
      else if (m.t === 'setMany' && eng.patch) { for (const [id, key, unit, n] of m.items) { const o = eng.byId[id]; if (!o || !o.def || !Number.isFinite(n)) continue; const spec = o.spec; if (unit >= 0) { if (spec.units && spec.units[unit]) spec.units[unit][key] = n; } else spec.g[key] = n; } }
      else if (m.t === 'outKeys') this.port.postMessage({ t: 'outKeys', keys: Object.keys(eng.out), peq: eng.out.peq ? eng.out.peq.length : -1, pre: eng.out.peqPre });
      else if (m.t === 'out' && eng.patch) { Object.assign(eng.out, m.out); if (!('peq' in m.out)) { delete eng.out.peq; delete eng.out.peqPre; } /* Object.assign never removes a key: a correction switched off must go */ if (m.out.xover) { eng.hpL.set(m.out.xover, sampleRate); eng.hpR.set(m.out.xover, sampleRate); eng.lpM.set(m.out.xover, sampleRate); } }
      else if (m.t === 'trig') { const o = eng.byId[m.id]; if (o && o.spec) o.spec.trig = m.down; }
      else if (m.t === 'rec') { const p = eng.byId[m.id]; if (p && p.setRec) p.setRec(m.on); }
      else if (m.t === 'scope') { const p = eng.byId[m.id]; if (p && p.scope) { const t0 = Date.now(), r = p.scope(m); this.busy += Date.now() - t0; // scope work counts toward the load meter
        if (r === p.sentScope) return; p.sentScope = r; this.port.postMessage(r, r.lanes.flatMap(l => l ? (l.raw ? [l.raw.buffer] : [l.mn.buffer, l.mx.buffer]) : [])); } }
      else if (m.t === 'load') { const p = eng.byId[m.id]; if (p && p.load) p.load(m.L, m.R); }
      else if (m.t === 'recOut') { if (m.on) { this.rec = { L: new Float32Array(8192), R: new Float32Array(8192), n: 0 }; this.recFrames = 0; this.recMax = m.max || sampleRate * 180; } else { this.flushRec(true); this.rec = null; } }
      else if (m.t === 'clear') { const p = eng.byId[m.id]; if (p) { if (p.L) for (const L of p.L) if (L.buf) L.buf.fill(0); if (p.sh) for (const S of p.sh) S.bufs.forEach(b => b && b.fill(0)); if (p.st) for (const row of p.st) row.forEach(S => S && S.buf.fill(0)); } }
    };
  }
  flushRec(last) { const r = this.rec; if (!r) return; const L = r.L.slice(0, r.n), R = r.R.slice(0, r.n); this.port.postMessage({ t: 'recChunk', L, R, last: !!last }, [L.buffer, R.buffer]); r.n = 0; }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    const L = inp && inp[0] ? inp[0] : this.zero, R = inp && inp[1] ? inp[1] : L;
    // on-device DSP load: Date.now() has 1 ms steps, but summed over many blocks its expected value equals real time spent
    const t0 = Date.now(); this.eng.process(L, R, out[0], out[1] || out[0]); this.busy += Date.now() - t0; this.win++;
    if (this.win >= 375) { const l = this.busy / (this.win * 128 / sampleRate * 1000); this.load = l; this.peakLoad = Math.max(this.peakLoad * 0.9, l); this.busy = 0; this.win = 0; }
    if (this.rec) { const r = this.rec, o0 = out[0], o1 = out[1] || out[0]; r.L.set(o0, r.n); r.R.set(o1, r.n); r.n += 128; this.recFrames += 128; if (r.n >= 8192) this.flushRec(false); if (this.recFrames >= this.recMax) { this.flushRec(true); this.rec = null; this.port.postMessage({ t: 'recFull' }); } }
    if (++this.tick % 24 === 0) { // ~15 Hz telemetry
      const eng = this.eng, viz = {}; for (const p of eng.procs) if (p.type === 'viz' && !p.spec.bypass) viz[p.id] = p.report();
      const play = {}; for (const p of eng.procs) if (p.type === 'play') play[p.id] = { len: p.len / sampleRate, rec: p.recording };
      const snaps = {}; for (const p of eng.procs) if (p.def.glob.snap) snaps[p.id] = eng.val(p, 'snap', -1, 0);
      let pk = 0; for (let n = 0; n < 128; n++) pk = Math.max(pk, Math.abs(out[0][n]), Math.abs((out[1] || out[0])[n]));
      this.port.postMessage({ t: 'tele', viz, play, mods: eng.modDisplay(), lat: eng.latency(), pk, cyc: eng.cyclic, lim: eng.limG, load: this.load, peakLoad: this.peakLoad, snaps, recSec: this.rec ? this.recFrames / sampleRate : -1 });
    }
    return true;
  }
}
registerProcessor('atelier-processor', AtelierProcessor);
// Speaker tune: records the microphone for a fixed number of frames and posts it in chunks (mono: the average of the input channels)
class AtelierCapture extends AudioWorkletProcessor {
  constructor() { super(); this.on = false; this.port.onmessage = e => { const m = e.data; if (m.t === 'start') { this.on = true; this.n = 0; this.max = m.frames; this.live = false; this.cur = new Float32Array(8192); this.ci = 0; } else if (m.t === 'until') this.max = m.frames; else if (m.t === 'stop') this.on = false; }; }
  process(inputs) { const x = inputs[0]; if (!this.on || !x || !x[0]) return true; const a = x[0], b = x[1] || a;
    if (!this.live && this.n >= 2048) { this.live = true; this.port.postMessage({ t: 'live', n: this.n }); } // the microphone is delivering: the page starts the sweep now
    for (let i = 0; i < a.length; i++) { this.cur[this.ci++] = 0.5 * (a[i] + b[i]); this.n++;
      if (this.ci === 8192) { this.port.postMessage({ t: 'chunk', d: this.cur }, [this.cur.buffer]); this.cur = new Float32Array(8192); this.ci = 0; }
      if (this.n >= this.max) { this.port.postMessage({ t: 'chunk', d: this.cur.slice(0, this.ci) }); this.port.postMessage({ t: 'done' }); this.on = false; break; } }
    return true; }
}
registerProcessor('atelier-capture', AtelierCapture);
