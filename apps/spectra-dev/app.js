// ===== SPECTRA UI =====
const $=s=>document.querySelector(s);
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
const LCOL=['#f2c14e','#e0475b','#3d7dd8','#3fb68b','#c86bdc','#f08a3c'];
const S={patch:null,ctx:null,node:null,fxg:null,tab:'layers',layer:0,assignSrc:'lfo1',report:null,octave:4,hold:false,held:new Set(),deferred:new Set(),samples:{},tidx:{},dirty:false,fxDirty:false,started:false};
function clone(o){return JSON.parse(JSON.stringify(o));}
// ---------- formatting ----------
function fmt(spec,v){if(spec.int)return String(Math.round(v));const u=spec.unit||'';const a=Math.abs(v);
  let s=a>=1000?(v/1000).toFixed(a>=10000?1:2)+'k':a>=100?v.toFixed(0):a>=10?v.toFixed(1):v.toFixed(2);return s+(u?' '+u:'');}
function stepVal(spec,v,dir,mult){if(spec.int)return Math.max(spec.min,Math.min(spec.max,Math.round(v)+dir*mult*(spec.step||1)));
  const n=toNorm(spec,v)+dir*mult/64;let nv=fromNorm(spec,n);const span=spec.max-spec.min;const q=spec.log?Math.pow(10,Math.floor(Math.log10(Math.max(1e-9,nv)))-2):span/1000;nv=Math.round(nv/q)*q;
  return Math.max(spec.min,Math.min(spec.max,+nv.toPrecision(6)));}
// ---------- change plumbing ----------
function changed(fxOnly,rebuild){if(fxOnly){S.fxDirty=rebuild?'rebuild':(S.fxDirty||'update');}else S.dirty=true;}
function flush(){
  if(S.dirty&&S.node){S.node.port.postMessage({type:'patch',patch:S.patch});if(S.fxg&&S.fxg.planSig!==JSON.stringify(fxModPlan(S.patch).map(p=>p.key)))S.fxDirty='rebuild';S.tidx={};targetList(S.patch).forEach((t,i)=>S.tidx[t.path]=i);}
  if(S.dirty&&!S.node){S.tidx={};targetList(S.patch).forEach((t,i)=>S.tidx[t.path]=i);}
  S.dirty=false;
  if(S.fxDirty&&S.ctx){if(S.fxDirty==='rebuild')S.fxg=buildFX(S.ctx,S.node,S.patch,S.fxg);else{for(const k of AFX_ORDER)if(S.patch.fx[k].on&&!updateFX(S.ctx,S.fxg,k,S.patch.fx[k])){S.fxg=buildFX(S.ctx,S.node,S.patch,S.fxg);break;}}S.fxSig=JSON.stringify(S.patch.fx);}
  S.fxDirty=false;
}
let fxTimer=null;function fxChanged(k,needsRebuild){clearTimeout(fxTimer);if(needsRebuild){fxTimer=setTimeout(()=>{changed(true,true);},180);}else changed(true,false);}
// ---------- audio ----------
async function startAudio(){
  if(S.started)return;S.started=true;
  try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch(e){}
  try{const a=$('#unlock');a.play().catch(()=>{});}catch(e){}
  const ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});S.ctx=ctx;
  await ctx.audioWorklet.addModule(workletURL());
  S.node=new AudioWorkletNode(ctx,'spectra',{numberOfInputs:0,numberOfOutputs:2,outputChannelCount:[2,FX_CH],processorOptions:{patch:clone(S.patch)}});
  S.node.port.onmessage=e=>{if(e.data.type==='report')S.report=e.data;else if(e.data.type==='pong')S.pong=e.data.h;};
  for(const id in S.samples)S.node.port.postMessage({type:'sample',id,data:S.samples[id]});
  S.fxg=buildFX(ctx,S.node,S.patch,null);
  if(ctx.state!=='running')await ctx.resume();
  $('#power').classList.add('on');$('#power').textContent='ON';
}
function send(m){if(S.node)S.node.port.postMessage(m);}
// ---------- controls ----------
function holdRepeat(btn,fn){let t=null,iv=null,x0=0,y0=0,rep=false;
  const stop=()=>{clearTimeout(t);clearInterval(iv);t=iv=null;};
  btn.addEventListener('pointerdown',e=>{rep=false;x0=e.clientX;y0=e.clientY;stop();t=setTimeout(()=>{rep=true;let n=0;iv=setInterval(()=>{n++;fn(n>12?4:1);},70);},450);});
  btn.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x0,e.clientY-y0)>10)stop();});
  ['pointerup','pointercancel','pointerleave'].forEach(ev=>btn.addEventListener(ev,stop));
  btn.addEventListener('click',e=>{if(rep){rep=false;return;}fn(1);});
}
// numeric row. obj[key] holds value. path (optional) = modulation target path
function numRow(label,spec,obj,key,onChange,path){
  const r=el('div','row');const lab=el('span','lab',label);const minus=el('button','b','−'),val=el('button','val'),plus=el('button','b','+');
  const bar=el('div','mbar');const base=el('i','base'),live=el('i','live');bar.append(base,live);
  const upd=()=>{val.textContent=fmt(spec,obj[key]);base.style.left=(toNorm(spec,obj[key])*100)+'%';};
  const bump=(d,m)=>{obj[key]=stepVal(spec,obj[key],d,m);upd();onChange();};
  holdRepeat(minus,m=>bump(-1,m));holdRepeat(plus,m=>bump(1,m));
  val.addEventListener('click',()=>{const s=prompt(label+' ('+fmt(spec,spec.min)+' … '+fmt(spec,spec.max)+')',String(+(+obj[key]).toPrecision(6)));if(s===null)return;const v=parseFloat(s);if(!isFinite(v))return;
    obj[key]=Math.max(spec.min,Math.min(spec.max,spec.int?Math.round(v):v));upd();onChange();});
  r.append(lab,minus,val,plus);
  if(path){const ma=el('button','b ma','◎');ma.title='modulate with selected source';ma.addEventListener('click',()=>{const src=S.assignSrc;S.patch.routes.push({src,tgt:path,amt:0.25,on:1});changed();if(/^fx\./.test(path))changed(true,false);render();});r.append(ma);r.dataset.path=path;}
  r.append(bar);upd();r._upd=upd;r._spec=spec;r._live=live;
  // inline routes into this target
  if(path){const rs=S.patch.routes.filter(x=>x.tgt===path);if(rs.length){const box=el('div','inroutes');for(const rt of rs){box.append(routeRow(rt,true));}r.append(box);}}
  return r;
}
function optRow(label,spec,obj,key,onChange){const r=el('div','row');r.append(el('span','lab',label));const s=el('select','sel');spec.opts.forEach((o,i)=>{const op=el('option','',o);op.value=i;s.append(op);});s.value=obj[key];
  s.addEventListener('change',()=>{obj[key]=+s.value;onChange();});r.append(s);return r;}
