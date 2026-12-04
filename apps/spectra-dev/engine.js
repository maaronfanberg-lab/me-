// ===== SPECTRA engine (AudioWorklet) — additive, polyphonic, control rate = 1 render quantum =====
const TAU=Math.PI*2;
function hash32(a,b,c,d){let h=(a|0)^Math.imul(b|0,0x9E3779B1)^Math.imul(c|0,0x85EBCA77)^Math.imul(d|0,0xC2B2AE3D);
  h=Math.imul(h^(h>>>16),0x7FEB352D);h=Math.imul(h^(h>>>15),0x846CA68B);h^=h>>>16;return (h>>>0)/4294967296;}
function lim(v){return v>1?1:v<-1?-1:v;}
function frac(v){return v-Math.floor(v);}
function smoothNoise(t,seed){const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);const a=hash32(seed,i,7,1)*2-1,b=hash32(seed,i+1,7,1)*2-1;return a+(b-a)*u;}
// ---- attractors (standard published parameters) ----
const SYS={
  Lorenz:{dt:0.005,ic:[1,1,20],f:(s,o)=>{o[0]=10*(s[1]-s[0]);o[1]=s[0]*(28-s[2])-s[1];o[2]=s[0]*s[1]-8/3*s[2];}},
  Rossler:{dt:0.03,ic:[1,0,0],f:(s,o)=>{o[0]=-s[1]-s[2];o[1]=s[0]+0.2*s[1];o[2]=0.2+s[2]*(s[0]-5.7);}},
  Thomas:{dt:0.06,ic:[0.1,0,-0.1],f:(s,o)=>{const b=0.208186;o[0]=Math.sin(s[1])-b*s[0];o[1]=Math.sin(s[2])-b*s[1];o[2]=Math.sin(s[0])-b*s[2];}},
  Aizawa:{dt:0.01,ic:[0.1,0,0],f:(s,o)=>{const a=0.95,b=0.7,c=0.6,d=3.5,e=0.25,f=0.1;o[0]=(s[2]-b)*s[0]-d*s[1];o[1]=d*s[0]+(s[2]-b)*s[1];o[2]=c+a*s[2]-s[2]*s[2]*s[2]/3-(s[0]*s[0]+s[1]*s[1])*(1+e*s[2])+f*s[2]*s[0]*s[0]*s[0];}}
};
const _k=[new Float64Array(3),new Float64Array(3),new Float64Array(3),new Float64Array(3)],_t=new Float64Array(3);
function rk4(sys,s){const dt=sys.dt,f=sys.f;f(s,_k[0]);for(let i=0;i<3;i++)_t[i]=s[i]+dt/2*_k[0][i];f(_t,_k[1]);for(let i=0;i<3;i++)_t[i]=s[i]+dt/2*_k[1][i];f(_t,_k[2]);
  for(let i=0;i<3;i++)_t[i]=s[i]+dt*_k[2][i];f(_t,_k[3]);for(let i=0;i<3;i++)s[i]+=dt/6*(_k[0][i]+2*_k[1][i]+2*_k[2][i]+_k[3][i]);}
// bounds measured once by integration (deterministic)
const BOUNDS={};
for(const n in SYS){const s=Float64Array.from(SYS[n].ic);for(let i=0;i<3000;i++)rk4(SYS[n],s);const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  for(let i=0;i<40000;i++){rk4(SYS[n],s);for(let j=0;j<3;j++){if(s[j]<lo[j])lo[j]=s[j];if(s[j]>hi[j])hi[j]=s[j];}}
  BOUNDS[n]={c:[0,1,2].map(j=>(lo[j]+hi[j])/2),h:[0,1,2].map(j=>(hi[j]-lo[j])/2||1)};}
function norm3(n,s,j){const b=BOUNDS[n];return (s[j]-b.c[j])/b.h[j];}
// morph filter magnitude responses at ratio fr=f/fc: [LP, BP, HP, Notch], Butterworth-style order ord, Gaussian resonance peak (0.15 oct)
const _fg=new Float64Array(4);
function filtGains(fr,ord,q){const lp=1/Math.sqrt(1+Math.pow(fr,ord)),hp=1/Math.sqrt(1+Math.pow(fr,-ord));const l2=Math.log2(fr);const pk=1+q*6*Math.exp(-l2*l2/(2*0.0225));
  _fg[0]=lp*pk;_fg[1]=2*lp*hp*pk;_fg[2]=hp*pk;_fg[3]=1-Math.exp(-l2*l2/(2*0.05));return _fg;}
const SYS_NAMES=['Lorenz','Rossler','Thomas','Aizawa','Logistic'];
const JI=[1,16/15,9/8,6/5,5/4,4/3,45/32,3/2,8/5,5/3,9/5,15/8];
const MAXCAP=2048; // partial slots per voice-layer

