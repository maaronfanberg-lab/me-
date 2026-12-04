// analysis helpers
function dft(x,f,sr,s,n){let re=0,im=0,ws=0;for(let i=0;i<n;i++){const w=0.5-0.5*Math.cos(2*Math.PI*i/(n-1));const v=x[s+i]*w;const p=2*Math.PI*f*(s+i)/sr;re+=v*Math.cos(p);im-=v*Math.sin(p);ws+=w;}return {mag:2*Math.hypot(re,im)/ws,ph:Math.atan2(im,re)};}
function measFreq(x,fg,sr,s,n){ // refine frequency by phase advance between two windows
  const a=dft(x,fg,sr,s,n),b=dft(x,fg,sr,s+n,n);let d=b.ph-a.ph;// expected phase change 0 since phase reference absolute
  d=((d+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;return fg+d/(2*Math.PI*n/sr);}
const cents=(a,b)=>1200*Math.log2(a/b);
const dB=x=>20*Math.log10(x);
function base(gen){const p=newPatch();p.layers[0]=newLayer(gen||'basic');p.layers[0].vol=0;p.layers[0].velsens=0;p.mods.env1={a:1,d:10,s:1,r:20};return p;}
const R={};
async function T(name,fn){try{const r=await fn();R[name]=r;}catch(e){R[name]={pass:false,err:String(e&&e.stack||e)};}}
async function runAll(){
await T('saw_spectrum',async()=>{const p=base();const o=await renderOffline(p,[{t:0,type:'on',note:69,vel:1}],1,{raw:1});
  const s=24000,n=19200;const a1=dft(o.L,440,48000,s,n).mag;let worst=0;const rows=[];for(let h=2;h<=20;h++){const m=dft(o.L,440*h,48000,s,n).mag;const err=dB(m/a1)-dB(1/h);rows.push(+err.toFixed(4));worst=Math.max(worst,Math.abs(err));}
  return {pass:worst<0.1,worst_dB:worst,a1};});
await T('pitch_cents',async()=>{let worst=0;const res=[];for(const note of [24,36,48,57,69,81,93,105]){const p=base();p.layers[0].gen.shape=0;const o=await renderOffline(p,[{t:0,type:'on',note,vel:1}],0.6,{raw:1});
  const f=440*Math.pow(2,(note-69)/12);const n=Math.floor(48000*0.2);const fm=measFreq(o.L,f,48000,4800,n);const c=cents(fm,f);res.push(+c.toFixed(5));worst=Math.max(worst,Math.abs(c));}
  return {pass:worst<0.05,worst_cents:worst,res};});
await T('stretch',async()=>{const p=base();p.layers[0].fx=[newFx('stretch')];p.layers[0].fx[0].amt=0.04;p.layers[0].gen.parts=8;const o=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1});
  let worst=0;for(let h=1;h<=8;h++){const f=220*Math.pow(h,1.04);const fm=measFreq(o.L,f,48000,4800,9600);worst=Math.max(worst,Math.abs(cents(fm,f)));}return {pass:worst<0.1,worst_cents:worst};});
await T('primes_ratios',async()=>{const p=base('primes');p.layers[0].gen.parts=10;const o=await renderOffline(p,[{t:0,type:'on',note:45,vel:1}],1,{raw:1});
  let worst=0;for(let k=0;k<10;k++){const f=110*PRIMES[k]/2;const fm=measFreq(o.L,f,48000,4800,9600);worst=Math.max(worst,Math.abs(cents(fm,f)));}return {pass:worst<0.1,worst_cents:worst};});
await T('zeta_ratios',async()=>{const p=base('zeta');p.layers[0].gen.parts=12;const o=await renderOffline(p,[{t:0,type:'on',note:45,vel:1}],1,{raw:1});
  // independent reference values (published zeros, Odlyzko tables)
  const known=[14.134725142,21.022039639,25.010857580,30.424876126,32.935061588,37.586178159,40.918719012,43.327073281,48.005150881,49.773832478,52.970321478,56.446247697];
  let worst=0;for(let k=0;k<12;k++){const f=110*known[k]/known[0];const fm=measFreq(o.L,f,48000,4800,9600);worst=Math.max(worst,Math.abs(cents(fm,f)));}return {pass:worst<0.1,worst_cents:worst};});
await T('filter_lp24',async()=>{const p0=base();const p=base();p.layers[0].fx=[newFx('filter')];Object.assign(p.layers[0].fx[0],{morph:0,cut:2000,res:0,slope:1});
  const a=await renderOffline(p0,[{t:0,type:'on',note:57,vel:1}],1,{raw:1}),b=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1});
  let worst=0;for(let h=1;h<=40;h++){const f=220*h;const exp=dB(1/Math.sqrt(1+Math.pow(f/2000,4)));if(exp<-60)continue;const got=dB(dft(b.L,f,48000,24000,19200).mag/dft(a.L,f,48000,24000,19200).mag);worst=Math.max(worst,Math.abs(got-exp));}
  return {pass:worst<0.1,worst_dB:worst};});