function toggle(label,obj,key,onChange,cls){const b=el('button','tg'+(cls?' '+cls:''),label);const u=()=>b.classList.toggle('on',!!obj[key]);u();b.addEventListener('click',()=>{obj[key]=obj[key]?0:1;u();onChange();});return b;}
function specRows(container,specs,obj,onChange,pathPrefix,onOpt){for(const k in specs){const sp=specs[k];if(sp.opts)container.append(optRow(k,sp,obj,k,onOpt||onChange));else container.append(numRow(k,sp,obj,k,onChange,pathPrefix?pathPrefix+'.'+k:null));}}
function section(title,cls){const s=el('div','sec'+(cls?' '+cls:''));const h=el('div','sech');h.append(el('span','',title));s.append(h);s._h=h;return s;}
// tap-only bar editor (no drag): tap a column to set its height
function barEditor(values,n,color,onChange){const c=el('canvas','bars');c.height=110;let x0,y0,t0;
  const draw=()=>{const w=c.width=c.clientWidth*devicePixelRatio||300;const h=c.height=110*devicePixelRatio;const g=c.getContext('2d');g.clearRect(0,0,w,h);const bw=w/n;
    for(let i=0;i<n;i++){const v=values[i]||0;g.fillStyle=color;g.fillRect(i*bw+1,h*(1-v),bw-2,h*v);g.fillStyle='#ffffff22';g.fillRect(i*bw+1,0,bw-2,1);}};
  c.addEventListener('pointerdown',e=>{x0=e.clientX;y0=e.clientY;t0=Date.now();});
  c.addEventListener('pointerup',e=>{if(Math.hypot(e.clientX-x0,e.clientY-y0)>10||Date.now()-t0>600)return;const r=c.getBoundingClientRect();const i=Math.floor((e.clientX-r.left)/r.width*n);const v=1-(e.clientY-r.top)/r.height;
    if(i>=0&&i<n){values[i]=Math.max(0,Math.min(1,Math.round(v*20)/20));draw();onChange();}});
  c._draw=draw;requestAnimationFrame(draw);return c;}
// ---------- route rows ----------
function routeRow(rt,compact){const r=el('div','route');const s=el('select','sel');MOD_SOURCES.forEach(m=>{const o=el('option','',m);o.value=m;s.append(o);});s.value=rt.src;s.addEventListener('change',()=>{rt.src=s.value;changed();});
  const meter=el('span','meter');meter.dataset.src=rt.src;r.append(meter);
  r.append(s);
  const ri=S.patch.routes.indexOf(rt);
  if(!compact){const t=el('select','sel tgt');const opts=targetList(S.patch).concat(fxTargets(),S.patch.routes.map((q,qi)=>({path:`routes.${qi}.amt`,label:`route ${qi+1} amount (${q.src}→${q.tgt.split('.').slice(-1)[0]})`})).filter(o=>o.path!==`routes.${ri}.amt`));
    for(const x of opts){const o=el('option','',x.label);o.value=x.path;t.append(o);}t.value=rt.tgt;t.addEventListener('change',()=>{rt.tgt=t.value;changed();changed(true,false);render();});r.append(t);}
  const spec=P(-1,1,0);const a=numRow(compact?'amt':'amt (route '+(ri+1)+')',spec,rt,'amt',()=>{changed();changed(true,false);},`routes.${ri}.amt`);a.classList.add('amt');r.append(a);
  if(/^fx\./.test(rt.tgt)&&!GLOBAL_SOURCES.includes(rt.src)){if(rt.gmode===undefined)rt.gmode=0;r.append(optRow('voices →',{opts:GMODES},rt,'gmode',()=>changed()));}
  const on=toggle('on',rt,'on',()=>changed());if(rt.on===undefined){rt.on=1;on.classList.add('on');}r.append(on);
  const del=el('button','b x','✕');del.addEventListener('click',()=>{deleteRoute(S.patch.routes.indexOf(rt));changed();changed(true,false);render();});r.append(del);return r;}
function deleteRoute(i){S.patch.routes.splice(i,1);S.patch.routes=S.patch.routes.filter(q=>q.tgt!==`routes.${i}.amt`).map(q=>{const m=/^routes\.(\d+)\.amt$/.exec(q.tgt);if(m&&+m[1]>i)q.tgt=`routes.${+m[1]-1}.amt`;return q;});}
// ---------- tabs ----------
function render(){const c=$('#content');const st=c.scrollTop;c.innerHTML='';
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===S.tab));
  ({layers:renderLayers,mod:renderMod,fx:renderFX,play:renderPlay,presets:renderPresets,demo:renderDemo})[S.tab](c);c.scrollTop=st;flush();}
