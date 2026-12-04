// ===== SPECTRA shared schema (used by engine and UI) =====
// p(min,max,def,opts): numeric param. log:true => modulation/steps in log space. int:true => integer.
function P(min,max,def,o){return Object.assign({min,max,def},o||{});}
function O(list,def){return {opts:list,def:def||0};}
const GEN_TYPES={
  basic:{label:'Basic',p:{shape:O(['sine','triangle','saw','square'],2),parts:P(1,256,64,{int:1}),bright:P(-1,1,0),sharp:P(0,1,1),balance:P(-1,1,0)}},
  shaping:{label:'Shaping',p:{shape:O(['sine','triangle','saw','square'],2),parts:P(1,256,64,{int:1}),bright:P(-1,1,0),cpos:P(0,1,0),cfreq:P(0,0.5,0.12),depth:P(0,1,1)}},
  draw:{label:'Draw',p:{parts:P(1,32,32,{int:1}),tilt:P(-1,1,0)}},
  formula:{label:'Formula',p:{parts:P(1,256,64,{int:1})}},
  noise:{label:'Noise',p:{parts:P(8,256,96,{int:1}),tilt:P(-2,1,-0.5),rate:P(0,60,10),lo:P(0.25,4,0.5,{log:1}),hi:P(2,128,48,{log:1})}},
  primes:{label:'Primes',p:{mode:O(['p/2 ratios','prime harmonics']),parts:P(1,256,24,{int:1}),tilt:P(0,2,1),offset:P(0,200,0,{int:1})}},
  zeta:{label:'Zeta zeros',p:{parts:P(1,128,40,{int:1}),tilt:P(0,2,0.8),offset:P(0,80,0,{int:1})}},
  digits:{label:'Digits',p:{source:O(['pi','e']),parts:P(1,128,48,{int:1}),tilt:P(0,2,0.6),offset:P(0,900,0,{int:1,step:5}),scan:P(0,20,0)}},
  attractor:{label:'Attractor',p:{system:O(['Lorenz','Rossler','Thomas','Aizawa','Logistic']),parts:P(1,256,64,{int:1}),speed:P(0.05,8,1,{log:1}),window:P(1,32,3,{int:1}),bend:P(0,1,0),r:P(3.5,4,3.9),tilt:P(0,2,0.5)}},
  sample:{label:'Sample',p:{parts:P(1,64,48,{int:1}),pos:P(0,1,0),scan:P(-2,2,1),loop:O(['off','on'],1)}},
  wavetable:{label:'Wavetable',p:{parts:P(1,256,64,{int:1}),pos:P(0,1,0)}},
  route:{label:'Route',p:{src:P(1,6,1,{int:1}),gain:P(-36,12,0,{unit:'dB'})}},
  mixer:{label:'Mixer',p:{srcA:P(1,6,1,{int:1}),gainA:P(-36,12,0,{unit:'dB'}),srcB:P(1,6,2,{int:1}),gainB:P(-36,12,0,{unit:'dB'})}},
  module:{label:'Module',p:{gain:P(-36,12,0,{unit:'dB'})}}
};
const FX_TYPES={
  filter:{label:'Morph filter',p:{morph:P(0,3,0),cut:P(30,18000,2400,{log:1,unit:'Hz'}),res:P(0,1,0.2),slope:O(['12 dB','24 dB'],1)}},
  stretch:{label:'StretchTune',p:{amt:P(-0.2,0.2,0.04)}},
  detune:{label:'HarmonicDetune',p:{cents:P(0,100,12,{unit:'c'})}},
  transpose:{label:'Transpose',p:{st:P(-24,24,12,{unit:'st'})}},
  unison:{label:'Unison',p:{voices:P(1,7,3,{int:1}),cents:P(0,50,12,{unit:'c'}),spread:P(0,1,0.8)}},
  distort:{label:'Distortion',p:{drive:P(0,2,0.5)}},
  noisify:{label:'Noisify',p:{amt:P(0,1,0.3),rate:P(1,60,20,{log:1})}},
  comb:{label:'Spectral comb',p:{freq:P(20,5000,400,{log:1,unit:'Hz'}),depth:P(0,1,0.7),phase:P(0,1,0)}},
  gain:{label:'Amplitude',p:{db:P(-36,12,-6,{unit:'dB'})}},
  sidechain:{label:'SidechainFilter',p:{src:P(1,6,1,{int:1}),depth:P(0,1,1)}},
  resonator:{label:'Resonator',p:{src:P(1,6,1,{int:1}),mix:P(0,1,1)}},
  ffx:{label:'Formula FX',p:{}},
  chain:{label:'Effect module',p:{wet:P(0,1,1)}}
};
const LAYER_P={vol:P(-60,6,-6,{unit:'dB'}),pan:P(-1,1,0),pitch:P(-24,24,0,{unit:'st'}),oct:P(-3,3,0,{int:1}),semi:P(-12,12,0,{int:1}),cents:P(-100,100,0,{unit:'c'}),velsens:P(0,48,24,{unit:'dB'}),keyLo:P(0,127,0,{int:1,step:12}),keyHi:P(0,127,127,{int:1,step:12}),keytrack:O(['off','on'],1),env:O(['env1','env2','none'],0)};
const ENV_P={a:P(1,10000,8,{log:1,unit:'ms'}),d:P(1,20000,400,{log:1,unit:'ms'}),s:P(0,1,0.7),r:P(1,20000,500,{log:1,unit:'ms'})};
const LFO_P={shape:O(['sine','triangle','saw','square','s&h']),rate:P(0.01,30,2,{log:1,unit:'Hz'}),retrig:O(['free','retrig'],1)};
const CHAOS_P={system:O(['Lorenz','Rossler','Thomas','Aizawa']),speed:P(0.05,8,1,{log:1}),axis:O(['x','y','z'])};
const MSEG_P={rate:P(0.05,20,1,{log:1,unit:'Hz'}),smooth:P(0,1,0.5),loop:O(['once','loop'],1)};
const NOISE_P={rate:P(0.05,30,1,{log:1,unit:'Hz'})};
const MACRO_P={value:P(0,1,0)};
const MOD_SOURCES=['env1','env2','lfo1','lfo2','chaos','mseg','noise','vel','key','rand','touchY','press','macro1','macro2'];
const MASTER_P={vol:P(-40,6,-2,{unit:'dB'}),poly:P(1,16,8,{int:1}),mono:O(['poly','mono']),glide:P(0,2000,0,{unit:'ms'}),a4:P(415,466,440,{unit:'Hz'}),tuning:O(['12-TET','Just 5-limit']),root:P(0,11,0,{int:1}),budget:P(64,6000,1400,{int:1,step:50}),guard:O(['off','on'],1),seed:P(1,9999,1,{int:1})};
const ARP_P={on:O(['off','on']),mode:O(['up','down','up-down','as played','random']),rate:P(0.5,24,8,{log:1,unit:'Hz'}),oct:P(1,4,1,{int:1}),gate:P(0.05,1,0.5),swing:P(0,0.5,0)};
const AFX={
  drive:{label:'Distortion',p:{amt:P(0,1,0.3),asym:P(-1,1,0),mix:P(0,1,1)}},
  filter:{label:'Filter',p:{type:O(['lowpass','bandpass','highpass']),cut:P(30,18000,5000,{log:1,unit:'Hz'}),res:P(0,1,0.15)}},
  ring:{label:'Ring mod',p:{freq:P(1,4000,220,{log:1,unit:'Hz'}),mix:P(0,1,0.5)}},
  chorus:{label:'Chorus',p:{rate:P(0.05,5,0.6,{log:1,unit:'Hz'}),depth:P(0,1,0.5),mix:P(0,1,0.4)}},
  flanger:{label:'Flanger',p:{rate:P(0.02,5,0.25,{log:1,unit:'Hz'}),depth:P(0,1,0.6),fb:P(0,0.95,0.6),mix:P(0,1,0.5)}},
  phaser:{label:'Phaser',p:{rate:P(0.02,5,0.4,{log:1,unit:'Hz'}),depth:P(0,1,0.7),fb:P(0,0.9,0.4),mix:P(0,1,0.5)}},
  delay:{label:'Delay',p:{time:P(10,2000,375,{log:1,unit:'ms'}),fb:P(0,0.95,0.4),mix:P(0,1,0.3),pp:O(['stereo','ping-pong'],1)}},
  reverb:{label:'Reverb',p:{decay:P(0.2,20,3,{log:1,unit:'s'}),pre:P(0,200,20,{unit:'ms'}),mix:P(0,1,0.3)}},
  eq:{label:'Equalizer',p:{f1:P(30,2000,120,{log:1,unit:'Hz'}),g1:P(-18,18,0,{unit:'dB'}),f2:P(500,16000,6000,{log:1,unit:'Hz'}),g2:P(-18,18,0,{unit:'dB'})}},
  comp:{label:'Compressor',p:{thr:P(-60,0,-18,{unit:'dB'}),ratio:P(1,20,3),makeup:P(0,24,3,{unit:'dB'})}}
};
const AFX_ORDER=['drive','filter','ring','chorus','flanger','phaser','delay','reverb','eq','comp'];
function defaults(spec){const o={};for(const k in spec){o[k]=spec[k].def;}return o;}
function newLayer(gen){return Object.assign({on:1,mute:0,solo:0,name:'Layer',gen:Object.assign({type:gen||'basic'},defaults(GEN_TYPES[gen||'basic'].p)),fx:[]},defaults(LAYER_P));}
function newFx(type){return Object.assign({type,on:1},defaults(FX_TYPES[type].p));}
function newPatch(){
  const fx={};for(const k of AFX_ORDER){fx[k]=Object.assign({on:0},defaults(AFX[k].p));}
  return {name:'Init',master:defaults(MASTER_P),arp:defaults(ARP_P),layers:[newLayer('basic')],
    mods:{env1:defaults(ENV_P),env2:Object.assign(defaults(ENV_P),{s:0,d:800}),lfo1:defaults(LFO_P),lfo2:Object.assign(defaults(LFO_P),{rate:0.3}),
      chaos:defaults(CHAOS_P),mseg:Object.assign(defaults(MSEG_P),{steps:[1,0.6,0.9,0.3,0.7,0.2,0.5,0,0.8,0.4,0.6,0.1,0.9,0.5,0.3,0]}),noise:defaults(NOISE_P),
      macro1:defaults(MACRO_P),macro2:defaults(MACRO_P)},
    routes:[],fx};
}
// Flatten modulatable per-voice params of a patch: returns [{path,spec}]
function layerTargets(L,base,lab,out,depth){
  for(const k of ['vol','pan','pitch','cents','velsens'])out.push({path:`${base}.${k}`,spec:LAYER_P[k],label:`${lab} ${k}`});
  const g=GEN_TYPES[L.gen.type].p;
  for(const k in g)if(!g[k].opts)out.push({path:`${base}.gen.${k}`,spec:g[k],label:`${lab} ${L.gen.type}.${k}`});
  (L.fx||[]).forEach((F,fi)=>{const s=FX_TYPES[F.type].p;for(const k in s)if(!s[k].opts)out.push({path:`${base}.fx.${fi}.${k}`,spec:s[k],label:`${lab} fx${fi+1} ${F.type}.${k}`});
    if(F.type==='chain')(F.chain||[]).forEach((G,ci)=>{const g=FX_TYPES[G.type].p;for(const k in g)if(!g[k].opts)out.push({path:`${base}.fx.${fi}.chain.${ci}.${k}`,spec:g[k],label:`${lab} fx${fi+1}·${ci+1} ${G.type}.${k}`});});});
  if(L.gen.type==='module'&&depth<3)(L.gen.layers||[]).forEach((S,si)=>layerTargets(S,`${base}.gen.layers.${si}`,`${lab}·m${si+1}`,out,depth+1));
}
function targetList(patch){const out=[];patch.layers.forEach((L,li)=>layerTargets(L,`layers.${li}`,`L${li+1}`,out,0));return out;}
// master time-domain FX params that can be modulated live (AudioParam-backed), by global sources only
const FX_MOD={drive:['mix'],filter:['cut','res'],ring:['mix'],chorus:['mix'],flanger:['fb','mix'],phaser:['fb','mix'],delay:['time','fb','mix'],reverb:['mix'],eq:['f1','g1','f2','g2'],comp:['thr','makeup']};
const GLOBAL_SOURCES=['lfo1','lfo2','chaos','noise','macro1','macro2'];
function fxTargets(){const out=[];for(const k of AFX_ORDER)for(const p of FX_MOD[k])out.push({path:`fx.${k}.${p}`,spec:AFX[k].p[p],label:`FX ${k}.${p}`});return out;}
function getPath(o,path){const a=path.split('.');for(const k of a){if(o==null)return undefined;o=o[k];}return o;}
function setPath(o,path,v){const a=path.split('.');for(let i=0;i<a.length-1;i++)o=o[a[i]];o[a[a.length-1]]=v;}
// normalized <-> value (log aware)
function toNorm(spec,v){if(spec.log)return Math.log(v/spec.min)/Math.log(spec.max/spec.min);return (v-spec.min)/(spec.max-spec.min);}
function fromNorm(spec,n){n=n<0?0:n>1?1:n;let v=spec.log?spec.min*Math.pow(spec.max/spec.min,n):spec.min+n*(spec.max-spec.min);return v;}
// ===== safe formula compiler (whitelisted tokens only) =====
const F_VARS=['h','a','time','gtime','rtime','freq','vel','note','key','vi','vc','rnd','x','y','z','m1','m2'];
const F_FUNCS={sin:'Math.sin',cos:'Math.cos',tan:'Math.tan',tanh:'Math.tanh',exp:'Math.exp',log:'Math.log',abs:'Math.abs',sqrt:'Math.sqrt',floor:'Math.floor',round:'Math.round',min:'Math.min',max:'Math.max',pow:'Math.pow',atan:'Math.atan',sign:'Math.sign',limit:'_lim',noise:'_nz',frac:'_fr'};
const F_CONST={pi:'Math.PI',e:'Math.E'};
function compileExpr(src){
  if(typeof src!=='string'||src.length>400)return {ok:0,err:'too long'};
  const re=/\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(\*\*|==|[+\-*/%<>(),^]))/y;
  let i=0,out='',depth=0;src=src.trim();
  while(i<src.length){re.lastIndex=i;const m=re.exec(src);if(!m||m.index!==i)return {ok:0,err:'bad character near "'+src.slice(i,i+6)+'"'};
    i=re.lastIndex;
    if(m[1]!==undefined)out+=m[1];
    else if(m[2]!==undefined){const id=m[2];
      const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);if(F_VARS.includes(id))out+=id;else if(own(F_FUNCS,id))out+=F_FUNCS[id];else if(own(F_CONST,id))out+=F_CONST[id];else return {ok:0,err:'unknown name "'+id+'"'};}
    else{let op=m[3];if(op==='^')op='**';if(op==='(')depth++;if(op===')'){depth--;if(depth<0)return {ok:0,err:'unbalanced )'};}out+=op;}
    out+=' ';
  }
  if(depth!==0)return {ok:0,err:'unbalanced ('};
  if(!out.trim())return {ok:0,err:'empty'};
  try{new Function(...F_VARS,'_lim','_nz','_fr','return +('+out+');');}catch(e){return {ok:0,err:'syntax: '+e.message};}
  return {ok:1,js:out};
}

