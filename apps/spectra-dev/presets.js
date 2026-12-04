// ===== built-in presets =====
function _pp(name,fn){const p=newPatch();p.name=name;fn(p);return p;}
function _fx(t,o){return Object.assign(newFx(t),o||{});}
function _ly(g,o,go){const L=newLayer(g);Object.assign(L.gen,go||{});return Object.assign(L,o||{});}
const PRESETS=[
  _pp('Init Saw',p=>{}),
  _pp('Glass Bells',p=>{p.layers=[_ly('basic',{fx:[_fx('stretch',{amt:0.06}),_fx('filter',{morph:0,cut:7000,res:0.1})]},{parts:48,shape:2,bright:-0.2})];
    p.mods.env1={a:2,d:2800,s:0,r:2500};p.fx.reverb.on=1;p.fx.reverb.mix=0.32;p.fx.reverb.decay=4;}),
  _pp('Prime Choir',p=>{p.layers=[_ly('primes',{fx:[_fx('unison',{voices:5,cents:9,spread:0.9}),_fx('filter',{morph:0,cut:2600,res:0.25})]},{parts:40,tilt:1.1})];
    p.mods.env1={a:450,d:900,s:0.8,r:1400};p.routes=[{src:'lfo1',tgt:'layers.0.fx.1.cut',amt:0.12}];p.mods.lfo1.rate=0.35;p.fx.chorus.on=1;p.fx.reverb.on=1;p.fx.reverb.mix=0.4;p.fx.reverb.decay=6;p.master.budget=1600;}),
  _pp('Zeta Bells',p=>{p.layers=[_ly('zeta',{},{parts:40,tilt:0.9})];p.mods.env1={a:2,d:3200,s:0,r:3000};
    p.routes=[{src:'env1',tgt:'layers.0.gen.tilt',amt:-0.25}];p.fx.reverb.on=1;p.fx.reverb.mix=0.35;p.fx.delay.on=1;p.fx.delay.mix=0.18;}),
  _pp('Lorenz Breath',p=>{p.layers=[_ly('attractor',{fx:[_fx('filter',{morph:1,cut:1400,res:0.35})]},{system:0,parts:64,speed:0.6,window:3,tilt:0.6})];
    p.mods.env1={a:300,d:1200,s:0.8,r:1600};p.mods.chaos.speed=0.5;p.routes=[{src:'chaos',tgt:'layers.0.fx.0.cut',amt:0.25}];p.fx.delay.on=1;p.fx.reverb.on=1;p.fx.reverb.mix=0.35;}),
  _pp('Pi Organ',p=>{p.layers=[_ly('digits',{},{source:0,parts:24,tilt:0.55,scan:0})];p.mods.env1={a:6,d:100,s:1,r:120};p.fx.chorus.on=1;p.fx.chorus.mix=0.35;p.fx.reverb.on=1;p.fx.reverb.mix=0.2;}),
  _pp('e Drift',p=>{p.layers=[_ly('digits',{},{source:1,parts:32,tilt:0.7,scan:4})];p.mods.env1={a:120,d:400,s:0.9,r:900};p.fx.delay.on=1;p.fx.reverb.on=1;}),
  _pp('Formula Sweep',p=>{const L=_ly('formula',{},{parts:64});L.gen.expr='sin(h*0.35+time*3)^2/h';p.layers=[L];p.mods.env1={a:40,d:500,s:0.85,r:800};p.fx.reverb.on=1;p.fx.reverb.mix=0.3;}),
  _pp('Noise Wind',p=>{p.layers=[_ly('noise',{fx:[_fx('filter',{morph:1,cut:900,res:0.6})]},{parts:128,tilt:-0.3,rate:6,lo:0.5,hi:64})];p.mods.env1={a:900,d:1000,s:1,r:2500};
    p.routes=[{src:'noise',tgt:'layers.0.fx.0.cut',amt:0.3},{src:'lfo2',tgt:'layers.0.fx.0.morph',amt:0.15}];p.mods.noise.rate=0.4;p.fx.reverb.on=1;p.fx.reverb.mix=0.45;p.fx.reverb.decay=8;}),
  _pp('Pluck Bass',p=>{p.layers=[_ly('basic',{fx:[_fx('distort',{drive:0.4}),_fx('filter',{morph:0,cut:260,res:0.45})],oct:-1},{parts:64,shape:2})];
    p.mods.env1={a:2,d:600,s:0.6,r:150};p.mods.env2={a:1,d:260,s:0,r:120};p.routes=[{src:'env2',tgt:'layers.0.fx.1.cut',amt:0.45}];p.fx.comp.on=1;}),
  _pp('Pulse Width',p=>{p.layers=[_ly('shaping',{},{shape:2,parts:64,cfreq:0.2,depth:1})];p.mods.env1={a:10,d:300,s:0.8,r:400};
    p.routes=[{src:'lfo1',tgt:'layers.0.gen.cpos',amt:0.5},{src:'lfo2',tgt:'layers.0.gen.cfreq',amt:0.15}];p.mods.lfo1.rate=0.6;p.fx.chorus.on=1;}),
  _pp('Logistic Rain',p=>{p.layers=[_ly('attractor',{},{system:4,parts:40,speed:2,window:1,r:3.92,tilt:0.8})];p.mods.env1={a:2,d:400,s:0,r:350};
    p.arp.on=1;p.arp.mode=4;p.arp.rate=9;p.arp.oct=2;p.fx.delay.on=1;p.fx.delay.mix=0.25;p.fx.reverb.on=1;}),
  _pp('Twin Worlds Pad',p=>{p.layers=[_ly('basic',{vol:-9,fx:[_fx('unison',{voices:3,cents:10,spread:1}),_fx('filter',{morph:0,cut:3000,res:0.2})]},{parts:48}),
      _ly('zeta',{vol:-12,oct:1,pan:0},{parts:32,tilt:1})];
    p.mods.env1={a:700,d:1500,s:0.8,r:2200};p.mods.macro1.value=0.3;p.routes=[{src:'macro1',tgt:'layers.0.fx.1.morph',amt:0.6},{src:'lfo1',tgt:'layers.1.pan',amt:0.6}];p.mods.lfo1.rate=0.2;p.fx.reverb.on=1;p.fx.reverb.mix=0.4;p.master.budget=1600;}),
  _pp('Comb Strings',p=>{p.layers=[_ly('basic',{fx:[_fx('comb',{freq:600,depth:0.8}),_fx('detune',{cents:6})]},{parts:80,shape:2})];p.mods.env1={a:180,d:800,s:0.8,r:900};
    p.routes=[{src:'lfo1',tgt:'layers.0.fx.0.phase',amt:0.5}];p.mods.lfo1.rate=0.25;p.fx.reverb.on=1;}),
  _pp('Zeta Resonator',p=>{const body=_ly('draw',{vol:0,fx:[_fx('resonator',{src:1,mix:1})]},{parts:32});body.gen.bars=Array.from({length:32},(_,i)=>{const h=i+1;return Math.round(20*Math.max(Math.exp(-((h-3)**2)/2),0.8*Math.exp(-((h-8)**2)/3),0.6*Math.exp(-((h-15)**2)/6),0.08))/20;});
    p.layers=[_ly('zeta',{mute:1},{parts:64,tilt:0.4}),body];p.mods.env1={a:2,d:2600,s:0.1,r:1800};p.fx.reverb.on=1;p.fx.reverb.mix=0.3;}),
  _pp('Breathing Room',p=>{p.layers=[_ly('basic',{fx:[_fx('unison',{voices:3,cents:8,spread:0.9})]},{parts:64})];p.mods.env1={a:250,d:1200,s:0.7,r:1500};
    p.fx.filter.on=1;p.fx.filter.cut=500;p.fx.filter.res=0.3;p.fx.delay.on=1;p.fx.reverb.on=1;p.fx.reverb.mix=0.35;
    p.routes=[{src:'env1',tgt:'fx.filter.cut',amt:0.35,on:1,gmode:4},{src:'lfo2',tgt:'fx.delay.mix',amt:0.25,on:1}];p.mods.lfo2.rate=0.15;})
];
PRESETS.push(_pp('Bell Choir Module',p=>{const bells=PRESETS[1].layers[0],choir=PRESETS[2].layers[0];
    p.layers=[_ly('module',{},{gain:0})];p.layers[0].gen.layers=JSON.parse(JSON.stringify([bells,choir]));p.layers[0].gen.from='Glass Bells + Prime Choir';
    p.mods.env1={a:30,d:2500,s:0.5,r:2000};p.fx.reverb.on=1;p.fx.reverb.mix=0.35;p.master.budget=1800;}));
// loudness: master volume per preset so a 3-note chord peaks near -4 dBFS (measured offline)
const _LV={'Init Saw':-2,'Glass Bells':0.9,'Prime Choir':3.5,'Zeta Bells':-3.7,'Lorenz Breath':-0.9,'Pi Organ':-5.8,'e Drift':-4.5,'Formula Sweep':-3.1,'Noise Wind':0.5,'Pluck Bass':-9.7,'Pulse Width':-0.1,'Logistic Rain':5.7,'Twin Worlds Pad':1.1,'Comb Strings':1.4,'Zeta Resonator':-8.6,'Breathing Room':-2.9,'Bell Choir Module':-0.2};
for(const p of PRESETS)if(_LV[p.name]!==undefined)p.master.vol=_LV[p.name];