function renderLayers(c){
  const P_=S.patch;if(S.layer>=P_.layers.length)S.layer=0;
  const chips=el('div','chips');P_.layers.forEach((L,i)=>{const b=el('button','chip'+(i===S.layer?' on':''),'L'+(i+1)+' '+GEN_TYPES[L.gen.type].label);b.style.borderColor=LCOL[i%6];b.addEventListener('click',()=>{S.layer=i;render();});chips.append(b);});
  if(P_.layers.length<6){const add=el('button','chip add','+ layer');add.addEventListener('click',()=>{P_.layers.push(newLayer('basic'));S.layer=P_.layers.length-1;changed();render();});chips.append(add);}
  c.append(chips);
  const L=P_.layers[S.layer],li=S.layer;const ch=()=>changed();
  const head=section('Layer '+(li+1));head.style.borderLeftColor=LCOL[li%6];
  const tg=el('div','tgs');tg.append(toggle('on',L,'on',ch),toggle('mute',L,'mute',ch),toggle('solo',L,'solo',ch));
  const dup=el('button','b w','dup');dup.addEventListener('click',()=>{if(P_.layers.length>=6)return;const cpy=clone(L);P_.layers.splice(li+1,0,cpy);fixRoutesInsert(li+1);S.layer=li+1;changed();render();});
  const del=el('button','b w','del');del.addEventListener('click',()=>{if(P_.layers.length<=1)return;P_.layers.splice(li,1);fixRoutesDelete(li);S.layer=Math.max(0,li-1);changed();render();});
  tg.append(dup,del);head.append(tg);
  for(const k of ['vol','pan','pitch','oct','semi','cents','velsens','keyLo','keyHi'])head.append(numRow(k,LAYER_P[k],L,k,ch,['vol','pan','pitch','cents','velsens'].includes(k)?`layers.${li}.${k}`:null));
  head.append(optRow('keytrack',LAYER_P.keytrack,L,'keytrack',ch),optRow('envelope',LAYER_P.env,L,'env',ch));
  // generator
  const gs=section('Generator');const gsel=el('select','sel big');for(const k in GEN_TYPES){const o=el('option','',GEN_TYPES[k].label);o.value=k;gsel.append(o);}gsel.value=L.gen.type;
  gsel.addEventListener('change',()=>{const t=gsel.value;L.gen=Object.assign({type:t},defaults(GEN_TYPES[t].p));initGen(L.gen);S.patch.routes=S.patch.routes.filter(r=>!r.tgt.startsWith(`layers.${li}.gen.`));changed();render();});
  gs._h.append(gsel);initGen(L.gen);
  specRows(gs,GEN_TYPES[L.gen.type].p,L.gen,ch,`layers.${li}.gen`);
  if(L.gen.type==='draw'){const ed=barEditor(L.gen.bars,32,LCOL[li%6],ch);gs.append(ed);const row=el('div','tgs');
    const acts={'1/h':i=>1/(i+1),'odd':i=>i%2===0?1/(i+1):0,'flat':i=>0.5,'clear':i=>0};for(const k in acts){const b=el('button','b w',k);b.addEventListener('click',()=>{for(let i=0;i<32;i++)L.gen.bars[i]=acts[k](i);ed._draw();ch();});row.append(b);}
    const rnd=el('button','b w','random');rnd.addEventListener('click',()=>{const r=seeded((S.patch.master.seed*1000)+(L.gen.rs=(L.gen.rs||0)+1));for(let i=0;i<32;i++)L.gen.bars[i]=Math.round(r()*20)/20;ed._draw();ch();});row.append(rnd);gs.append(row);}
  if(L.gen.type==='formula')gs.append(exprBox(L.gen,'expr','amplitude of harmonic h  —  vars: h time freq vel note key rnd x y z m1 m2 vi vc rtime gtime',ch));
  if(L.gen.type==='sample')gs.append(sampleBox(L,li));
  if(L.gen.type==='wavetable')gs.append(wavetableBox(L));
  if(L.gen.type==='route'||L.gen.type==='mixer')gs.append(el('div','hint','src = layer number. The source layer\'s spectrum (after its effects, times its volume) is copied here. Mute the source to hear only this copy.'));
  if(L.gen.type==='module')gs.append(moduleBox(L,li));
  if(L.gen.type==='primes'||L.gen.type==='zeta'||L.gen.type==='digits')gs.append(dataNote(L.gen));
  // fx chain
  const fs=section('Spectral effects (in order)');
  L.fx.forEach((F,fi)=>{const b=el('div','blk');const h=el('div','blkh');h.append(el('span','',(fi+1)+'. '+FX_TYPES[F.type].label));
    const on=toggle('on',F,'on',ch);const up=el('button','b','↑'),dn=el('button','b','↓'),x=el('button','b x','✕');
    up.addEventListener('click',()=>{if(fi>0){[L.fx[fi-1],L.fx[fi]]=[L.fx[fi],L.fx[fi-1]];swapFxRoutes(li,fi,fi-1);changed();render();}});
    dn.addEventListener('click',()=>{if(fi<L.fx.length-1){[L.fx[fi+1],L.fx[fi]]=[L.fx[fi],L.fx[fi+1]];swapFxRoutes(li,fi,fi+1);changed();render();}});
    x.addEventListener('click',()=>{L.fx.splice(fi,1);dropFxRoutes(li,fi);changed();render();});
    h.append(on,up,dn,x);b.append(h);specRows(b,FX_TYPES[F.type].p,F,ch,`layers.${li}.fx.${fi}`);
    if(F.type==='ffx'){if(F.expr===undefined)F.expr='a*(1+0.5*sin(h*0.8-time*4))';b.append(exprBox(F,'expr','new amplitude from input a — vars: a h time freq(partial Hz) vel note key rnd x y z m1 m2',ch));}
    if(F.type==='filter')b.append(el('div','hint','morph: 0 low-pass · 1 band-pass · 2 high-pass · 3 notch'));
    if(F.type==='chain')b.append(chainBox(F,li,fi));
    if(F.type==='sidechain')b.append(el('div','hint','src layer\'s spectral shape becomes this layer\'s filter.'));
    if(F.type==='resonator')b.append(el('div','hint','this layer becomes a resonant body; src layer\'s partials excite it.'));
    fs.append(b);});
  const addRow=el('div','row');const asel=el('select','sel');const o0=el('option','','+ add spectral effect…');o0.value='';asel.append(o0);for(const k in FX_TYPES){const o=el('option','',FX_TYPES[k].label);o.value=k;asel.append(o);}
  asel.addEventListener('change',()=>{if(!asel.value)return;L.fx.push(newFx(asel.value));changed();render();});addRow.append(asel);fs.append(addRow);
  c.append(head,gs,fs);
}
function initGen(g){if(g.type==='draw'&&!g.bars)g.bars=Array.from({length:32},(_,i)=>Math.round(20/(i+1))/20);if(g.type==='formula'&&!g.expr)g.expr='sin(h*0.5+time*2)^2/h';}
function dataNote(g){const d=el('div','hint');
  if(g.type==='primes')d.textContent=g.mode===0?`partials at p/${PRIMES[g.offset]}: `+PRIMES.slice(g.offset,g.offset+8).map(p=>(p/PRIMES[g.offset]).toFixed(3)).join(' · ')+' …':'only prime-numbered harmonics: 1 · '+PRIMES.slice(g.offset,g.offset+8).join(' · ')+' …';
  if(g.type==='zeta')d.textContent='ratios γₖ/γ₁ of Riemann zeta zeros: '+ZETA.slice(g.offset,g.offset+6).map(z=>(z/ZETA[g.offset]).toFixed(4)).join(' · ')+' …';
  if(g.type==='digits')d.textContent=(g.source?'e':'π')+' digits → harmonic levels: '+(g.source?E_D:PI_D).slice(g.offset,g.offset+24);
  return d;}