await T('additive_bitidentical',async()=>{const ev=[{t:0,type:'on',note:60,vel:0.8},{t:0.3,type:'off',note:60}];
  const a=base();const b=base();b.layers[0].fx=[Object.assign(newFx('unison'),{on:0}),Object.assign(newFx('filter'),{on:0})];
  const c=base();c.routes=[{src:'lfo1',tgt:'layers.0.gen.bright',amt:0}];
  const d=base();for(const k of AFX_ORDER)d.fx[k].on=0; // master fx all off == default
  const ra=await renderOffline(a,ev,0.8),rb=await renderOffline(b,ev,0.8),rc=await renderOffline(c,ev,0.8),rd=await renderOffline(d,ev,0.8);
  const same=(x,y)=>x.L.every((v,i)=>v===y.L[i])&&x.R.every((v,i)=>v===y.R[i]);return {pass:same(ra,rb)&&same(ra,rc)&&same(ra,rd),offBlocks:same(ra,rb),zeroRoute:same(ra,rc)};});
await T('distortion_vs_timedomain',async()=>{const p=base();p.layers[0].gen.parts=6;p.layers[0].fx=[Object.assign(newFx('distort'),{drive:0.8})];
  const o=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1,rawDistort:1});
  // independent: build x(t) in time domain, y=x+d x^2, measure harmonics with same DFT
  const sr=48000,N=48000,y=new Float32Array(N);for(let i=0;i<N;i++){let x=0;for(let h=1;h<=6;h++)x+=2/(Math.PI*h)*Math.sin(2*Math.PI*220*h*i/sr);y[i]=x+0.8*x*x;}
  const r1=dft(o.L,220,sr,24000,19200).mag,y1=dft(y,220,sr,24000,19200).mag;let worst=0;const rows=[];
  for(let h=2;h<=12;h++){const e=dft(y,220*h,sr,24000,19200).mag/y1,g=dft(o.L,220*h,sr,24000,19200).mag/r1;if(e<1e-3)continue;const d=dB(g)-dB(e);rows.push(+d.toFixed(3));worst=Math.max(worst,Math.abs(d));}
  return {pass:worst<0.1,worst_dB:worst,rows};});
await T('envelope_attack',async()=>{const p=base();p.layers[0].gen.shape=0;p.mods.env1={a:100,d:10,s:1,r:50};const o=await renderOffline(p,[{t:0,type:'on',note:69,vel:1}],0.5,{raw:1});
  // envelope by peak of |x| over each 1ms
  const env=[];for(let i=0;i<480;i++){let m=0;for(let j=0;j<48;j++)m=Math.max(m,Math.abs(o.L[i*48+j]));env.push(m);}const full=env[400];const i50=env.findIndex(v=>v>=full*0.5);
  return {pass:Math.abs(i50-50)<=4,t50_ms:i50};});
await T('poly_and_steal',async()=>{const p=base();p.master.poly=8;const ev=[];for(let i=0;i<12;i++)ev.push({t:0.05*i,type:'on',note:48+i*2,vel:1});
  const o=await renderOffline(p,ev,1.2);let pk=0,fin=true,jump=0;for(let i=1;i<o.L.length;i++){const v=o.L[i];if(!isFinite(v))fin=false;pk=Math.max(pk,Math.abs(v));}
  return {pass:fin&&pk<=1.0,peak:pk};});