// ---- master-FX modulation feeds: the engine computes each modulated AudioParam value per block and sends it on its 2nd output ----
function filtQ(P){return P.type===1?0.5*Math.pow(40,P.res):P.res*24;}
const GMODES=['latest','max','min','average','vel-weighted'];
const _mix=[['d.dry','gain',v=>1-v],['d.wet','gain',v=>v]];
const FX_FEEDS={'drive.mix':_mix,'ring.mix':_mix,'chorus.mix':_mix,'flanger.mix':_mix,'phaser.mix':_mix,'delay.mix':_mix,'reverb.mix':_mix,
  'filter.cut':[['b','frequency',v=>v]],'filter.res':[['b','Q',(v,P)=>filtQ(Object.assign({},P,{res:v}))]],
  'flanger.fb':[['fb','gain',v=>v]],'phaser.fb':[['fb','gain',v=>v]],'delay.fb':[['fL','gain',v=>v],['fR','gain',v=>v]],'delay.time':[['dL','delayTime',v=>v/1000],['dR','delayTime',v=>v/1000]],
  'eq.f1':[['a','frequency',v=>v]],'eq.g1':[['a','gain',v=>v]],'eq.f2':[['b','frequency',v=>v]],'eq.g2':[['b','gain',v=>v]],
  'comp.thr':[['c','threshold',v=>v]],'comp.makeup':[['g','gain',v=>Math.pow(10,v/20)]]};
const FX_CH=32;
function fxModPlan(patch){const paths=[];for(const r of patch.routes||[]){const m=/^fx\.(\w+)\.(\w+)$/.exec(r.tgt||'');if(!m||r.on===0)continue;const key=m[1]+'.'+m[2];
    if(FX_FEEDS[key]&&patch.fx[m[1]]&&patch.fx[m[1]].on&&!paths.includes(key))paths.push(key);}
  paths.sort();const plan=[];let ch=0;for(const key of paths){const [k,pn]=key.split('.');const feeds=[];for(const f of FX_FEEDS[key]){if(ch>=FX_CH)break;feeds.push({ch:ch++,node:f[0],param:f[1],fn:f[2]});}plan.push({key,k,pn,feeds});}
  return plan;}