function exprBox(obj,key,hint,ch){const w=el('div','expr');const ta=el('textarea','ta');ta.value=obj[key];ta.rows=2;ta.setAttribute('autocapitalize','off');ta.setAttribute('autocorrect','off');ta.spellcheck=false;
  const msg=el('div','hint',hint);const ap=el('button','b w','apply');ap.addEventListener('click',()=>{const r=compileExpr(ta.value);if(r.ok){obj[key]=ta.value;msg.textContent='✓ applied';msg.className='hint ok';ch();flush();}else{msg.textContent='✗ '+r.err;msg.className='hint err';}});
  w.append(ta,ap,msg);return w;}
function sampleBox(L,li){const w=el('div','expr');const inp=el('input');inp.type='file';inp.accept='audio/*';inp.style.display='none';const b=el('button','b w','load audio file…');const msg=el('div','hint',L.gen.sampleId&&S.samples[L.gen.sampleId]?sampleInfo(S.samples[L.gen.sampleId]):'no sample yet — a single held note works best');
  b.addEventListener('click',()=>inp.click());
  inp.addEventListener('change',async()=>{const f=inp.files[0];if(!f)return;msg.textContent='analysing…';try{const ab=await f.arrayBuffer();const ac=S.ctx||new OfflineAudioContext(1,1,48000);const buf=await ac.decodeAudioData(ab);
      const A=analyzeSample(buf,64,0.02);if(A.err){msg.textContent=A.err;return;}const id='s'+Date.now();S.samples[id]={f0:A.f0,H:A.H,hop:A.hop,frames:A.frames};L.gen.sampleId=id;L.gen.sampleData=packSample(S.samples[id]);L.gen.sampleName=f.name;
      send({type:'sample',id,data:S.samples[id]});msg.textContent=sampleInfo(S.samples[id])+' — '+f.name;changed();}catch(e){msg.textContent='could not read: '+e.message;}});
  w.append(b,inp,msg);return w;}
// decode at the file's own rate so single-cycle frame boundaries are not moved by resampling
function wavRate(ab){try{const d=new DataView(ab);if(d.getUint32(0,false)===0x52494646&&d.getUint32(8,false)===0x57415645){let o=12;while(o+8<=d.byteLength){const id=d.getUint32(o,false),sz=d.getUint32(o+4,true);if(id===0x666d7420)return d.getUint32(o+12,true);o+=8+sz+(sz&1);}}}catch(e){}return 0;}
function wavetableBox(L){const w=el('div','expr');const inp=el('input');inp.type='file';inp.accept='audio/*';inp.style.display='none';const b=el('button','b w','load wavetable (.wav)…');
  const msg=el('div','hint',L.gen.sampleId&&S.samples[L.gen.sampleId]?`${S.samples[L.gen.sampleId].frames.length/S.samples[L.gen.sampleId].H} frames`:'single-cycle frames of 2048 samples (Serum-style tables work)');
  b.addEventListener('click',()=>inp.click());
  inp.addEventListener('change',async()=>{const f=inp.files[0];if(!f)return;msg.textContent='reading…';try{const ab=await f.arrayBuffer();const fsr=wavRate(ab);const ac=new OfflineAudioContext(1,1,fsr||48000);const buf=await ac.decodeAudioData(ab);
      const A=analyzeWavetable(buf,2048,256);const id='w'+Date.now();S.samples[id]={f0:0,H:A.H,hop:0,frames:A.frames};L.gen.sampleId=id;L.gen.sampleData=packSample(S.samples[id]);L.gen.sampleName=f.name;
      send({type:'sample',id,data:S.samples[id]});msg.textContent=`${A.F} frames · ${A.H} harmonics — ${f.name}`;changed();}catch(e){msg.textContent='could not read: '+e.message;}});
  w.append(b,inp,msg);return w;}