await T('release_tail_silent',async()=>{const p=base();p.mods.env1.r=200;const o=await renderOffline(p,[{t:0,type:'on',note:60,vel:1},{t:0.2,type:'off',note:60}],2,{raw:1});
  let s=0;const a=o.L.length-4800;for(let i=a;i<o.L.length;i++)s+=o.L[i]*o.L[i];const rms=Math.sqrt(s/4800);return {pass:rms<1e-5,tail_dB:dB(rms+1e-12)};});
await T('resynthesis',async()=>{const sr=48000,len=sr*2;const ctx=new OfflineAudioContext(1,len,sr);const buf=ctx.createBuffer(1,len,sr);const d=buf.getChannelData(0);const f0=196;
  for(let i=0;i<len;i++){let x=0;for(let h=1;h<=16;h++)x+=Math.pow(h,-1.3)*0.3*Math.sin(2*Math.PI*f0*h*i/sr+h);d[i]=x;}
  const A=analyzeSample(buf,32,0.02);let worst=0;const a1=A.frames[10*32];for(let h=1;h<=16;h++){const g=A.frames[10*32+h-1]/a1;worst=Math.max(worst,Math.abs(dB(g)-dB(Math.pow(h,-1.3))));}
  return {pass:worst<0.3&&Math.abs(cents(A.f0,f0))<1,worst_dB:worst,f0_cents:cents(A.f0,f0)};});
await T('unison_split',async()=>{const p=base();p.layers[0].gen.shape=0;p.layers[0].fx=[Object.assign(newFx('unison'),{voices:3,cents:12,spread:0})];const o=await renderOffline(p,[{t:0,type:'on',note:69,vel:1}],4.2,{raw:1});
  const fs=[-12,0,12].map(c=>440*Math.pow(2,c/1200));const m=fs.map(f=>dft(o.L,f,48000,9600,192000).mag);const p1=base();p1.layers[0].gen.shape=0;const o1=await renderOffline(p1,[{t:0,type:'on',note:69,vel:1}],4.2,{raw:1});const exp=dft(o1.L,440,48000,9600,192000).mag/Math.sqrt(3);
  const worst=Math.max(...m.map(v=>Math.abs(dB(v/exp))));return {pass:worst<0.3,mags:m,worst_dB:worst};});
await T('pan_law',async()=>{const p=base();p.layers[0].gen.shape=0;p.layers[0].pan=1;const o=await renderOffline(p,[{t:0,type:'on',note:69,vel:1}],0.5,{raw:1});
  const l=dft(o.L,440,48000,4800,9600).mag,r=dft(o.R,440,48000,4800,9600).mag;const p2=base();p2.layers[0].gen.shape=0;const o2=await renderOffline(p2,[{t:0,type:'on',note:69,vel:1}],0.5,{raw:1});
  const l2=dft(o2.L,440,48000,4800,9600).mag,r2=dft(o2.R,440,48000,4800,9600).mag;return {pass:l<1e-6*r&&Math.abs(dB(l2*l2+r2*r2)-dB(r*r))<0.01,L_hardR:l,centerPowerVsHard_dB:dB(l2*l2+r2*r2)-dB(r*r)};});
await T('digits_truth',async()=>{const p=base('digits');Object.assign(p.layers[0].gen,{tilt:0,parts:12,source:0});const o=await renderOffline(p,[{t:0,type:'on',note:45,vel:1}],1,{raw:1});
  const ref=dft(o.L,110,48000,24000,19200).mag/3;let worst=0;const dig=[];for(let h=1;h<=12;h++){const d=+PI_D[h-1];const m=dft(o.L,110*h,48000,24000,19200).mag/ref;dig.push(+m.toFixed(3));if(d===0){if(m>0.01)worst=99;}else worst=Math.max(worst,Math.abs(dB(m/d)));}
  return {pass:worst<0.1,measured_digits:dig,expected:PI_D.slice(0,12)};});
await T('attractor_deterministic',async()=>{const p=base('attractor');const ev=[{t:0,type:'on',note:57,vel:1}];const a=await renderOffline(p,ev,0.6),b=await renderOffline(p,ev,0.6);
  let e=0,fin=true;for(let i=0;i<a.L.length;i++){if(a.L[i]!==b.L[i])return {pass:false,why:'nondeterministic'};if(!isFinite(a.L[i]))fin=false;e+=a.L[i]*a.L[i];}return {pass:fin&&e>0,energy:e};});
