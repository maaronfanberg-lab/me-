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
        const spec = o.spec; if (m.unit >= 0) { if (spec.units[m.unit]) spec.units[m.unit][m.key] = m.n; } else spec.g[m.key] = m.n;
      }
      else if (m.t === 'out' && eng.patch) { Object.assign(eng.out, m.out); if (m.out.xover) { eng.hpL.set(m.out.xover, sampleRate); eng.hpR.set(m.out.xover, sampleRate); eng.lpM.set(m.out.xover, sampleRate); } }
      else if (m.t === 'trig') { const o = eng.byId[m.id]; if (o && o.spec) o.spec.trig = m.down; }
      else if (m.t === 'rec') { const p = eng.byId[m.id]; if (p && p.setRec) p.setRec(m.on); }
      else if (m.t === 'clear') { const p = eng.byId[m.id]; if (p) { if (p.L) for (const L of p.L) if (L.buf) L.buf.fill(0); if (p.sh) for (const S of p.sh) S.bufs.forEach(b => b && b.fill(0)); if (p.st) for (const row of p.st) row.forEach(S => S && S.buf.fill(0)); } }
    };
  }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    const L = inp && inp[0] ? inp[0] : this.zero, R = inp && inp[1] ? inp[1] : L;
    // on-device DSP load: Date.now() has 1 ms steps, but summed over many blocks its expected value equals real time spent
    const t0 = Date.now(); this.eng.process(L, R, out[0], out[1] || out[0]); this.busy += Date.now() - t0; this.win++;
    if (this.win >= 375) { const l = this.busy / (this.win * 128 / sampleRate * 1000); this.load = l; this.peakLoad = Math.max(this.peakLoad * 0.9, l); this.busy = 0; this.win = 0; }
    if (++this.tick % 24 === 0) { // ~15 Hz telemetry
      const eng = this.eng, viz = {}; for (const p of eng.procs) if (p.type === 'viz' && !p.spec.bypass) viz[p.id] = p.report();
      const play = {}; for (const p of eng.procs) if (p.type === 'play') play[p.id] = { len: p.len / sampleRate, rec: p.recording };
      let pk = 0; for (let n = 0; n < 128; n++) pk = Math.max(pk, Math.abs(out[0][n]), Math.abs((out[1] || out[0])[n]));
      this.port.postMessage({ t: 'tele', viz, play, mods: eng.modDisplay(), lat: eng.latency(), pk, cyc: eng.cyclic, lim: eng.limG, load: this.load, peakLoad: this.peakLoad });
    }
    return true;
  }
}
registerProcessor('atelier-processor', AtelierProcessor);