function chainBox(F,li,fi){const w=el('div','expr');const sel=el('select','sel');const o0=el('option','','load effect chain from preset…');o0.value='';sel.append(o0);
  const all=[];const add=(tag,p)=>p.layers.forEach((L,i)=>{if(L.fx&&L.fx.some(x=>x.type!=='chain'))all.push([tag+p.name+'#'+i,p.name+' · L'+(i+1)+': '+L.fx.map(x=>FX_TYPES[x.type].label).join(' → '),L.fx]);});
  PRESETS.forEach(p=>add('b:',p));const u=userPresets();for(const n in u)add('u:',u[n]);for(const [k,lab] of all){const o=el('option','',lab);o.value=k;sel.append(o);}
  sel.addEventListener('change',()=>{const hit=all.find(x=>x[0]===sel.value);if(!hit)return;F.chain=clone(hit[2]).filter(x=>x.type!=='chain').map(x=>Object.assign(newFx(x.type),x));
    S.patch.routes=S.patch.routes.filter(r=>!r.tgt.startsWith(`layers.${li}.fx.${fi}.chain.`));changed();render();});w.append(sel);
  const ch=F.chain||[];if(!ch.length)w.append(el('div','hint','empty — load any preset layer\'s effect chain to run it as one block here'));
  ch.forEach((G,ci)=>{const box=el('div','blk');const h=el('div','blkh');h.append(el('span','',`${fi+1}.${ci+1} ${FX_TYPES[G.type].label}`));h.append(toggle('on',G,'on',()=>changed()));box.append(h);
    specRows(box,FX_TYPES[G.type].p,G,()=>changed(),`layers.${li}.fx.${fi}.chain.${ci}`);w.append(box);});return w;}
function moduleBox(L,li){const w=el('div','expr');const sel=el('select','sel');const o0=el('option','','load module from preset…');o0.value='';sel.append(o0);
  const all=PRESETS.map(p=>['b:'+p.name,p]);const u=userPresets();for(const n in u)all.push(['u:'+n,u[n]]);for(const [k,p] of all){const o=el('option','',(k[0]==='u'?'★ ':'')+p.name);o.value=k;sel.append(o);}
  sel.addEventListener('change',()=>{const hit=all.find(x=>x[0]===sel.value);if(!hit)return;L.gen.layers=clone(hit[1].layers).map(x=>migrate({layers:[x]}).layers[0]);L.gen.from=hit[1].name;
    S.patch.routes=S.patch.routes.filter(r=>!r.tgt.startsWith(`layers.${li}.gen.layers.`));changed();render();});w.append(sel);
  const subs=L.gen.layers||[];w.append(el('div','hint',subs.length?`module “${L.gen.from||''}”: ${subs.length} inner layer(s). Its envelopes come from this layer.`:'empty — load a preset (built-in or saved) to use its layers inside this one'));
  subs.forEach((Sx,si)=>{const box=el('div','blk');const h=el('div','blkh');h.append(el('span','',`m${si+1}. ${GEN_TYPES[Sx.gen.type].label}${Sx.fx.length?' + '+Sx.fx.map(f=>FX_TYPES[f.type].label).join(' → '):''}`));
    const on=toggle('on',Sx,'on',()=>changed());const x=el('button','b x','✕');x.addEventListener('click',()=>{subs.splice(si,1);S.patch.routes=S.patch.routes.filter(r=>!r.tgt.startsWith(`layers.${li}.gen.layers.`));changed();render();});
    h.append(on,x);box.append(h);for(const k of ['vol','pan','pitch'])box.append(numRow(k,LAYER_P[k],Sx,k,()=>changed(),`layers.${li}.gen.layers.${si}.${k}`));w.append(box);});
  return w;}
function sampleInfo(s){return `pitch ${s.f0.toFixed(1)} Hz · ${s.frames.length/s.H} frames · ${s.H} harmonics`;}
function packSample(s){const q=new Uint8Array(s.frames.length);for(let i=0;i<q.length;i++){const d=20*Math.log10(s.frames[i]+1e-9);q[i]=Math.max(0,Math.min(255,Math.round((d+96)/96*255)));}
  let bin='';for(let i=0;i<q.length;i++)bin+=String.fromCharCode(q[i]);return {f0:s.f0,H:s.H,hop:s.hop,q:btoa(bin)};}