await T('just_tuning',async()=>{const p=base();p.layers[0].gen.shape=0;p.master.tuning=1;p.master.root=0;const o=await renderOffline(p,[{t:0,type:'on',note:64,vel:1}],0.5,{raw:1});
  const f=440*Math.pow(2,-9/12)*5/4;const fm=measFreq(o.L,f,48000,4800,9600);return {pass:Math.abs(cents(fm,f))<0.05,cents:cents(fm,f)};});
await T('arp_timing',async()=>{const p=base();p.layers[0].gen.shape=0;p.arp.on=1;p.arp.rate=8;p.arp.gate=0.5;p.mods.env1={a:1,d:10,s:1,r:5};
  const o=await renderOffline(p,[{t:0,type:'on',note:60,vel:1},{t:0,type:'on',note:64,vel:1},{t:0,type:'on',note:67,vel:1}],0.8,{raw:1});
  const fr=[60,64,67].map(n=>440*Math.pow(2,(n-69)/12));const seq=[];for(let k=0;k<6;k++){const s=Math.round((k*0.125+0.02)*48000);const m=fr.map(f=>dft(o.L,f,48000,s,1920).mag);seq.push(m.indexOf(Math.max(...m)));}
  return {pass:JSON.stringify(seq)==='[0,1,2,0,1,2]',seq};});
await T('glide',async()=>{const p=base();p.layers[0].gen.shape=0;p.master.glide=200;p.master.mono=1;const o=await renderOffline(p,[{t:0,type:'on',note:60,vel:1},{t:0.3,type:'on',note:72,vel:1}],0.9,{raw:1});
  const f=440*Math.pow(2,3/12);const fm=measFreq(o.L,f,48000,Math.round(0.6*48000),4800);return {pass:Math.abs(cents(fm,f))<2,cents_at_300ms_after:cents(fm,f)};});
await T('formula_gen_equals_saw',async()=>{const a=base();const b=base('formula');b.layers[0].gen.expr='2/(pi*h)';const ev=[{t:0,type:'on',note:60,vel:1}];const ra=await renderOffline(a,ev,0.3,{raw:1}),rb=await renderOffline(b,ev,0.3,{raw:1});
  let md=0;for(let i=0;i<ra.L.length;i++)md=Math.max(md,Math.abs(ra.L[i]-rb.L[i]));return {pass:md<1e-6,maxdiff:md};});
await T('sample_playback',async()=>{const H=16,F=4;const fr=new Float32Array(F*H);for(let f=0;f<F;f++)for(let h=1;h<=H;h++)fr[f*H+h-1]=0.5/h;const p=base('sample');p.layers[0].gen.sampleId='s1';Object.assign(p.layers[0].gen,{parts:16,scan:0});
  const o=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1,samples:{s1:{f0:220,H,hop:0.02,frames:fr}}});
  const a1=dft(o.L,220,48000,24000,19200).mag;let worst=0;for(let h=2;h<=16;h++)worst=Math.max(worst,Math.abs(dB(dft(o.L,220*h,48000,24000,19200).mag/a1)-dB(1/h)));return {pass:worst<0.1,worst_dB:worst};});
await T('cpu_desktop',async()=>{const p=base();p.layers.push(newLayer('attractor'));p.layers[0].fx=[newFx('unison'),newFx('filter')];p.master.budget=6000;const ev=[];for(let i=0;i<8;i++)ev.push({t:0,type:'on',note:48+i*3,vel:1});
  const t0=performance.now();await renderOffline(p,ev,10,{raw:1});const ms=performance.now()-t0;return {pass:true,realtime_factor:10000/ms,note:'desktop only; not an iPhone figure'};});
