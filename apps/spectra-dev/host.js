// ===== SPECTRA host: time-domain FX graph, sample analysis, offline render =====
function seeded(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// WebAudio biquad: lowpass/highpass Q is a resonance peak in dB; bandpass Q is a true Q
function filtQ(P){return P.type===1?0.5*Math.pow(40,P.res):P.res*24;}
function dbToG(d){return Math.pow(10,d/20);}
// Builds master FX chain between input node and ctx.destination. Disabled FX are not in the graph at all.
function buildFX(ctx,input,patch,old){
  if(old)old.teardown();
  const fx=patch.fx;const nodes=[];const live={};let cur=input;
  const mk=n=>{nodes.push(n);return n;};
  const seedR=seeded(patch.master.seed*7+3);
  const dryWet=(src,wetIn,wetOut,mix)=>{const out=mk(ctx.createGain()),dry=mk(ctx.createGain()),wet=mk(ctx.createGain());dry.gain.value=1-mix;wet.gain.value=mix;src.connect(dry);dry.connect(out);src.connect(wetIn);wetOut.connect(wet);wet.connect(out);return {out,dry,wet};};
  const lfo=(rate,amount,target)=>{const o=mk(ctx.createOscillator());o.frequency.value=rate;const g=mk(ctx.createGain());g.gain.value=amount;o.connect(g);g.connect(target);o.start(0);return {o,g};};
  for(const k of AFX_ORDER){const P=fx[k];if(!P||!P.on)continue;
    if(k==='drive'){const pre=mk(ctx.createGain());const ws=mk(ctx.createWaveShaper());const n=2048,c=new Float32Array(n);const drv=1+P.amt*24,as=P.asym;
      for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=Math.tanh(drv*(x+as*0.3*x*x))/Math.tanh(drv);}ws.curve=c;ws.oversample='4x';pre.connect(ws);
      const d=dryWet(cur,pre,ws,P.mix);cur=d.out;live.drive={d};}
    if(k==='filter'){const b=mk(ctx.createBiquadFilter());b.type=['lowpass','bandpass','highpass'][P.type];b.frequency.value=P.cut;b.Q.value=filtQ(P);cur.connect(b);cur=b;live.filter={b};}
    if(k==='ring'){const r=mk(ctx.createGain());r.gain.value=0;lfo(P.freq,1,r.gain);const d=dryWet(cur,r,r,P.mix);cur=d.out;live.ring={d};}
    if(k==='chorus'){const sp=mk(ctx.createChannelSplitter(2)),mg=mk(ctx.createChannelMerger(2));const inN=mk(ctx.createGain());inN.connect(sp);
      for(let ch=0;ch<2;ch++){const dl=mk(ctx.createDelay(0.1));dl.delayTime.value=0.018;const o=mk(ctx.createOscillator());o.frequency.value=P.rate*(ch?1.13:1);const g=mk(ctx.createGain());g.gain.value=0.008*P.depth;o.connect(g);g.connect(dl.delayTime);o.start(0);sp.connect(dl,ch);dl.connect(mg,0,ch);}
      const d=dryWet(cur,inN,mg,P.mix);cur=d.out;live.chorus={d};}
    if(k==='flanger'){const inN=mk(ctx.createGain());const dl=mk(ctx.createDelay(0.05));dl.delayTime.value=0.004;const fb=mk(ctx.createGain());fb.gain.value=P.fb;
      inN.connect(dl);dl.connect(fb);fb.connect(dl);lfo(P.rate,0.0035*P.depth,dl.delayTime);const d=dryWet(cur,inN,dl,P.mix);cur=d.out;live.flanger={d,fb};}
    if(k==='phaser'){const inN=mk(ctx.createGain());let x=inN;const aps=[];for(let i=0;i<6;i++){const ap=mk(ctx.createBiquadFilter());ap.type='allpass';ap.frequency.value=700*(1+i*0.35);ap.Q.value=0.6;x.connect(ap);x=ap;aps.push(ap);}
      const fb=mk(ctx.createGain());fb.gain.value=P.fb;x.connect(fb);fb.connect(aps[0]);const o=mk(ctx.createOscillator());o.frequency.value=P.rate;o.start(0);
      for(const ap of aps){const g=mk(ctx.createGain());g.gain.value=600*P.depth;o.connect(g);g.connect(ap.frequency);}
      const d=dryWet(cur,inN,x,P.mix);cur=d.out;live.phaser={d,fb};}
    if(k==='delay'){const inN=mk(ctx.createGain());const sp=mk(ctx.createChannelSplitter(2)),mg=mk(ctx.createChannelMerger(2));inN.connect(sp);
      const dL=mk(ctx.createDelay(2.5)),dR=mk(ctx.createDelay(2.5));dL.delayTime.value=dR.delayTime.value=P.time/1000;const fL=mk(ctx.createGain()),fR=mk(ctx.createGain());fL.gain.value=fR.gain.value=P.fb;
      if(P.pp===1){sp.connect(dL,0);sp.connect(dL,1);dL.connect(fL);fL.connect(dR);dR.connect(fR);fR.connect(dL);}
      else{sp.connect(dL,0);sp.connect(dR,1);dL.connect(fL);fL.connect(dL);dR.connect(fR);fR.connect(dR);}
      dL.connect(mg,0,0);dR.connect(mg,0,1);const d=dryWet(cur,inN,mg,P.mix);cur=d.out;live.delay={d,dL,dR,fL,fR};}
    if(k==='reverb'){const cv=mk(ctx.createConvolver());const sr=ctx.sampleRate;const len=Math.min(Math.floor(sr*(P.decay*1.2+P.pre/1000)),sr*25);const pre=Math.floor(sr*P.pre/1000);
      const buf=ctx.createBuffer(2,len,sr);const r=seeded(patch.master.seed*13+5);for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);for(let i=pre;i<len;i++){const t=(i-pre)/sr;d[i]=(r()*2-1)*Math.exp(-6.91*t/P.decay);}}
      cv.normalize=true;cv.buffer=buf;const d=dryWet(cur,cv,cv,P.mix);cur=d.out;live.reverb={d};}
    if(k==='eq'){const a=mk(ctx.createBiquadFilter()),b=mk(ctx.createBiquadFilter());a.type=b.type='peaking';a.frequency.value=P.f1;a.gain.value=P.g1;a.Q.value=0.8;b.frequency.value=P.f2;b.gain.value=P.g2;b.Q.value=0.8;
      cur.connect(a);a.connect(b);cur=b;live.eq={a,b};}
    if(k==='comp'){const c=mk(ctx.createDynamicsCompressor());c.threshold.value=P.thr;c.ratio.value=P.ratio;c.attack.value=0.005;c.release.value=0.15;c.knee.value=6;const g=mk(ctx.createGain());g.gain.value=dbToG(P.makeup);cur.connect(c);c.connect(g);cur=g;live.comp={c,g};}
  }
  // safety limiter (always on): fast compressor + soft clip above 0.9
  const lim=mk(ctx.createDynamicsCompressor());lim.threshold.value=-2;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=0.001;lim.release.value=0.08;
  const clip=mk(ctx.createWaveShaper());const n=4096,c=new Float32Array(n);for(let i=0;i<n;i++){const x=(i/(n-1)*2-1)*1.5;const ax=Math.abs(x);c[i]=ax<0.9?x:Math.sign(x)*(0.9+0.1*Math.tanh((ax-0.9)/0.1));}clip.curve=c;
  cur.connect(lim);lim.connect(clip);clip.connect(ctx.destination);
  return {live,teardown(){try{input.disconnect();}catch(e){}for(const n of nodes){try{n.disconnect();}catch(e){}try{if(n.stop)n.stop();}catch(e){}}}};
}
// live parameter update without rebuilding (returns false if a rebuild is needed)
function updateFX(ctx,G,k,P){const L=G&&G.live[k];if(!L)return false;const t=ctx.currentTime,s=(p,v)=>p.setTargetAtTime(v,t,0.02);
  if(L.d&&P.mix!==undefined){s(L.d.dry.gain,1-P.mix);s(L.d.wet.gain,P.mix);}
  if(k==='filter'){s(L.b.frequency,P.cut);s(L.b.Q,filtQ(P));L.b.type=['lowpass','bandpass','highpass'][P.type];return true;}
  if(k==='eq'){s(L.a.frequency,P.f1);s(L.a.gain,P.g1);s(L.b.frequency,P.f2);s(L.b.gain,P.g2);return true;}
  if(k==='comp'){s(L.c.threshold,P.thr);s(L.c.ratio,P.ratio);s(L.g.gain,dbToG(P.makeup));return true;}
  if(k==='delay'){s(L.dL.delayTime,P.time/1000);s(L.dR.delayTime,P.time/1000);s(L.fL.gain,P.fb);s(L.fR.gain,P.fb);return true;}
  if((k==='flanger'||k==='phaser')&&L.fb)s(L.fb.gain,P.fb);
  return false;}