function unpackSample(p){const bin=atob(p.q);const fr=new Float32Array(bin.length);for(let i=0;i<bin.length;i++){const q=bin.charCodeAt(i);fr[i]=q===0?0:Math.pow(10,(q/255*96-96)/20);}return {f0:p.f0,H:p.H,hop:p.hop,frames:fr};}
// route index maintenance when layers/blocks move
function remapRoutes(fn){S.patch.routes=S.patch.routes.map(r=>{const t=fn(r.tgt);return t?Object.assign(r,{tgt:t}):null;}).filter(Boolean);}
function fixSrcRefs(fn){for(const L of S.patch.layers){for(const k of ['src','srcA','srcB'])if(L.gen[k]!==undefined&&GEN_TYPES[L.gen.type].p[k])L.gen[k]=fn(L.gen[k]);for(const F of L.fx)if(F.src!==undefined)F.src=fn(F.src);}}
function fixRoutesInsert(at){fixSrcRefs(v=>v-1>=at?v+1:v);remapRoutes(t=>{const m=t.match(/^layers\.(\d+)\.(.*)$/);if(!m)return t;const i=+m[1];return `layers.${i>=at?i+1:i}.${m[2]}`;});}
function fixRoutesDelete(at){fixSrcRefs(v=>v-1>at?v-1:v);remapRoutes(t=>{const m=t.match(/^layers\.(\d+)\.(.*)$/);if(!m)return t;const i=+m[1];if(i===at)return null;return `layers.${i>at?i-1:i}.${m[2]}`;});}
function swapFxRoutes(li,a,b){remapRoutes(t=>{const m=t.match(/^layers\.(\d+)\.fx\.(\d+)\.(.*)$/);if(!m||+m[1]!==li)return t;const f=+m[2];return `layers.${li}.fx.${f===a?b:f===b?a:f}.${m[3]}`;});}
function dropFxRoutes(li,fi){remapRoutes(t=>{const m=t.match(/^layers\.(\d+)\.fx\.(\d+)\.(.*)$/);if(!m||+m[1]!==li)return t;const f=+m[2];if(f===fi)return null;return `layers.${li}.fx.${f>fi?f-1:f}.${m[3]}`;});}
function renderMod(c){const M=S.patch.mods;const ch=()=>changed();
  const src=section('Assign source  (then tap ◎ on any control)');const chips=el('div','chips');
  MOD_SOURCES.forEach(m=>{const b=el('button','chip'+(m===S.assignSrc?' on':''));b.append(el('span','',m));const mt=el('span','meter');mt.dataset.src=m;b.append(mt);b.addEventListener('click',()=>{S.assignSrc=m;render();});chips.append(b);});src.append(chips);c.append(src);
  const rs=section('Routes ('+S.patch.routes.length+')');for(const rt of S.patch.routes)rs.append(routeRow(rt,false));
  const add=el('button','b w','+ route');add.addEventListener('click',()=>{const t=targetList(S.patch)[0];S.patch.routes.push({src:S.assignSrc,tgt:t.path,amt:0.25,on:1});changed();render();});rs.append(add);c.append(rs);
  for(const k of ['env1','env2']){const s=section(k.toUpperCase()+' — ADSR');specRows(s,ENV_P,M[k],ch);c.append(s);}
  for(const k of ['lfo1','lfo2']){const s=section(k.toUpperCase());specRows(s,LFO_P,M[k],ch);c.append(s);}
  const cs=section('CHAOS (live attractor)');specRows(cs,CHAOS_P,M.chaos,ch);c.append(cs);
  const ms=section('MSEG — 16 steps (tap to set)');ms.append(barEditor(M.mseg.steps,16,'#c86bdc',ch));specRows(ms,MSEG_P,M.mseg,ch);c.append(ms);
  const ns=section('NOISE (smooth random)');specRows(ns,NOISE_P,M.noise,ch);c.append(ns);
  const mc=section('MACROS');mc.append(numRow('macro1',MACRO_P.value,M.macro1,'value',ch),numRow('macro2',MACRO_P.value,M.macro2,'value',ch));c.append(mc);
  c.append(el('div','hint','touchY = finger slide up/down on a held key · press = touch force (3D-Touch phones)'));
}
function renderFX(c){c.append(el('div','hint','◎ modulates with the selected source. Per-note sources (envelopes, velocity…) combine across sounding notes by the route\'s “voices →” mode.'));for(const k of AFX_ORDER){const P_=S.patch.fx[k];const s=section(AFX[k].label);const on=toggle('on',P_,'on',()=>changed(true,true));s._h.append(on);
  const oc=()=>fxChanged(k,['drive','reverb','chorus','ring'].includes(k)||(k==='flanger'||k==='phaser'));for(const pn in AFX[k].p){const sp=AFX[k].p[pn];if(sp.opts)s.append(optRow(pn,sp,P_,pn,()=>fxChanged(k,true)));else s.append(numRow(pn,sp,P_,pn,oc,FX_MOD[k].includes(pn)?`fx.${k}.${pn}`:null));}c.append(s);}
  c.append(el('div','hint','A safety limiter is always on at the end of the chain.'));}
function renderPlay(c){const ch=()=>changed();const m=section('Master');specRows(m,MASTER_P,S.patch.master,ch);
  m.append(el('div','hint','budget = max partials sounding at once (all voices). guard = automatically lowers it if this phone runs out of time; the top bar shows when it does.'));c.append(m);
  const a=section('Arpeggiator');specRows(a,ARP_P,S.patch.arp,ch);c.append(a);
  const bm=section('This phone');const msg=el('div','hint',S.bench?S.bench:'Measures how many partials this phone can play live, then suggests a budget.');const go=el('button','b w','measure');
  go.addEventListener('click',async()=>{go.disabled=true;msg.textContent='measuring… (about 5 s)';try{const r=await benchPhone();S.bench=`${r.partials} partials ran at ${r.rtf.toFixed(2)}× real time → suggested budget ${r.budget}`;msg.textContent=S.bench;
      const use=el('button','b w','use '+r.budget);use.addEventListener('click',()=>{S.patch.master.budget=r.budget;changed();render();});bm.append(use);}catch(e){msg.textContent='could not measure: '+e.message;}go.disabled=false;});
  bm.append(msg,go);c.append(bm);}
async function benchPhone(){const p=newPatch();p.layers=[Object.assign(newLayer('basic'),{fx:[newFx('unison')]}),newLayer('zeta')];p.layers[0].gen.parts=100;p.master.budget=6000;p.master.guard=0;
  const ev=[];for(let i=0;i<8;i++)ev.push({t:0,type:'on',note:36+i*2,vel:0.8});const dur=3;const t0=performance.now();await renderOffline(p,ev,dur,{raw:1,sr:S.ctx?S.ctx.sampleRate:48000});const ms=performance.now()-t0;
  const sr=S.ctx?S.ctx.sampleRate:48000,fmax=sr/2*0.98;let partials=0;for(const e of ev){const f0=440*Math.pow(2,(e.note-69)/12);partials+=3*Math.min(100,Math.floor(fmax/f0))+ZETA.slice(0,40).filter(z=>z/ZETA[0]*f0<fmax).length;}const rtf=dur*1000/ms;const budget=Math.max(128,Math.min(6000,Math.round(partials*rtf*0.6/50)*50));return {partials,rtf,budget,ms};}