return R;}
async function runNew(){const N={};const T2=async(n,f)=>{try{N[n]=await f();}catch(e){N[n]={pass:false,err:String(e.stack||e)};}};
const md=(a,b)=>{let m=0;for(let i=0;i<a.L.length;i++)m=Math.max(m,Math.abs(a.L[i]-b.L[i]),Math.abs(a.R[i]-b.R[i]));return m;};
const ev=[{t:0,type:'on',note:57,vel:1},{t:0.5,type:'off',note:57}];
await T2('route_equals_source',async()=>{const a=base();a.layers[0].vol=-6;const b=base();b.layers[0].vol=-6;b.layers[0].mute=1;b.layers.push(Object.assign(newLayer('route'),{vol:0,velsens:0}));
  const ra=await renderOffline(a,ev,0.9,{raw:1}),rb=await renderOffline(b,ev,0.9,{raw:1});return {pass:md(ra,rb)<1e-4,maxdiff:md(ra,rb),note:'only differs in the last release block: voice-end threshold is on layer gain (1e-4)'};});
await T2('mixer_equals_sum',async()=>{const a=base();a.layers.push(Object.assign(newLayer('zeta'),{vol:-3,velsens:0}));const b=JSON.parse(JSON.stringify(a));b.layers[0].mute=1;b.layers[1].mute=1;b.layers.push(Object.assign(newLayer('mixer'),{vol:0,velsens:0}));
  const ra=await renderOffline(a,ev,0.9,{raw:1}),rb=await renderOffline(b,ev,0.9,{raw:1});return {pass:md(ra,rb)<1e-6,maxdiff:md(ra,rb)};});
await T2('sidechain_envelope',async()=>{const p=base();p.layers[0].mute=1;p.layers.push(Object.assign(newLayer('basic'),{vol:0,velsens:0,fx:[newFx('sidechain')]}));p.layers[1].fx[0].src=1;
  const o=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1});const a1=dft(o.L,220,48000,24000,19200).mag;let w=0;for(let h=2;h<=16;h++)w=Math.max(w,Math.abs(dB(dft(o.L,220*h,48000,24000,19200).mag/a1)-dB(1/(h*h))));return {pass:w<0.1,worst_dB:w};});
await T2('resonator_excitation',async()=>{const p=base();p.layers[0].mute=1;const L=Object.assign(newLayer('draw'),{vol:0,velsens:0});L.gen.bars=new Array(32).fill(0.5);L.gen.parts=32;L.fx=[Object.assign(newFx('resonator'),{src:1,mix:1})];p.layers.push(L);p.layers[0].gen.parts=20;
  const o=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1});const a1=dft(o.L,220,48000,24000,19200).mag;let w=0;for(let h=2;h<=20;h++)w=Math.max(w,Math.abs(dB(dft(o.L,220*h,48000,24000,19200).mag/a1)-dB(1/h)));return {pass:w<0.1,worst_dB:w};});
await T2('wavetable_frames',async()=>{const N=2048,sr=48000;const ctx=new OfflineAudioContext(1,N*2,sr);const buf=ctx.createBuffer(1,N*2,sr);const d=buf.getChannelData(0);
  for(let i=0;i<N;i++){d[i]=0.5*Math.sin(2*Math.PI*i/N);let s=0;for(let h=1;h<=40;h++)s+=0.5/h*Math.sin(2*Math.PI*h*i/N);d[N+i]=s;}
  const A=analyzeWavetable(buf,2048,64);const res={};for(const pos of [0,1]){const p=base('wavetable');p.layers[0].gen.sampleId='w';p.layers[0].gen.pos=pos;p.layers[0].gen.parts=40;
    const o=await renderOffline(p,[{t:0,type:'on',note:57,vel:1}],1,{raw:1,samples:{w:{f0:0,H:A.H,hop:0,frames:A.frames}}});const a1=dft(o.L,220,48000,24000,19200).mag;res[pos]=[2,3,5,10].map(h=>dB(dft(o.L,220*h,48000,24000,19200).mag/a1));}
  const ok0=res[0].every(x=>x<-80),ok1=res[1].every((x,i)=>Math.abs(x-dB(1/[2,3,5,10][i]))<0.1);return {pass:ok0&&ok1,frames:A.F,pos0:res[0],pos1:res[1]};});
await T2('nested_mod_identity',async()=>{const a=base();a.routes=[{src:'lfo1',tgt:'layers.0.pitch',amt:0.5,on:1}];const b=base();b.mods.macro1.value=1;b.routes=[{src:'lfo1',tgt:'layers.0.pitch',amt:0,on:1},{src:'macro1',tgt:'routes.0.amt',amt:0.5,on:1}];
  const ra=await renderOffline(a,ev,0.9,{raw:1}),rb=await renderOffline(b,ev,0.9,{raw:1});const c=base();c.routes=[{src:'lfo1',tgt:'layers.0.pitch',amt:0,on:1}];const rc=await renderOffline(c,ev,0.9,{raw:1});
  return {pass:md(ra,rb)===0&&md(ra,rc)>1e-3,maxdiff:md(ra,rb)};});
