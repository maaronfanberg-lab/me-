// ===== SPECTRA demo player: every sound below is made by the SPECTRA engine =====
// Pop pieces are original compositions in familiar styles (common chord progressions, new melodies). Debussy is the real score.
const NN={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
function nm(s){const m=/^([A-G][#b]?)(-?\d)$/.exec(s);return 12*(+m[2]+1)+NN[m[1]];}
const ns=a=>a.map(nm);
// ---------- instruments (SPECTRA patches; master effects are per track) ----------
function inst(fn){const p=newPatch();p.layers=[];fn(p);for(const k of AFX_ORDER)p.fx[k].on=0;p.master.vol=0;return p;}
function L(gen,o,g){const x=newLayer(gen);Object.assign(x.gen,g||{});initGen(x.gen);return Object.assign(x,o||{});}
function F(t,o){return Object.assign(newFx(t),o||{});}
const INST={
  piano:()=>inst(p=>{p.layers=[L('basic',{vol:-4,velsens:30,fx:[F('stretch',{amt:0.004}),F('filter',{morph:0,cut:1100,res:0.05,slope:0})]},{shape:2,parts:40,bright:-0.25})];
    p.mods.env1={a:2,d:3800,s:0,r:900};p.mods.env2={a:1,d:900,s:0.15,r:500};p.routes=[{src:'env2',tgt:'layers.0.fx.1.cut',amt:0.32,on:1},{src:'vel',tgt:'layers.0.fx.1.cut',amt:0.12,on:1}];p.master.poly=16;}),
  bass:()=>inst(p=>{p.layers=[L('basic',{vol:-3,velsens:12,fx:[F('filter',{morph:0,cut:380,res:0.3})]},{shape:2,parts:32}),L('basic',{vol:-8,velsens:12},{shape:0,parts:1})];
    p.mods.env1={a:3,d:420,s:0.6,r:110};p.mods.env2={a:1,d:180,s:0,r:100};p.routes=[{src:'env2',tgt:'layers.0.fx.0.cut',amt:0.3,on:1}];p.master.poly=2;}),
  pad:()=>inst(p=>{p.layers=[L('basic',{vol:-14,velsens:6,fx:[F('unison',{voices:3,cents:10,spread:0.9}),F('filter',{morph:0,cut:1700,res:0.15})]},{parts:40})];
    p.mods.env1={a:500,d:900,s:0.8,r:1100};p.routes=[{src:'lfo1',tgt:'layers.0.fx.1.cut',amt:0.06,on:1}];p.mods.lfo1.rate=0.25;p.master.poly=8;}),
  arp:()=>inst(p=>{p.layers=[L('shaping',{vol:-12,velsens:10,fx:[F('filter',{morph:0,cut:2600,res:0.25})]},{shape:2,parts:40,cfreq:0.18,depth:1})];
    p.mods.env1={a:2,d:230,s:0,r:90};p.routes=[{src:'lfo1',tgt:'layers.0.gen.cpos',amt:0.4,on:1}];p.mods.lfo1.rate=0.2;p.master.poly=6;}),
  lead:()=>inst(p=>{p.layers=[L('basic',{vol:-9,velsens:8,fx:[F('unison',{voices:2,cents:7,spread:0.5}),F('filter',{morph:0,cut:3200,res:0.2})]},{parts:48,bright:-0.1})];
    p.mods.env1={a:12,d:400,s:0.75,r:260};p.routes=[{src:'lfo2',tgt:'layers.0.pitch',amt:0.003,on:1}];p.mods.lfo2.rate=5.2;p.mods.lfo2.retrig=1;p.master.poly=3;}),
  glass:()=>inst(p=>{p.layers=[L('basic',{vol:-9,velsens:12,fx:[F('stretch',{amt:0.06}),F('filter',{morph:0,cut:6500,res:0.1})]},{parts:40,bright:-0.2})];p.mods.env1={a:1,d:900,s:0,r:250};p.master.poly=8;}),
  choir:()=>inst(p=>{p.layers=[L('primes',{vol:-10,velsens:6,fx:[F('unison',{voices:4,cents:8,spread:0.9}),F('filter',{morph:0,cut:2400,res:0.2})]},{parts:30,tilt:1.1})];
    p.mods.env1={a:300,d:900,s:0.85,r:900};p.master.poly=8;}),
  pluck:()=>inst(p=>{p.layers=[L('basic',{vol:-8,velsens:12,fx:[F('filter',{morph:0,cut:700,res:0.35})]},{parts:40})];p.mods.env1={a:1,d:520,s:0,r:200};p.mods.env2={a:1,d:190,s:0,r:120};
    p.routes=[{src:'env2',tgt:'layers.0.fx.0.cut',amt:0.4,on:1}];p.master.poly=6;}),
  // drums: key-zoned layers. 36 kick, 38 snare, 42 closed hat, 46 open hat
  drums:()=>inst(p=>{p.layers=[
      L('basic',{vol:0,velsens:14,keytrack:0,oct:-2,semi:-5,keyLo:36,keyHi:36,env:0},{shape:0,parts:1}),
      L('basic',{vol:-8,velsens:14,keytrack:0,oct:-1,semi:-1,keyLo:36,keyHi:36,env:1},{shape:2,parts:6}),
      L('noise',{vol:-7,velsens:14,keytrack:0,keyLo:38,keyHi:38,env:0,fx:[F('filter',{morph:1,cut:2400,res:0.05})]},{parts:96,tilt:-0.2,rate:40,lo:0.8,hi:30}),
      L('basic',{vol:-9,velsens:14,keytrack:0,semi:-6,keyLo:38,keyHi:38,env:1},{shape:1,parts:3}),
      L('noise',{vol:-14,velsens:16,keytrack:0,oct:2,keyLo:42,keyHi:46,env:1,fx:[F('filter',{morph:2,cut:7000,res:0.05})]},{parts:64,tilt:0,rate:60,lo:3,hi:18})];
    p.mods.env1={a:1,d:230,s:0,r:80};p.mods.env2={a:1,d:55,s:0,r:30};
    p.routes=[{src:'env2',tgt:'layers.0.pitch',amt:0.22,on:1}];p.master.poly=10;p.master.budget=900;})
};
// ---------- helpers ----------
function seq(arr){return arr;} // [beat, durBeats, note|array, vel]
function hits(bars,beatsPerBar,patternFn){const out=[];for(let b=0;b<bars;b++)for(const h of patternFn(b))out.push([b*beatsPerBar+h[0],h[1],h[2],h[3]]);return out;}
function master(o){const p=newPatch();for(const k of AFX_ORDER)p.fx[k].on=0;p.fx.comp.on=1;p.fx.comp.thr=-14;p.fx.comp.ratio=2.5;p.fx.comp.makeup=2;
  for(const k in o){p.fx[k]=Object.assign(p.fx[k],o[k],{on:1});}return p;}
// ---------- tracks ----------
const TRACKS=[];
// 1 — Debussy (real score)
TRACKS.push({id:'clair',title:'Clair de lune — Debussy',desc:'The real score, bars 1–14 (Suite bergamasque, 1905), played on a SPECTRA felt-piano patch.',
  build(){const ev=[];const q=60/116;// seconds per eighth (Andante: eighth = 116), gentle rubato: ritardando through the last bar
    const tm=e=>{let t=0;for(let i=0;i<e;i+=0.25){const slow=i>=117?1+0.5*(i-117)/9:(i<9?1.08:1);t+=0.25*q*slow;}return t;};
    for(const [s,e,v,m] of CLAIR){const vel=v===0?0.5:v===2?0.4:0.36;const bar=Math.floor(s/9);const cres=bar>=9&&bar<=11?0.08:0;ev.push([tm(s),tm(e),m,vel+cres]);}
    return {parts:[{inst:'piano',ev,sec:true}],fx:master({reverb:{mix:0.32,decay:3.6,pre:15}}),len:tm(126)+3};}});
// 2 — synthwave
TRACKS.push({id:'neon',title:'Neon Drive',desc:'Synthwave · 104 bpm · Am F C G. Pulse-width arpeggio, pumping bass, drums built from noise and sine partials.',
  build(){const bpm=104,B=16;const ch=[ns(['A3','C4','E4']),ns(['F3','A3','C4']),ns(['C4','E4','G4']),ns(['G3','B3','D4'])];const roots=ns(['A1','F1','C2','G1']);
    const drums=hits(B,4,b=>{const h=[];for(let i=0;i<8;i++)h.push([i/2,0.2,42,i%2?0.45:0.6]);h.push([0,0.3,36,1],[2,0.3,36,0.95]);if(b>=4){h.push([1,0.3,38,0.9],[3,0.3,38,0.9]);if(b%4===3)h.push([3.5,0.2,38,0.6]);}return h;});
    const bass=hits(B,4,b=>{const r=roots[b%4]+12;const h=[];for(let i=0;i<8;i++)h.push([i/2,0.42,r+(i%2?12:0),0.8]);return h;});
    const arp=hits(B,4,b=>{const c=ch[b%4].map(x=>x+12);const tones=[c[0],c[1],c[2],c[0]+12];const h=[];for(let i=0;i<16;i++)h.push([i/4,0.22,tones[i%4],0.55+(i%4===0?0.15:0)]);return h;});
    const pad=hits(B,4,b=>b>=4?[[0,3.9,ch[b%4],0.6]]:[]);
    const mel=[[0,1,'E5'],[1.5,0.5,'D5'],[2,2,'C5'],[4,1.5,'A4'],[6,1,'C5'],[7,1,'D5'],[8,1,'E5'],[9,1,'G5'],[10,1,'E5'],[11,1,'D5'],[12,4,'D5'],
      [16,1,'E5'],[17.5,0.5,'D5'],[18,2,'C5'],[20,1,'A4'],[21,1,'C5'],[22,1,'D5'],[23,1,'E5'],[24,2,'G5'],[26,1,'E5'],[27,1,'D5'],[28,2,'C5'],[30,2,'A4']];
    const lead=mel.map(([t,d,n])=>[32+t,d*0.95,nm(n),0.75]);
    return {bpm,parts:[{inst:'drums',ev:drums},{inst:'bass',ev:bass},{inst:'arp',ev:arp},{inst:'pad',ev:pad},{inst:'lead',ev:lead}],fx:master({delay:{time:432,fb:0.35,mix:0.18},reverb:{mix:0.22,decay:2.8}}),len:B*4*60/bpm+2.5};}});
// 3 — ballad
TRACKS.push({id:'ballad',title:'Sunday Ballad',desc:'Piano ballad · 72 bpm · C G Am F. Broken chords and an original melody on the felt piano.',
  build(){const bpm=72;const prog=['C','G','Am','F','C','G','F','C','F','G','C'];const V={C:ns(['C4','E4','G4']),G:ns(['B3','D4','G4']),Am:ns(['A3','C4','E4']),F:ns(['A3','C4','F4'])};const R={C:nm('C2'),G:nm('G1'),Am:nm('A1'),F:nm('F1')};
    const pno=[];prog.forEach((c,b)=>{const t=b*4;if(b===prog.length-1){pno.push([t,4,R[c],0.5],[t,4,R[c]+12,0.45]);V[c].forEach((n,i)=>pno.push([t+i*0.15,4,n,0.38]));return;}
      pno.push([t,3.9,R[c],0.5],[t,3.9,R[c]+12,0.42]);const v=V[c];const pat=[v[0],v[1],v[2],v[1],v[0]+12,v[1],v[2],v[1]];pat.forEach((n,i)=>pno.push([t+i*0.5,0.9,n,0.3]));});
    const mel=[[0,1,'E5'],[1,1,'G5'],[2,1,'A5'],[3,1,'G5'],[4,2,'D5'],[6,1,'B4'],[7,1,'D5'],[8,1,'C5'],[9,1,'E5'],[10,1,'A5'],[11,1,'G5'],[12,3,'F5'],[15,1,'E5'],
      [16,1,'E5'],[17,1,'G5'],[18,1,'C6'],[19,1,'B5'],[20,2,'B5'],[22,1,'A5'],[23,1,'G5'],[24,1,'A5'],[25,1,'G5'],[26,1,'F5'],[27,1,'E5'],[28,4,'E5'],
      [32,1,'F5'],[33,1,'A5'],[34,2,'C6'],[36,1,'B5'],[37,1,'D6'],[38,2,'B5'],[40,4,'C6']];
    const lead=mel.map(([t,d,n])=>[t,d*0.97,nm(n),0.55]);
    const pad=prog.map((c,b)=>[b*4,3.95,V[c],0.4]).filter((x,i)=>i>=4);
    return {bpm,parts:[{inst:'piano',ev:pno.concat(lead)},{inst:'pad',ev:pad}],fx:master({reverb:{mix:0.3,decay:3.2}}),len:prog.length*4*60/bpm+3};}});
// 4 — funk
TRACKS.push({id:'funk',title:'Funk Glass',desc:'Funk · 100 bpm · Em7 to A7 vamp. Syncopated bass, ghost-note snare, glass-bell stabs.',
  build(){const bpm=100,B=12;const drums=hits(B,4,b=>{const h=[];for(let i=0;i<16;i++)h.push([i/4,0.1,42,i%4===2?0.6:0.32]);h.push([0,0.3,36,1],[1.75,0.3,36,0.8],[2.5,0.3,36,0.9],[1,0.3,38,0.95],[3,0.3,38,0.95],[2.25,0.1,38,0.25],[3.75,0.1,38,0.3]);if(b%2===1)h.push([3.5,0.4,46,0.5]);return h;});
    const bassE=[[0,0.4,'E2'],[0.75,0.2,'E3'],[1.5,0.3,'D3'],[2,0.4,'E2'],[2.75,0.2,'G2'],[3,0.3,'A2'],[3.5,0.4,'B2']],bassA=[[0,0.4,'A1'],[0.75,0.2,'A2'],[1.5,0.3,'G2'],[2,0.4,'A1'],[2.75,0.2,'C#2'],[3,0.3,'E2'],[3.5,0.4,'G2']];
    const bass=hits(B,4,b=>(Math.floor(b/2)%2?bassA:bassE).map(([t,d,n])=>[t,d,nm(n),0.85]));
    const vE=ns(['G4','B4','D5','E5']),vA=ns(['G4','C#5','E5','A5']);const glass=hits(B,4,b=>{const v=Math.floor(b/2)%2?vA:vE;return [[1.5,0.2,v,0.7],[2.75,0.15,v,0.5],[3.5,0.2,v,0.65]];});
    return {bpm,parts:[{inst:'drums',ev:drums},{inst:'bass',ev:bass},{inst:'glass',ev:glass}],fx:master({reverb:{mix:0.15,decay:1.6},chorus:{mix:0.25}}),len:B*4*60/bpm+2};}});
// 5 — lo-fi
TRACKS.push({id:'lofi',title:'Lo-fi Window',desc:'Lo-fi · 76 bpm swung · Dm9 G13 Cmaj9 A7♭9. Jazzy seventh chords on the felt piano, lazy drums.',
  build(){const bpm=76,B=12;const sw=t=>{const f=t%1;return f>0.49&&f<0.51?t+0.17:t;};
    const V=[ns(['F4','A4','C5','E5']),ns(['F4','B4','E5']),ns(['E4','G4','B4','D5']),ns(['G4','Bb4','C#5','E5'])],R=ns(['D2','G1','C2','A1']);
    const pno=hits(B,4,b=>{const v=V[b%4];return [[0,1.4,v,0.4],[sw(2.5),1.3,v,0.33]];});
    const bass=hits(B,4,b=>{const r=R[b%4];return [[0,1.6,r+12,0.8],[sw(2.5),1.2,r+19,0.65]];});
    const drums=hits(B,4,b=>{const h=[[0,0.3,36,0.85],[sw(1.5),0.3,36,0.5],[2.25,0.3,36,0.6],[1,0.3,38,0.6],[3,0.3,38,0.62]];for(let i=0;i<8;i++)h.push([sw(i/2),0.1,42,i%2?0.25:0.35]);return h;});
    const mel=[[16,1.5,'A5'],[17.5,0.5,'G5'],[18,2,'E5'],[20,1,'F5'],[21,1,'E5'],[22,2,'D5'],[24,1.5,'E5'],[25.5,0.5,'G5'],[26,1,'B5'],[27,1,'A5'],[28,3,'G5'],
      [32,1,'A5'],[33,1,'C6'],[34,2,'A5'],[36,1.5,'G5'],[37.5,0.5,'F5'],[38,2,'D5'],[40,2,'E5'],[42,2,'D5'],[44,4,'C#5']];
    const lead=mel.map(([t,d,n])=>[sw(t),d*0.95,nm(n),0.48]);
    return {bpm,parts:[{inst:'drums',ev:drums},{inst:'bass',ev:bass},{inst:'piano',ev:pno.concat(lead)}],fx:master({filter:{type:0,cut:6500,res:0.05},reverb:{mix:0.26,decay:2.4}}),len:B*4*60/bpm+3};}});
// 6 — dance pop
TRACKS.push({id:'prime',title:'Prime Pop',desc:'Dance-pop · 118 bpm · D A Bm G. Four-on-the-floor, a choir made from prime-number partials, plucked hook.',
  build(){const bpm=118,B=16;const ch=[ns(['F#4','A4','D5']),ns(['E4','A4','C#5']),ns(['F#4','B4','D5']),ns(['D4','G4','B4'])],R=ns(['D2','A1','B1','G1']);
    const drums=hits(B,4,b=>{const h=[[0,0.3,36,1],[1,0.3,36,1],[2,0.3,36,1],[3,0.3,36,1]];if(b>=2){h.push([1,0.3,38,0.85],[3,0.3,38,0.85]);for(let i=0;i<4;i++)h.push([i+0.5,0.25,46,0.42]);}return h;});
    const bass=hits(B,4,b=>{const r=R[b%4]+12;return [0.5,1.5,2.5,3.5].map(t=>[t,0.4,r,0.85]);});
    const choir=hits(B,4,b=>[[0,3.95,ch[b%4],0.6]]);
    const hook=[[0,0.5,'F#5'],[1,0.5,'A5'],[1.5,0.5,'F#5'],[2.5,0.5,'E5'],[3,0.5,'D5'],[4,0.5,'E5'],[5,0.5,'F#5'],[6,0.5,'A5'],[7,0.5,'B5'],[7.5,0.5,'A5']];
    const pl=[];for(let r=1;r<8;r++)for(const [t,d,n] of hook)pl.push([r*8+t,d,nm(n),0.7]);
    return {bpm,parts:[{inst:'drums',ev:drums},{inst:'bass',ev:bass},{inst:'choir',ev:choir},{inst:'pluck',ev:pl}],fx:master({delay:{time:381,fb:0.3,mix:0.15},reverb:{mix:0.2,decay:2.2}}),len:B*4*60/bpm+2.5};}});
// mix gain per track: brings every track to about -18 dB RMS with peaks under the limiter (measured offline)
const TRACK_GAIN={clair:0.8,neon:0.25,ballad:0.75,funk:0.29,lofi:0.31,prime:0.28};
// ---------- events ----------
function trackEvents(tr){const T=tr.build();T.gain=TRACK_GAIN[tr.id]||1;const parts=T.parts.map(p=>{const out=[];const spb=T.bpm?60/T.bpm:1;
    for(const e of p.ev){const t0=p.sec?e[0]:e[0]*spb,t1=p.sec?e[1]:(e[0]+e[1])*spb;const notes=Array.isArray(e[2])?e[2]:[e[2]];for(const n of notes){out.push({t:t0,type:'on',note:n,vel:Math.min(1,e[3])},{t:t1,type:'off',note:n});}}
    out.sort((a,b)=>a.t-b.t||(a.type==='off'?-1:1));return {inst:p.inst,ev:out};});return {parts,fx:T.fx,len:T.len,gain:T.gain};}
async function renderTrackOffline(tr,opts){opts=opts||{};const T=trackEvents(tr);const sr=opts.sr||48000;const dur=opts.dur||T.len;const ctx=new OfflineAudioContext(2,Math.ceil(sr*dur),sr);await ctx.audioWorklet.addModule(workletURL());
  const mix=ctx.createGain();mix.gain.value=T.gain||1;for(const p of T.parts){const node=new AudioWorkletNode(ctx,'spectra',{numberOfInputs:0,numberOfOutputs:2,outputChannelCount:[2,FX_CH],processorOptions:{patch:INST[p.inst](),events:p.ev.filter(e=>e.t<dur).map(e=>Object.assign({},e,{f:Math.round(e.t*sr/128)*128})),report:false}});node.connect(mix,0);}
  buildFX(ctx,mix,T.fx,null);const b=await ctx.startRendering();return {L:b.getChannelData(0),R:b.getChannelData(1),sr,len:T.len,parts:T.parts.length};}
// live playback: one engine per part, all scheduled on the audio clock
const DEMO={nodes:[],G:null,timer:null,playing:null,reports:{}};
async function demoPlay(id,all){await startAudio();demoStop();const ctx=S.ctx;const tr=TRACKS.find(t=>t.id===id);const T=trackEvents(tr);const mix=ctx.createGain();mix.gain.value=T.gain;const t0=ctx.currentTime+0.35;const sr=ctx.sampleRate;
  DEMO.playing=id;DEMO.all=all;DEMO.reports={};
  T.parts.forEach((p,i)=>{const node=new AudioWorkletNode(ctx,'spectra',{numberOfInputs:0,numberOfOutputs:2,outputChannelCount:[2,FX_CH],processorOptions:{patch:INST[p.inst]()}});
    node.port.onmessage=e=>{if(e.data.type==='report')DEMO.reports[i]=e.data;};node.connect(mix,0);node.port.postMessage({type:'sched',events:p.ev.map(e=>Object.assign({},e,{f:Math.round((t0+e.t)*sr)}))});DEMO.nodes.push(node);});
  DEMO.G=buildFX(ctx,mix,T.fx,null);DEMO.mix=mix;DEMO.end=t0+T.len;
  DEMO.timer=setTimeout(()=>{const k=TRACKS.findIndex(t=>t.id===id);if(DEMO.all&&k+1<TRACKS.length)demoPlay(TRACKS[k+1].id,true);else demoStop();},(T.len+0.6)*1000);
  if(S.tab==='demo')render();}
function demoStop(){clearTimeout(DEMO.timer);for(const n of DEMO.nodes){try{n.port.postMessage({type:'panic'});n.disconnect();}catch(e){}}if(DEMO.G){try{DEMO.G.teardown();}catch(e){}}DEMO.nodes=[];DEMO.G=null;DEMO.playing=null;DEMO.reports={};if(S.tab==='demo')render();}
function demoReport(){const rs=Object.values(DEMO.reports);if(!rs.length)return null;let n=0;for(const r of rs)n+=r.spec.length;const spec=new Float32Array(n);let o=0;
  rs.forEach((r,i)=>{for(let j=0;j<r.spec.length;j+=3){spec[o]=i;spec[o+1]=r.spec[j+1];spec[o+2]=r.spec[j+2];o+=3;}});
  return {spec,load:rs.reduce((a,r)=>a+r.load,0),voices:rs.reduce((a,r)=>a+r.voices,0),partials:rs.reduce((a,r)=>a+r.partials,0),scale:Math.min(...rs.map(r=>r.scale)),guard:Math.min(...rs.map(r=>r.guard)),fxv:{}};}
function renderDemo(c){const s=section('Demo — press play');const top=el('div','tgs');const all=el('button','b w','▶ play all');all.addEventListener('click',()=>demoPlay(TRACKS[0].id,true));const st=el('button','b w x','■ stop');st.addEventListener('click',demoStop);top.append(all,st);s.append(top);
  for(const t of TRACKS){const b=el('button','pre'+(DEMO.playing===t.id?' playing':''));b.append(el('div','pt',(DEMO.playing===t.id?'♪ ':'▶ ')+t.title),el('div','hint',t.desc));b.addEventListener('click',()=>demoPlay(t.id,false));s.append(b);}
  s.append(el('div','hint','Every sound here is SPECTRA itself — no samples. The pop pieces are original songs written for this demo in familiar styles; Clair de lune is Debussy\'s actual score.'));c.append(s);
  const h=section('About');h.append(el('div','hint','SPECTRA is an additive synth: every sound is a sum of sine partials you can see in the top display. Each layer = one generator → spectral effects in order. Modulation: pick a source in MOD, tap ◎ next to any control. The true-math generators (Primes, Zeta zeros, Digits, Attractor) put the data itself into the partials — nothing quantized.'));c.append(h);}