function renderPresets(c){const s=section('Built-in');PRESETS.forEach((p,i)=>{const b=el('button','pre',p.name);b.addEventListener('click',()=>{loadPatch(clone(p));});s.append(b);});c.append(s);
  const u=section('Saved on this phone');const list=userPresets();Object.keys(list).forEach(n=>{const r=el('div','row');const b=el('button','pre',n);b.addEventListener('click',()=>loadPatch(clone(list[n])));const x=el('button','b x','✕');
    x.addEventListener('click',()=>{if(!confirm('Delete '+n+'?'))return;delete list[n];saveUser(list);render();});r.append(b,x);u.append(r);});
  const sv=el('button','b w','save current…');sv.addEventListener('click',()=>{const n=prompt('Preset name',S.patch.name);if(!n)return;S.patch.name=n;const l=userPresets();l[n]=clone(S.patch);if(!saveUser(l))alert('Could not save (storage unavailable).');render();showName();});
  const ex=el('button','b w','copy as text');ex.addEventListener('click',async()=>{const t=JSON.stringify(S.patch);try{await navigator.clipboard.writeText(t);ex.textContent='copied ✓';}catch(e){prompt('Copy this',t);}});
  const im=el('button','b w','paste preset…');im.addEventListener('click',()=>{const t=prompt('Paste preset text');if(!t)return;try{loadPatch(JSON.parse(t));}catch(e){alert('Not a valid preset');}});
  const init=el('button','b w','init');init.addEventListener('click',()=>loadPatch(newPatch()));
  const row=el('div','tgs');row.append(sv,ex,im,init);u.append(row);c.append(u);}
function renderHelp(c){const s=section('About');s.append(el('div','hint','SPECTRA is an additive synth: every sound is a sum of sine partials you can see in the top display. Each layer = one generator → spectral effects in order. Modulation: pick a source in MOD, tap ◎ next to any control. The true-math generators (Primes, Zeta zeros, Digits, Attractor) put the data itself into the partials — nothing quantized.'));c.append(s);}
function userPresets(){try{return JSON.parse(localStorage.getItem('spectra.presets')||'{}');}catch(e){return {};}}
function saveUser(l){try{localStorage.setItem('spectra.presets',JSON.stringify(l));return true;}catch(e){return false;}}
function migrate(p){const d=newPatch();const out=Object.assign(d,p);out.master=Object.assign(newPatch().master,p.master||{});out.arp=Object.assign(newPatch().arp,p.arp||{});
  for(const k of AFX_ORDER)out.fx[k]=Object.assign(newPatch().fx[k],(p.fx||{})[k]||{});for(const k in d.mods)out.mods[k]=Object.assign(newPatch().mods[k],(p.mods||{})[k]||{});out.routes=(p.routes||[]).map(r=>Object.assign({on:1},r));
  out.layers=(p.layers||[newLayer()]).map(L=>{const n=Object.assign(newLayer(L.gen?L.gen.type:'basic'),L);n.gen=Object.assign(defaults(GEN_TYPES[n.gen.type].p),n.gen);initGen(n.gen);n.fx=(n.fx||[]).map(F=>{const x=Object.assign(newFx(F.type),F);if(x.chain)x.chain=x.chain.map(G=>Object.assign(newFx(G.type),G));return x;});if(n.gen.type==='module')n.gen.layers=(n.gen.layers||[]).map(x=>migrate({layers:[x]}).layers[0]);return n;});return out;}
function loadPatch(p){S.patch=migrate(p);for(const L of S.patch.layers)if((L.gen.type==='sample'||L.gen.type==='wavetable')&&L.gen.sampleData&&!S.samples[L.gen.sampleId]){S.samples[L.gen.sampleId]=unpackSample(L.gen.sampleData);send({type:'sample',id:L.gen.sampleId,data:S.samples[L.gen.sampleId]});}
  S.layer=0;changed();changed(true,true);showName();render();try{localStorage.setItem('spectra.last',JSON.stringify(S.patch));}catch(e){}}
function showName(){$('#pname').textContent=S.patch.name;}
// ---------- keyboard ----------
const BLACK=[1,3,6,8,10];
function buildKeys(){const k=$('#keys');k.innerHTML='';const W=k.clientWidth||375;const nW=Math.max(7,Math.min(22,Math.floor(W/34)));const ww=W/nW;
  let note=S.octave*12+12;let wi=0;const keys=[];
  while(wi<nW){const pc=note%12;if(!BLACK.includes(pc)){const d=el('div','key w');d.style.left=(wi*ww)+'px';d.style.width=(ww-1)+'px';d.dataset.n=note;if(pc===0)d.append(el('span','kl','C'+(Math.floor(note/12)-1)));k.append(d);keys.push(d);wi++;}
    else{const d=el('div','key bk');d.style.left=(wi*ww-ww*0.32)+'px';d.style.width=(ww*0.64)+'px';d.dataset.n=note;k.append(d);keys.push(d);}note++;}
  $('#octl').textContent='C'+(S.octave);}
const touches=new Map();
function keyAt(x,y){const els=document.elementsFromPoint(x,y);const b=els.find(e=>e.classList&&e.classList.contains('bk'));if(b)return b;return els.find(e=>e.classList&&e.classList.contains('key'));}
function velFromY(key,y){const r=key.getBoundingClientRect();return Math.max(0.15,Math.min(1,0.25+0.75*(y-r.top)/r.height));}
function kOn(n,vel,y){startAudio();if(S.deferred.has(n)){S.deferred.delete(n);send({type:'off',note:n});}S.held.add(n);send({type:'on',note:n,vel,y});mark(n,true);}
function kOff(n){S.held.delete(n);if(S.hold){S.deferred.add(n);return;}send({type:'off',note:n});mark(n,false);}
function mark(n,on){const d=document.querySelector(`.key[data-n="${n}"]`);if(d)d.classList.toggle('down',on);}
function setupKeys(){const k=$('#keys');
  k.addEventListener('pointerdown',e=>{e.preventDefault();try{k.setPointerCapture(e.pointerId);}catch(_){}const key=keyAt(e.clientX,e.clientY);if(!key)return;const n=+key.dataset.n;touches.set(e.pointerId,{n,y0:e.clientY});kOn(n,velFromY(key,e.clientY),0);});
  k.addEventListener('pointermove',e=>{const t=touches.get(e.pointerId);if(!t)return;e.preventDefault();const key=keyAt(e.clientX,e.clientY);
    if(key&&+key.dataset.n!==t.n){kOff(t.n);t.n=+key.dataset.n;t.y0=e.clientY;kOn(t.n,velFromY(key,e.clientY),0);}
    else{const y=Math.max(-1,Math.min(1,(t.y0-e.clientY)/60));send({type:'touch',note:t.n,y,press:e.pressure&&e.pressure!==0.5?e.pressure:0});}});
  const up=e=>{const t=touches.get(e.pointerId);if(!t)return;touches.delete(e.pointerId);kOff(t.n);};
  k.addEventListener('pointerup',up);k.addEventListener('pointercancel',up);
  $('#octd').addEventListener('click',()=>{S.octave=Math.max(0,S.octave-1);buildKeys();});$('#octu').addEventListener('click',()=>{S.octave=Math.min(7,S.octave+1);buildKeys();});
  $('#hold').addEventListener('click',()=>{S.hold=!S.hold;$('#hold').classList.toggle('on',S.hold);if(!S.hold){for(const n of S.deferred){if(!S.held.has(n)){send({type:'off',note:n});mark(n,false);}}S.deferred.clear();}});
  $('#panic').addEventListener('click',()=>{send({type:'panic'});S.held.clear();S.deferred.clear();document.querySelectorAll('.key.down').forEach(d=>d.classList.remove('down'));});
  window.addEventListener('resize',()=>{buildKeys();});}