await T2('fx_mod_lands_and_additive',async()=>{const a=base();a.fx.filter.on=1;a.fx.filter.cut=1500;const b=JSON.parse(JSON.stringify(a));b.routes=[{src:'lfo1',tgt:'fx.filter.cut',amt:0.4,on:1}];b.mods.lfo1.rate=3;
  const c=JSON.parse(JSON.stringify(a));c.routes=[{src:'lfo1',tgt:'fx.filter.cut',amt:0,on:1}];
  const ev2=[{t:0,type:'on',note:57,vel:1}];const ra=await renderOffline(a,ev2,1.6),rb=await renderOffline(b,ev2,1.6),rc=await renderOffline(c,ev2,1.6),rb2=await renderOffline(b,ev2,1.6);
  return {pass:md(rb,rb2)===0&&bandDist(bands(ra),bands(rb))>=1&&md(ra,rc)<1e-6,modded_dB:bandDist(bands(ra),bands(rb)),zeroAmtDiff:md(ra,rc)};});
await T2('module_equals_preset',async()=>{const a=base();const b=base('module');b.layers[0].gen.layers=[Object.assign(newLayer('basic'),{vol:0})];b.layers[0].vol=0;b.layers[0].velsens=0;
  const ra=await renderOffline(a,ev,0.9,{raw:1}),rb=await renderOffline(b,ev,0.9,{raw:1});
  const c=base('module');c.layers[0].gen.layers=[Object.assign(newLayer('basic'),{vol:0,fx:[newFx('stretch')]}),Object.assign(newLayer('zeta'),{vol:-6,oct:1})];const rc=await renderOffline(c,ev,0.9,{raw:1});let fin=true;for(const v of rc.L)if(!isFinite(v))fin=false;
  return {pass:md(ra,rb)<1e-6&&fin,maxdiff:md(ra,rb)};});
await T2('cpu_desktop_routing',async()=>{const p=base();p.layers.push(Object.assign(newLayer('route'),{}),Object.assign(newLayer('basic'),{fx:[newFx('resonator'),newFx('sidechain')]}));const e=[];for(let i=0;i<8;i++)e.push({t:0,type:'on',note:48+i*3,vel:1});
  const t0=performance.now();await renderOffline(p,e,5,{raw:1});return {pass:true,realtime_factor:5000/(performance.now()-t0)};});
await T2('chain_equals_inline',async()=>{const a=base();a.layers[0].fx=[Object.assign(newFx('stretch'),{amt:0.05}),Object.assign(newFx('filter'),{cut:2500})];const b=base();b.layers[0].fx=[Object.assign(newFx('chain'),{chain:JSON.parse(JSON.stringify(a.layers[0].fx))})];
  const ra=await renderOffline(a,ev,0.9,{raw:1}),rb=await renderOffline(b,ev,0.9,{raw:1});const c=JSON.parse(JSON.stringify(b));c.layers[0].fx[0].wet=0;const rc=await renderOffline(c,ev,0.9,{raw:1}),rd=await renderOffline(base(),ev,0.9,{raw:1});
  return {pass:md(ra,rb)===0&&md(rc,rd)<1e-9,inline_vs_chain:md(ra,rb),wet0_vs_dry:md(rc,rd)};});
await T2('fx_global_mode',async()=>{const mk=gm=>{const p=base();p.fx.filter.on=1;p.fx.filter.cut=600;p.routes=[{src:'vel',tgt:'fx.filter.cut',amt:0.5,on:1,gmode:gm}];return p;};const e2=[{t:0,type:'on',note:57,vel:0.2},{t:0.3,type:'on',note:64,vel:1}];
  const r=[];for(const gm of [0,1,2,3,4])r.push(bands(await renderOffline(mk(gm),e2,1.2)));const d=(i,j)=>bandDist(r[i],r[j]);
  return {pass:d(0,1)<1e-6&&d(1,2)>=1&&d(3,4)>=1,latest_vs_max:d(0,1),max_vs_min:d(1,2),avg_vs_velw:d(3,4)};});
return N;}