// ---- additive resynthesis analysis: YIN pitch + harmonic amplitudes per frame ----
function yin(x,sr,start,W){const tauMax=Math.min(Math.floor(sr/40),W>>1),tauMin=Math.floor(sr/2000);const d=new Float64Array(tauMax+1);
  for(let tau=1;tau<=tauMax;tau++){let s=0;for(let i=0;i<W-tauMax;i++){const df=x[start+i]-x[start+i+tau];s+=df*df;}d[tau]=s;}
  let run=0;const cm=new Float64Array(tauMax+1);cm[0]=1;for(let tau=1;tau<=tauMax;tau++){run+=d[tau];cm[tau]=d[tau]*tau/(run||1);}
  for(let tau=tauMin;tau<tauMax;tau++){if(cm[tau]<0.12){while(tau+1<tauMax&&cm[tau+1]<cm[tau])tau++;const a=cm[tau-1],b=cm[tau],c=cm[tau+1];const den=a-2*b+c;const off=den?0.5*(a-c)/den:0;return {f:sr/(tau+off),conf:1-b};}}
  return {f:0,conf:0};}
function analyzeSample(buf,H,hopSec){
  const sr=buf.sampleRate;const len=buf.length;const x=new Float32Array(len);for(let ch=0;ch<buf.numberOfChannels;ch++){const d=buf.getChannelData(ch);for(let i=0;i<len;i++)x[i]+=d[i]/buf.numberOfChannels;}
  const W=Math.min(4096,1<<Math.floor(Math.log2(Math.max(1024,sr*0.06))));
  const fs=[];for(let s=0;s+W*2<len;s+=Math.floor(sr*0.05)){let e=0;for(let i=0;i<W;i++)e+=x[s+i]*x[s+i];if(e/W<1e-6)continue;const r=yin(x,sr,s,W*2>len-s?len-s:W*2);if(r.f>0)fs.push(r.f);}
  if(!fs.length)return {err:'No steady pitch found — try a single held note.'};
  fs.sort((a,b)=>a-b);const f0=fs[fs.length>>1];
  const N=Math.min(8192,1<<Math.ceil(Math.log2(Math.max(2048,4*sr/f0))));const hop=Math.floor(sr*hopSec);const F=Math.max(1,Math.floor((len-N)/hop)+1);
  const frames=new Float32Array(F*H);const w=new Float64Array(N);let ws=0;for(let i=0;i<N;i++){w[i]=0.5-0.5*Math.cos(2*Math.PI*i/(N-1));ws+=w[i];}
  for(let fi=0;fi<F;fi++){const s=fi*hop;for(let h=1;h<=H;h++){const f=f0*h;if(f>sr/2*0.98)break;const om=2*Math.PI*f/sr;let re=0,im=0;const c=Math.cos(om),sn=Math.sin(om);let cr=1,ci=0;
      for(let i=0;i<N&&s+i<len;i++){const v=x[s+i]*w[i];re+=v*cr;im-=v*ci;const t=cr*c-ci*sn;ci=cr*sn+ci*c;cr=t;}
      frames[fi*H+h-1]=2*Math.sqrt(re*re+im*im)/ws;}}
  // normalize so the loudest harmonic in the file is 0.8
  let mx=0;for(const v of frames)if(v>mx)mx=v;if(mx>0)for(let i=0;i<frames.length;i++)frames[i]*=0.8/mx;
  return {f0,H,hop:hop/sr,frames,F,raw:mx};
}
const ENGINE_SRC=()=>document.getElementById('engine-src').textContent;
let _wkURL=null;function workletURL(){if(!_wkURL)_wkURL=URL.createObjectURL(new Blob([ENGINE_SRC()],{type:'application/javascript'}));return _wkURL;}
// Offline render: events [{t,type,note,vel}] in seconds. Returns {L,R,sr}
async function renderOffline(patch,events,dur,opts){
  opts=opts||{};const sr=opts.sr||48000;const ctx=new OfflineAudioContext(2,Math.ceil(sr*dur),sr);
  await ctx.audioWorklet.addModule(workletURL());
  const ev=events.map(e=>Object.assign({},e,{f:Math.round(e.t*sr/128)*128}));
  const node=new AudioWorkletNode(ctx,'spectra',{numberOfInputs:0,outputChannelCount:[2],processorOptions:{patch:JSON.parse(JSON.stringify(patch)),events:ev,report:false,samples:opts.samples,rawDistort:opts.rawDistort,simLoad:opts.simLoad}});
  let G=null;if(opts.raw)node.connect(ctx.destination);else G=buildFX(ctx,node,patch,null);
  const fm=new FxMod(patch,sr);if(G&&fm.routes.length){const step=1024;for(let f=step;f<ctx.length;f+=step){const t=f/sr;ctx.suspend(t).then(()=>{fm.advanceTo(Math.floor(f/128));const o=fm.apply();for(const k in o)updateFX(ctx,G,k,o[k]);ctx.resume();});}}
  const b=await ctx.startRendering();return {L:b.getChannelData(0),R:b.getChannelData(1),sr};
}
// ---- wavetable import: consecutive single-cycle frames (default 2048 samples) -> harmonic magnitudes ----
function analyzeWavetable(buf,frame,H){
  const len=buf.length;const x=new Float32Array(len);for(let ch=0;ch<buf.numberOfChannels;ch++){const d=buf.getChannelData(ch);for(let i=0;i<len;i++)x[i]+=d[i]/buf.numberOfChannels;}
  let N=frame||2048;if(len<N)N=len;const F=Math.max(1,Math.floor(len/N));H=Math.min(H||256,N>>1);const frames=new Float32Array(F*H);
  for(let f=0;f<F;f++){const s=f*N;for(let h=1;h<=H;h++){let re=0,im=0;const om=2*Math.PI*h/N;for(let i=0;i<N;i++){re+=x[s+i]*Math.cos(om*i);im-=x[s+i]*Math.sin(om*i);}frames[f*H+h-1]=2*Math.hypot(re,im)/N;}}
  let mx=0;for(const v of frames)if(v>mx)mx=v;if(mx>0)for(let i=0;i<frames.length;i++)frames[i]*=0.8/mx;
  return {f0:0,H,hop:0,frames,F,N};
}
// ---- master-FX modulation by global sources (same math as the engine's global modulators, block-synchronous) ----
class FxMod{
  constructor(patch,sr){this.p=patch;this.sr=sr;this.b=0;this.ph=[0,0];this.sys='';this.cs=null;this.acc=0;this.vals=new Float64Array(MOD_SOURCES.length);this.routes=(patch.routes||[]).filter(r=>/^fx\./.test(r.tgt)&&r.on!==0&&GLOBAL_SOURCES.includes(r.src));}
  advanceTo(block){const M=this.p.mods,dt=128/this.sr,seed=this.p.master.seed|0;
    while(this.b<block){this.b++;for(let k=0;k<2;k++)this.ph[k]+=M['lfo'+(k+1)].rate*dt;
      const cs=CHAOS_P.system.opts[M.chaos.system];if(cs!==this.sys){this.sys=cs;this.cs=Float64Array.from(SYS[cs].ic);for(let i=0;i<2000;i++)rk4(SYS[cs],this.cs);}
      this.acc+=M.chaos.speed*2;while(this.acc>=1){rk4(SYS[cs],this.cs);this.acc-=1;}}
    const v=this.vals;const lfo=(P,ph,k)=>{const f=ph-Math.floor(ph);switch(P.shape){case 0:return Math.sin(2*Math.PI*f);case 1:return 1-4*Math.abs(f-0.5);case 2:return 2*f-1;case 3:return f<0.5?1:-1;default:return hash32(seed+k*31,Math.floor(ph),5,5)*2-1;}};
    v[2]=lfo(M.lfo1,this.ph[0],0);v[3]=lfo(M.lfo2,this.ph[1],1);v[4]=this.cs?lim(norm3(this.sys,this.cs,M.chaos.axis)):0;v[6]=smoothNoise(this.b*dt*M.noise.rate,seed+17);v[12]=M.macro1.value;v[13]=M.macro2.value;return v;}
  // effective FX params for the current source values
  apply(){const out={};const acc={};for(const r of this.routes){acc[r.tgt]=(acc[r.tgt]||0)+r.amt*this.vals[MOD_SOURCES.indexOf(r.src)];}
    for(const path in acc){const [,k,pn]=path.split('.');const spec=AFX[k]&&AFX[k].p[pn];if(!spec||!this.p.fx[k].on)continue;if(!out[k])out[k]=Object.assign({},this.p.fx[k]);out[k][pn]=fromNorm(spec,toNorm(spec,this.p.fx[k][pn])+acc[path]);}
    return out;}
}