// ---------- visuals ----------
function drawViz(){const c=$('#viz');const W=c.width=c.clientWidth*devicePixelRatio,H=c.height=c.clientHeight*devicePixelRatio;const g=c.getContext('2d');
  const wf=S.wf||(S.wf=document.createElement('canvas'));if(wf.width!==W||wf.height!==Math.floor(H*0.55)){wf.width=W;wf.height=Math.floor(H*0.55);}
  const top=H-wf.height;g.fillStyle='#0b0d12';g.fillRect(0,0,W,H);
  const fx=f=>Math.log(f/20)/Math.log(1000)*W;
  g.strokeStyle='#ffffff12';g.lineWidth=1;for(const f of [50,100,200,500,1000,2000,5000,10000]){const x=fx(f);g.beginPath();g.moveTo(x,0);g.lineTo(x,top);g.stroke();}
  const r=(typeof DEMO!=='undefined'&&DEMO.playing&&demoReport())||S.report;const wg=wf.getContext('2d');wg.drawImage(wf,0,1);wg.fillStyle='#0b0d12';wg.fillRect(0,0,W,1);
  if(r&&r.spec){const s=r.spec;g.lineWidth=Math.max(1,devicePixelRatio*0.8);
    for(let i=0;i<s.length;i+=3){const li=s[i],f=s[i+1],a=s[i+2];if(f<20||a<1e-5)continue;const db=20*Math.log10(a);const h=Math.max(0,(db+60)/60)*top;const x=fx(f);
      g.strokeStyle=LCOL[li%6];g.globalAlpha=0.85;g.beginPath();g.moveTo(x,top);g.lineTo(x,top-h);g.stroke();
      wg.globalAlpha=Math.max(0.05,Math.min(1,(db+80)/70));wg.fillStyle=LCOL[li%6];wg.fillRect(x-1,0,2,1);}
    g.globalAlpha=1;wg.globalAlpha=1;}
  g.drawImage(wf,0,top);
  // status
  if(r){const ld=Math.round(r.load*100);$('#stat').textContent=`${r.voices}v · ${r.partials}p · ${ld}%`;$('#stat').classList.toggle('hot',r.load>0.75);
    const gd=$('#guard');if(r.scale<0.999||r.guard<0.999){gd.textContent=r.guard<0.999?`guard: CPU-limited to ${Math.round(S.patch.master.budget*r.guard)} partials`:`budget: thinning to ${Math.round(r.scale*100)}%`;gd.style.display='block';}else gd.style.display='none';
    // live modulation markers + source meters
    document.querySelectorAll('.row[data-path]').forEach(row=>{const p=row.dataset.path;const v=p.startsWith('fx.')?(r.fxv||{})[p]:(r.mv?r.mv[S.tidx[p]]:undefined);if(v===undefined){row._live&&(row._live.style.display='none');return;}row._live.style.display='block';row._live.style.left=(toNorm(row._spec,v)*100)+'%';});
    if(r.sv){document.querySelectorAll('.meter').forEach(m=>{const i=MOD_SOURCES.indexOf(m.dataset.src);const v=r.sv[i]||0;m.style.setProperty('--v',((v+1)/2*100)+'%');});}}
  requestAnimationFrame(drawViz);}
// ---------- boot ----------
function boot(){
  let p=null;try{const t=localStorage.getItem('spectra.last');if(t)p=JSON.parse(t);}catch(e){}
  S.patch=migrate(p||clone(PRESETS[1]));
  for(const L of S.patch.layers)if((L.gen.type==='sample'||L.gen.type==='wavetable')&&L.gen.sampleData)S.samples[L.gen.sampleId]=unpackSample(L.gen.sampleData);
  showName();S.tidx={};targetList(S.patch).forEach((t,i)=>S.tidx[t.path]=i);
  document.querySelectorAll('#tabs button').forEach(b=>b.addEventListener('click',()=>{S.tab=b.dataset.t;$('#content').scrollTop=0;render();}));
  $('#power').addEventListener('click',()=>startAudio());
  const step=d=>{const all=PRESETS;let i=all.findIndex(x=>x.name===S.patch.name);i=(i+d+all.length)%all.length;loadPatch(clone(all[i]));};
  $('#pprev').addEventListener('click',()=>step(-1));$('#pnext').addEventListener('click',()=>step(1));
  setupKeys();buildKeys();render();requestAnimationFrame(drawViz);
  setInterval(()=>{if(S.dirty||S.fxDirty){flush();try{localStorage.setItem('spectra.last',JSON.stringify(S.patch));}catch(e){}}},40);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.ctx&&S.ctx.state!=='running')S.ctx.resume();});
}
window.SPECTRA={S,renderOffline,loadPatch,PRESETS,analyzeSample,flush,TRACKS,renderTrackOffline,trackEvents,demoPlay,demoStop,DEMO};
boot();