class Spectra extends AudioWorkletProcessor{
  constructor(opt){
    super();const po=(opt&&opt.processorOptions)||{};
    this.sr=sampleRate;this.blk=128;this.nyq=sampleRate/2;
    this.samples={};this.voices=[];this.held=[];this.noteCounter=0;this.frame=0;this.gtime=0;
    this.rawDistort=!!po.rawDistort;this.simLoad=po.simLoad;this.events=(po.events||[]).slice().sort((a,b)=>a.f-b.f);this.evi=0;this.report=po.report!==false;
    this.busy=0;this.wall=0;this.lastWall=0;this.load=0;this.guardScale=1;this.guardMsg='';this.reportCount=0;
    this.lfoPhase=[0,0];this.chaosS=Float64Array.from(SYS.Lorenz.ic);this.chaosSys='';this.chaosAcc=0;
    this.arp={pos:0,next:0,dir:1,cur:-1,offAt:-1,step:0};this.lastPitch=null;this.touch={};
    this.compile(po.patch);
    if(po.samples)for(const id in po.samples)this.samples[id]=po.samples[id];
    this.port.onmessage=e=>this.msg(e.data);
  }
  msg(m){
    if(m.type==='patch')this.compile(m.patch);
    else if(m.type==='on')this.noteOn(m.note,m.vel,m.y||0);
    else if(m.type==='off')this.noteOff(m.note);
    else if(m.type==='touch'){for(const v of this.voices)if(v.note===m.note&&!v.rel){v.touchY=m.y;v.press=m.press||0;}this.touch[m.note]=m;}
    else if(m.type==='sample')this.samples[m.id]=m.data;
    else if(m.type==='ping'){const t=JSON.stringify(this.patch);let h=0;for(let i=0;i<t.length;i++)h=(Math.imul(h,31)+t.charCodeAt(i))|0;this.port.postMessage({type:'pong',h});}
    else if(m.type==='panic'){this.voices.length=0;this.held.length=0;}
  }
  // ---------- patch compile ----------
  compile(patch){
    if(!patch)return;this.patch=patch;const self=this;
    const idx={};const base=[];const specs=[];
    const add=(path,spec,v)=>{idx[path]=base.length;base.push(v);specs.push(spec);};
    const T=targetList(patch);for(const t of T)add(t.path,t.spec,getPath(patch,t.path));
    this.base=Float64Array.from(base);this.specs=specs;this.idx=idx;this.np=base.length;
    this.routes=[];for(const r of patch.routes||[]){const i=idx[r.tgt];const s=MOD_SOURCES.indexOf(r.src);if(i!==undefined&&s>=0&&r.amt)this.routes.push({i,s,amt:r.amt,on:r.on!==0});}
    this.modded=new Uint8Array(this.np);for(const r of this.routes)this.modded[r.i]=1;
    const anySolo=patch.layers.some(l=>l.solo&&l.on);
    this.layers=patch.layers.map((L,li)=>{
      const c={li,on:!!L.on&&!L.mute&&(!anySolo||L.solo),gen:L.gen.type,gp:{},fx:[],keytrack:L.keytrack,env:L.env,oct:L.oct,semi:L.semi,
        vol:idx[`layers.${li}.vol`],pan:idx[`layers.${li}.pan`],pitch:idx[`layers.${li}.pitch`],cents:idx[`layers.${li}.cents`],velsens:idx[`layers.${li}.velsens`]};
      const gp=GEN_TYPES[L.gen.type].p;for(const k in gp){c.gp[k]=gp[k].opts?L.gen[k]:idx[`layers.${li}.gen.${k}`];}
      if(L.gen.type==='draw')c.bars=Float64Array.from(L.gen.bars||new Array(32).fill(0));
      if(L.gen.type==='formula')c.fn=self.mkfn(L.gen.expr||'1/h');
      if(L.gen.type==='sample')c.sid=L.gen.sampleId;
      L.fx.forEach((F,fi)=>{if(!F.on)return;const s=FX_TYPES[F.type].p;const f={type:F.type,p:{}};
        for(const k in s)f.p[k]=s[k].opts?F[k]:idx[`layers.${li}.fx.${fi}.${k}`];
        if(F.type==='ffx')f.fn=self.mkfn(F.expr||'a');c.fx.push(f);});
      return c;});
    const M=patch.master;this.poly=M.poly;this.mono=M.mono===1;this.glide=M.glide;this.a4=M.a4;this.tuning=M.tuning;this.root=M.root;
    this.budget=M.budget;this.guard=M.guard===1;this.seed=M.seed|0;this.vol=Math.pow(10,M.vol/20);
    this.mods=patch.mods;this.arpP=patch.arp;
    for(const v of this.voices)this.ensureVoice(v);
  }
  mkfn(src){const c=compileExpr(src);if(!c.ok)return null;try{return new Function(...F_VARS,'_lim','_nz','_fr','return +('+c.js+');');}catch(e){return null;}}
  // ---------- notes ----------
  noteFreq(n){const a4=this.a4;if(this.tuning===1){const r=this.root;const oct=Math.floor((n-r)/12);const pc=n-r-oct*12;const baseN=r+oct*12;return a4*Math.pow(2,(baseN-69)/12)*JI[pc];}
    return a4*Math.pow(2,(n-69)/12);}
  noteOn(note,vel,y){
    if(this.held.indexOf(note)<0)this.held.push(note);
    if(this.arpP&&this.arpP.on===1)return;
    this.trigger(note,vel,y);
  }
  noteOff(note){const i=this.held.indexOf(note);if(i>=0)this.held.splice(i,1);
    if(this.arpP&&this.arpP.on===1)return;
    if(this.mono){const v=this.voices.find(v=>!v.rel&&!v.dying);if(v&&v.note===note){if(this.held.length){const n=this.held[this.held.length-1];v.note=n;v.target=n;}else this.release(v);}return;}
    for(const v of this.voices)if(v.note===note&&!v.rel)this.release(v);
  }
  release(v){v.rel=true;v.relT=0;}
  trigger(note,vel,y){
    if(this.mono){const v=this.voices.find(v=>!v.dying);if(v&&!v.rel){v.note=note;v.target=note;v.vel=vel;return;}}
    // voice stealing: keep at most poly sounding voices; stolen ones fade over ~6 ms
    const live=this.voices.filter(v=>!v.dying);
    while(live.length>=(this.mono?1:this.poly)){const old=live.shift();old.dying=true;}
    const id=++this.noteCounter;
    const start=(this.glide>0&&this.lastPitch!==null)?this.lastPitch:note;
    const v={id,note,target:note,pitchNow:start,vel,touchY:y||0,press:0,time:0,rel:false,relT:0,dying:false,dieT:0,
      env:[{v:0,st:0},{v:0,st:0}],lfoPh:[0,0],msegPh:0,rand:hash32(this.seed,id,99,3)*2-1,L:[],eff:new Float64Array(this.np),
      att:[],digitPos:[],samplePos:[]};
    this.lastPitch=note;this.ensureVoice(v);this.voices.push(v);return v;
  }
  ensureVoice(v){
    if(v.eff.length!==this.np)v.eff=new Float64Array(this.np);
    for(let li=0;li<this.layers.length;li++){
      if(!v.L[li])v.L[li]={c:new Float64Array(MAXCAP),s:new Float64Array(MAXCAP),aL:new Float64Array(MAXCAP),aR:new Float64Array(MAXCAP),w:new Float64Array(MAXCAP),n:0,
        R:new Float64Array(MAXCAP),A:new Float64Array(MAXCAP),PN:new Float64Array(MAXCAP),T:new Float64Array(MAXCAP),H:new Float64Array(MAXCAP),
        hist:new Float64Array(8448),hp:0,as:null,asys:'',acc:0,lx:0.5,digit:0,spos:-1,init:false};
    }
  }
  // ---------- modulators ----------
  envStep(e,P,gate,dt){ // a linear; d,r: exponential, time = 99% settle
    const a=P.a/1000,d=P.d/1000,r=P.r/1000,s=P.s;
    if(gate){if(e.st===0){e.v+=dt/Math.max(a,1e-4);if(e.v>=1){e.v=1;e.st=1;}}else{e.v=s+(e.v-s)*Math.exp(-4.605*dt/Math.max(d,1e-4));}}
    else{e.v*=Math.exp(-4.605*dt/Math.max(r,1e-4));e.st=2;}
    return e.v;
  }
  lfoVal(shape,ph,seed,cyc){switch(shape){case 0:return Math.sin(TAU*ph);case 1:return 1-4*Math.abs(ph-0.5);case 2:return 2*ph-1;case 3:return ph<0.5?1:-1;default:return hash32(seed,cyc,5,5)*2-1;}}
  msegVal(ph,M){const st=M.steps,n=st.length;const x=ph*n;const i=Math.floor(x)%n;const f=x-Math.floor(x);const j=M.loop===1?(i+1)%n:Math.min(i+1,n-1);
    const sm=M.smooth;const u=(1-Math.cos(Math.PI*f))/2;const w=f<1-sm?0:sm>0?(f-(1-sm))/sm:0;const uu=sm>0?(1-Math.cos(Math.PI*w))/2:0;return st[i]+(st[j]-st[i])*uu;}
  // ---------- main ----------
  process(inputs,outputs){
    const t0=Date.now();
    const out=outputs[0];const oL=out[0],oR=out[1]||out[0];const N=oL.length;const dt=N/this.sr;
    while(this.evi<this.events.length&&this.events[this.evi].f<=this.frame){this.msg(this.events[this.evi]);this.evi++;}
    if(!this.patch){this.frame+=N;return true;}
    const M=this.mods;
    // global mods
    this.gtime+=dt;
    for(let k=0;k<2;k++){const P=M['lfo'+(k+1)];this.lfoPhase[k]+=P.rate*dt;}
    const cs=CHAOS_P.system.opts[M.chaos.system];if(cs!==this.chaosSys){this.chaosSys=cs;this.chaosS=Float64Array.from(SYS[cs].ic);for(let i=0;i<2000;i++)rk4(SYS[cs],this.chaosS);}
    this.chaosAcc+=M.chaos.speed*2;while(this.chaosAcc>=1){rk4(SYS[cs],this.chaosS);this.chaosAcc-=1;}
    const chaosV=lim(norm3(cs,this.chaosS,M.chaos.axis));
    const noiseV=smoothNoise(this.gtime*M.noise.rate,this.seed+17);
    const cx=lim(norm3(cs,this.chaosS,0)),cy=lim(norm3(cs,this.chaosS,1)),cz=lim(norm3(cs,this.chaosS,2));
    this.cx=cx;this.cy=cy;this.cz=cz;
    // arpeggiator
    this.runArp(dt);
    // voices: modulators -> params -> spectra
    let total=0;const src=this.srcBuf||(this.srcBuf=new Float64Array(MOD_SOURCES.length));this.srcNow=src;let vix=0;
    for(const v of this.voices){
      const gate=!v.rel&&!v.dying;
      v.time+=dt;if(v.rel)v.relT+=dt;if(v.dying)v.dieT+=dt;
      const e1=this.envStep(v.env[0],M.env1,gate,dt),e2=this.envStep(v.env[1],M.env2,gate,dt);
      const lf=[0,0];for(let k=0;k<2;k++){const P=M['lfo'+(k+1)];let ph;if(P.retrig===1){v.lfoPh[k]+=P.rate*dt;ph=v.lfoPh[k];}else ph=this.lfoPhase[k];lf[k]=this.lfoVal(P.shape,frac(ph),this.seed+k*31+(P.retrig===1?v.id*7:0),Math.floor(ph));}
      v.msegPh+=M.mseg.rate*dt;let mp=v.msegPh;if(M.mseg.loop!==1)mp=Math.min(mp,0.99999);
      src[0]=e1;src[1]=e2;src[2]=lf[0];src[3]=lf[1];src[4]=chaosV;src[5]=this.msegVal(frac(mp),M.mseg);src[6]=noiseV;src[7]=v.vel;src[8]=(v.note-60)/60;src[9]=v.rand;src[10]=v.touchY;src[11]=v.press;src[12]=M.macro1.value;src[13]=M.macro2.value;
      if(!v.src)v.src=new Float64Array(src.length);v.src.set(src);this.curVi=vix++;
      // params
      const eff=v.eff;eff.set(this.base);
      if(this.routes.length){const acc=v.acc&&v.acc.length===this.np?v.acc:(v.acc=new Float64Array(this.np));acc.fill(0);
        for(const r of this.routes)if(r.on)acc[r.i]+=r.amt*src[r.s];
        for(let i=0;i<this.np;i++)if(this.modded[i]){const sp=this.specs[i];let nv=fromNorm(sp,toNorm(sp,this.base[i])+acc[i]);if(sp.int)nv=Math.round(nv);eff[i]=nv;}}
      // glide
      if(this.glide>0){const k=1-Math.exp(-dt*4.605/(this.glide/1000));v.pitchNow+=(v.target-v.pitchNow)*k;}else v.pitchNow=v.target;
      v.envs=[e1,e2,1];
      for(const c of this.layers){if(!c.on)continue;const st=v.L[c.li];this.buildLayer(v,c,st,eff,dt);total+=st.n;}
    }
    // budget (+ guard)
    let budget=this.budget*(this.guard?this.guardScale:1);let scale=total>budget?budget/total:1;this.lastTotal=total;this.scaleUsed=scale;
    oL.fill(0);if(oR!==oL)oR.fill(0);
    for(let vi=this.voices.length-1;vi>=0;vi--){const v=this.voices[vi];
      let alive=false;
      for(const c of this.layers){const st=v.L[c.li];if(!c.on){st.n=0;}
        if(scale<1&&st.n>0)st.n=Math.max(1,Math.floor(st.n*scale));
        if(this.synth(v,c,st,oL,oR,N))alive=true;}
      let gmax=0;for(const c of this.layers)if(c.on&&v.L[c.li].gain>gmax)gmax=v.L[c.li].gain;
      if(v.dying&&v.dieT>0.012)this.voices.splice(vi,1);
      else if(v.rel&&v.relT>0.004&&(gmax<1e-4||!alive))this.voices.splice(vi,1);
    }
    const g=this.vol;for(let i=0;i<N;i++){oL[i]*=g;if(oR!==oL)oR[i]*=g;}
    this.frame+=N;
    // load + guard
    const t1=Date.now();this.busy+=t1-t0;if(!this.lastWall)this.lastWall=t1;
    if(this.frame%(this.blk*64)===0){const wall=t1-this.lastWall;const audioMs=64*N/this.sr*1000;this.load=this.simLoad!==undefined?this.simLoad:this.busy/audioMs;this.busy=0;this.lastWall=t1;
      if(this.guard){if(this.load>0.75)this.guardScale=Math.max(0.1,this.guardScale*0.8);else if(this.load<0.4&&this.guardScale<1)this.guardScale=Math.min(1,this.guardScale*1.05);}}
    if(this.report&&(++this.reportCount%10===0))this.post();
    return true;
  }
  runArp(dt){
    const A=this.arpP;if(!A||A.on!==1){this.arp.cur=-1;return;}
    const ar=this.arp;ar.t=(ar.t||0)+dt;
    const step=1/A.rate;const sw=(ar.step%2===1)?A.swing*step:0;
    if(ar.curV&&ar.t>=ar.offAt){this.release(ar.curV);ar.curV=null;}
    if(ar.t>=ar.next+sw){
      const notes=[];const src=A.mode===3?this.held.slice():this.held.slice().sort((a,b)=>a-b);
      for(let o=0;o<A.oct;o++)for(const n of src)notes.push(n+12*o);
      if(notes.length){let seq=notes;if(A.mode===1)seq=notes.slice().reverse();else if(A.mode===2&&notes.length>1)seq=notes.concat(notes.slice(1,-1).reverse());
        let n;if(A.mode===4)n=seq[Math.floor(hash32(this.seed,ar.step,77,1)*seq.length)];else n=seq[ar.pos%seq.length];
        ar.pos++;if(ar.curV)this.release(ar.curV);ar.curV=this.trigger(n,0.8,0);ar.offAt=ar.t+step*A.gate;}
      else ar.pos=0;
      ar.step++;ar.next+=step;if(ar.next<ar.t-step)ar.next=ar.t;
    }
  }
  // ---------- spectrum construction ----------
  buildLayer(v,c,st,eff,dt){
    const R=st.R,A=st.A,PN=st.PN,H=st.H;const g=c.gp;let n=0;
    const note=c.keytrack===1?v.pitchNow:60;
    const pm=eff[c.pitch]+(c.oct*12+c.semi)+eff[c.cents]/100;
    const f0=this.noteFreq(note)*Math.pow(2,pm/12);st.f0=f0;
    const fmax=this.nyq*0.98;
    const gv=k=>eff[g[k]];
    const shapeAmp=(shape,h)=>{switch(shape){case 0:return h===1?1:0;case 1:return (h&1)?((((h-1)>>1)&1)?-1:1)*8/(Math.PI*Math.PI*h*h):0;case 2:return 2/(Math.PI*h);default:return (h&1)?4/(Math.PI*h):0;}};
    switch(c.gen){
    case 'basic':{const P=Math.round(gv('parts')),br=gv('bright'),sh=gv('sharp'),bal=gv('balance');const ow=Math.min(1,1-bal),ew=Math.min(1,1+bal);
      for(let h=1;h<=P;h++){if(f0*h>fmax)break;let a=shapeAmp(g.shape,h)*Math.pow(h,br)*Math.exp(-(1-sh)*0.25*(h-1));if(h>1)a*=(h&1)?ow:ew;R[n]=h;A[n]=a;PN[n]=0;H[n]=h;n++;}break;}
    case 'shaping':{const P=Math.round(gv('parts')),br=gv('bright'),pos=gv('cpos'),cf=gv('cfreq'),dp=gv('depth');
      for(let h=1;h<=P;h++){if(f0*h>fmax)break;const w=0.5+0.5*Math.cos(TAU*(cf*(h-1)+pos));let a=shapeAmp(g.shape,h)*Math.pow(h,br)*(1-dp+dp*w);R[n]=h;A[n]=a;PN[n]=0;H[n]=h;n++;}break;}
    case 'draw':{const P=Math.round(gv('parts')),tl=gv('tilt');for(let h=1;h<=P;h++){if(f0*h>fmax)break;R[n]=h;A[n]=c.bars[h-1]*Math.pow(h,tl)*0.6;PN[n]=0;H[n]=h;n++;}break;}
    case 'formula':{const P=Math.round(gv('parts'));const fn=c.fn;for(let h=1;h<=P;h++){if(f0*h>fmax)break;let a=0;
        if(fn){try{a=fn(h,0,v.time,this.gtime,v.relT,f0,v.vel,v.note,(v.note-60)/60,this.curVi,this.voices.length,hash32(this.seed,v.id,c.li,h),this.cx,this.cy,this.cz,this.mods.macro1.value,this.mods.macro2.value,lim,smoothNoise,frac);}catch(e){a=0;}}
        if(!isFinite(a))a=0;R[n]=h;A[n]=lim(a);PN[n]=0;H[n]=h;n++;}break;}
    case 'noise':{const P=Math.round(gv('parts')),tl=gv('tilt'),rate=gv('rate'),lo=gv('lo'),hi=gv('hi');const tt=v.time*rate;const ii=Math.floor(tt),ff=tt-ii;const u=ff*ff*(3-2*ff);
      for(let k=0;k<P;k++){const r0=hash32(this.seed,v.id*131+c.li,k,ii),r1=hash32(this.seed,v.id*131+c.li,k,ii+1);const q=r0+(r1-r0)*u;const ratio=lo*Math.pow(hi/lo,(k+q)/P);
        if(f0*ratio>fmax)continue;R[n]=ratio;A[n]=Math.pow(ratio,tl)/Math.sqrt(P)*1.5;PN[n]=0;H[n]=k+1;n++;}break;}
    case 'primes':{const P=Math.round(gv('parts')),tl=gv('tilt'),off=Math.round(gv('offset'));
      if(g.mode===0){const p0=PRIMES[off];for(let k=0;k<P;k++){const p=PRIMES[off+k];if(p===undefined)break;const ratio=p/p0;if(f0*ratio>fmax)break;R[n]=ratio;A[n]=0.7*Math.pow(k+1,-tl);PN[n]=0;H[n]=k+1;n++;}}
      else{R[n]=1;A[n]=0.7;PN[n]=0;H[n]=1;n++;for(let k=0;k<P-1;k++){const p=PRIMES[off+k];if(p===undefined||f0*p>fmax)break;R[n]=p;A[n]=0.7*Math.pow(p,-tl);PN[n]=0;H[n]=p;n++;}}break;}
    case 'zeta':{const P=Math.round(gv('parts')),tl=gv('tilt'),off=Math.round(gv('offset'));const z0=ZETA[off];
      for(let k=0;k<P;k++){const z=ZETA[off+k];if(z===undefined)break;const ratio=z/z0;if(f0*ratio>fmax)break;R[n]=ratio;A[n]=0.7*Math.pow(k+1,-tl);PN[n]=0;H[n]=k+1;n++;}break;}
    case 'digits':{const P=Math.round(gv('parts')),tl=gv('tilt'),off=Math.round(gv('offset')),scan=gv('scan');const D=g.source===1?E_D:PI_D;
      st.digit+=scan*dt;const o=(off+Math.floor(st.digit))%(D.length-P-1);
      for(let h=1;h<=P;h++){if(f0*h>fmax)break;const d=D.charCodeAt(o+h-1)-48;R[n]=h;A[n]=d/9*Math.pow(h,-tl);PN[n]=0;H[n]=h;n++;}st.digitIdx=o;break;}
    case 'attractor':{const P=Math.round(gv('parts')),sp=gv('speed'),win=Math.max(1,Math.round(gv('window'))),bend=gv('bend'),tl=gv('tilt');const sysN=SYS_NAMES[g.system];
      if(st.asys!==sysN){st.asys=sysN;st.hist.fill(0);st.hp=0;
        if(sysN==='Logistic'){st.lx=0.1+0.8*hash32(this.seed,v.id,3,3);}
        else{st.as=Float64Array.from(SYS[sysN].ic);st.as[0]+=(v.note-60)*0.01;for(let i=0;i<500;i++)rk4(SYS[sysN],st.as);}
        for(let i=0;i<Math.min(P*win+8,8448);i++)this.attStep(st,sysN,gv('r'));}
      st.acc+=sp*2;while(st.acc>=1){this.attStep(st,sysN,gv('r'));st.acc-=1;}
      const HL=st.hist.length;for(let h=1;h<=P;h++){const x=st.hist[(st.hp-1-(h-1)*win+HL*8)%HL];let ratio=h;
        if(bend>0&&sysN!=='Logistic'){ratio=h*(1+bend*0.03*lim(norm3(sysN,st.as,2)));}if(f0*ratio>fmax)break;R[n]=ratio;A[n]=Math.abs(x)*Math.pow(h,-tl)*0.8;PN[n]=0;H[n]=h;n++;}break;}
    case 'sample':{const S=this.samples[c.sid];if(!S)break;const P=Math.min(Math.round(gv('parts')),S.H);const F=S.frames.length/S.H;
      if(st.spos<0||v.time<=dt*1.01)st.spos=gv('pos')*(F-1);else st.spos+=gv('scan')*dt/S.hop;
      if(g.loop===1){st.spos=((st.spos%F)+F)%F;}else st.spos=Math.max(0,Math.min(F-1,st.spos));
      const fi=Math.floor(st.spos),ff=st.spos-fi,fj=g.loop===1?(fi+1)%F:Math.min(fi+1,F-1);
      const ratioBase=1;for(let h=1;h<=P;h++){if(f0*h>fmax)break;const a=S.frames[fi*S.H+h-1]*(1-ff)+S.frames[fj*S.H+h-1]*ff;R[n]=h*ratioBase;A[n]=a;PN[n]=0;H[n]=h;n++;}break;}
    }
    // spectral effects (in order)
    for(const f of c.fx)n=this.applyFx(f,v,c,st,eff,n,f0,dt);
    // drop above Nyquist
    let m=0;for(let k=0;k<n;k++){if(f0*R[k]<fmax&&R[k]>0){if(m!==k){R[m]=R[k];A[m]=A[k];PN[m]=PN[k];H[m]=H[k];}m++;}}
    st.n=m;
    // layer gain
    const env=c.env===2?(v.rel?0:1):v.envs[c.env];
    const velg=Math.pow(10,-eff[c.velsens]*(1-v.vel)/20); // velocity range in dB
    let die=v.dying?Math.max(0,1-v.dieT/0.008):1;
    st.gain=Math.pow(10,eff[c.vol]/20)*env*velg*die;st.pan=eff[c.pan];
  }
  attStep(st,sysN,r){if(sysN==='Logistic'){st.lx=r*st.lx*(1-st.lx);st.hist[st.hp]=st.lx*2-1;}else{rk4(SYS[sysN],st.as);st.hist[st.hp]=lim(norm3(sysN,st.as,0));}st.hp=(st.hp+1)%st.hist.length;}
  applyFx(f,v,c,st,eff,n,f0,dt){
    const R=st.R,A=st.A,PN=st.PN,H=st.H,T=st.T;const p=k=>eff[f.p[k]];
    switch(f.type){
    case 'filter':{const m=p('morph'),fc=p('cut'),q=p('res'),ord=f.p.slope===1?4:2;
      const i=Math.min(2,Math.floor(m)),t=m-i;
      for(let k=0;k<n;k++){const g4=filtGains(f0*R[k]/fc,ord,q);A[k]*=g4[i]*(1-t)+g4[i+1]*t;}return n;}
    case 'stretch':{const s=p('amt');for(let k=0;k<n;k++)R[k]=R[k]*Math.pow(R[k],s);return n;}
    case 'detune':{const ct=p('cents');for(let k=0;k<n;k++)R[k]*=Math.pow(2,ct*(hash32(this.seed,v.id,c.li*97+k,11)*2-1)/1200);return n;}
    case 'transpose':{const r=Math.pow(2,p('st')/12);for(let k=0;k<n;k++)R[k]*=r;return n;}
    case 'unison':{const nu=Math.round(p('voices')),ct=p('cents'),spr=p('spread');if(nu<=1)return n;const nn=Math.min(n,Math.floor(MAXCAP/nu));
      for(let k=nn-1;k>=0;k--){const r=R[k],a=A[k]/Math.sqrt(nu),pn=PN[k],h=H[k];for(let u=nu-1;u>=0;u--){const j=k*nu+u;const x=nu>1?u/(nu-1)*2-1:0;R[j]=r*Math.pow(2,x*ct/1200);A[j]=a;PN[j]=lim(pn+x*spr);H[j]=h;}}
      return nn*nu;}
    case 'distort':{ // magnitude spectrum of y = x + d*x^2 on the harmonic grid, x = sum a_h sin(h w t)
      // x^2 = 1/2 sum_ij a_i a_j [cos((i-j)wt) - cos((i+j)wt)] -> cos terms are 90 deg from the sin terms, so |Y_k| = sqrt(a_k^2 + c_k^2)
      const d=p('drive');if(d<=0)return n;const NH=512;const a=this.dA||(this.dA=new Float64Array(NH+1)),cc=this.dC||(this.dC=new Float64Array(NH+1)),L=this.dL||(this.dL=new Int32Array(NH+1));
      a.fill(0);cc.fill(0);let nl=0,hmax=0;
      for(let k=0;k<n;k++){const h=Math.round(R[k]);if(h>=1&&h<=NH){if(a[h]===0)L[nl++]=h;a[h]+=A[k];if(h>hmax)hmax=h;}}
      for(let x=0;x<nl;x++){const i=L[x];for(let y=0;y<nl;y++){const j=L[y];const pr=d*0.5*a[i]*a[j];if(i+j<=NH)cc[i+j]-=pr;if(i!==j)cc[Math.abs(i-j)]+=pr;}}
      let m=0,ss0=0,ss1=0;for(let h=1;h<=NH;h++){ss0+=a[h]*a[h];const mg=Math.sqrt(a[h]*a[h]+cc[h]*cc[h]);if(mg>0){R[m]=h;A[m]=mg;PN[m]=0;H[m]=h;ss1+=mg*mg;m++;if(m>=MAXCAP)break;}}
      st.distNorm=ss1>0?Math.sqrt(ss0/ss1):1;if(!this.rawDistort)for(let k=0;k<m;k++)A[k]*=st.distNorm;return m;}
    case 'noisify':{const am=p('amt'),rt=p('rate');const tt=v.time*rt,ii=Math.floor(tt),ff=tt-ii;
      for(let k=0;k<n;k++){const r0=hash32(this.seed,v.id,k,ii*2+c.li*7919),r1=hash32(this.seed,v.id,k,(ii+1)*2+c.li*7919);const u=r0+(r1-r0)*ff;A[k]*=1-am+am*2*u;R[k]*=Math.pow(2,am*(u-0.5)*0.5/12);}return n;}
    case 'comb':{const fc=p('freq'),dp=p('depth'),ph=p('phase');for(let k=0;k<n;k++){A[k]*=1-dp+dp*(0.5+0.5*Math.cos(TAU*(f0*R[k]/fc+ph)));}return n;}
    case 'gain':{const gg=Math.pow(10,p('db')/20);for(let k=0;k<n;k++)A[k]*=gg;return n;}
    case 'ffx':{const fn=f.fn;if(!fn)return n;for(let k=0;k<n;k++){let a=0;try{a=fn(H[k],A[k],v.time,this.gtime,v.relT,f0*R[k],v.vel,v.note,(v.note-60)/60,this.curVi,this.voices.length,hash32(this.seed,v.id,c.li,k+5000),this.cx,this.cy,this.cz,this.mods.macro1.value,this.mods.macro2.value,lim,smoothNoise,frac);}catch(e){a=0;}A[k]=isFinite(a)?lim(a):0;}return n;}
    }
    return n;
  }
  // ---------- oscillator bank ----------
  synth(v,c,st,oL,oR,N){
    const n=st.n,prev=st.prevN||0,top=Math.max(n,prev);if(top===0)return false;
    const C=st.c,S=st.s,AL=st.aL,AR=st.aR,W=st.w,R=st.R,A=st.A,PN=st.PN;const g=st.gain||0,pan=st.pan||0;const f0=st.f0;const k2=TAU/this.sr;const inv=1/N;
    let alive=false;
    if(!st.init){for(let k=0;k<MAXCAP;k++){C[k]=1;S[k]=0;}st.init=true;}
    for(let k=0;k<top;k++){
      let tL=0,tR=0,w=W[k];
      if(k<n){w=k2*f0*R[k];const pp=lim(pan+PN[k]);const ang=(pp+1)*Math.PI/4;const a=A[k]*g;tL=a*Math.cos(ang);tR=a*Math.sin(ang);W[k]=w;}
      let aL=AL[k],aR=AR[k];if(aL===0&&aR===0&&tL===0&&tR===0){continue;}
      if(k>=prev&&(aL===0&&aR===0)){C[k]=1;S[k]=0;} // fresh partial starts at zero crossing
      const dL=(tL-aL)*inv,dR=(tR-aR)*inv;const cr=Math.cos(w),sr=Math.sin(w);let cc=C[k],ss=S[k];
      for(let i=0;i<N;i++){const t=cc*cr-ss*sr;ss=cc*sr+ss*cr;cc=t;aL+=dL;aR+=dR;oL[i]+=aL*ss;oR[i]+=aR*ss;}
      const mg=1.5-0.5*(cc*cc+ss*ss);C[k]=cc*mg;S[k]=ss*mg;AL[k]=tL;AR[k]=tR;
      if(Math.abs(tL)+Math.abs(tR)>1e-7)alive=true;
    }
    st.prevN=n;return alive;
  }
  post(){
    // compact spectrum report: [layer, freqHz, amp] for every sounding partial (capped)
    let cnt=0;for(const v of this.voices)for(const c of this.layers)if(c.on)cnt+=v.L[c.li].n;cnt=Math.min(cnt,6000);
    const buf=new Float32Array(cnt*3);let j=0;
    outer:for(const v of this.voices)for(const c of this.layers){if(!c.on)continue;const st=v.L[c.li];for(let k=0;k<st.n;k++){if(j>=cnt*3)break outer;buf[j++]=c.li;buf[j++]=st.f0*st.R[k];buf[j++]=Math.abs(st.A[k]*st.gain);}}
    const nv=this.voices[this.voices.length-1];let mv=null,sv=null;
    if(nv){mv={};for(const r of this.routes)mv[r.i]=nv.eff[r.i];sv=Array.from(nv.src||[]);}
    else{sv=Array.from(this.srcNow||[]);}
    this.port.postMessage({type:'report',spec:buf,load:this.load,voices:this.voices.length,partials:this.lastTotal||0,scale:this.scaleUsed||1,guard:this.guardScale,mv,sv,chaos:[this.cx,this.cy,this.cz]},[buf.buffer]);
  }
}
registerProcessor('spectra',Spectra);
