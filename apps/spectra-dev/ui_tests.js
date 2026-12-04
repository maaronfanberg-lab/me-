const U={};async function UT(n,f){try{U[n]=await f();}catch(e){U[n]={pass:false,err:String(e.stack||e)};}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function rms(o,a,b){let s=0;for(let i=a;i<b;i++)s+=o.L[i]*o.L[i]+o.R[i]*o.R[i];return Math.sqrt(s/(2*(b-a)));}
async function uiTests(){const S=SPECTRA.S;
await UT('guard_mechanism',async()=>{const p=newPatch();p.master.budget=6000;p.layers[0].gen.parts=128;p.layers[0].fx=[Object.assign(newFx('unison'),{voices:7})];const ev=[48,52,55,60].map(n=>({t:0,type:'on',note:n,vel:1}));
  const off=await renderOffline(Object.assign(JSON.parse(JSON.stringify(p)),{master:Object.assign({},p.master,{guard:0})}),ev,3,{simLoad:0.95});
  const on=await renderOffline(p,ev,3,{simLoad:0.95});const ok=await renderOffline(p,ev,3,{simLoad:0.3});
  const b1=bands({L:off.L.slice(96000),R:off.R.slice(96000),sr:48000}),b2=bands({L:on.L.slice(96000),R:on.R.slice(96000),sr:48000}),b3=bands({L:ok.L.slice(96000),R:ok.R.slice(96000),sr:48000});
  const dHot=bandDist(b1,b2),dCool=bandDist(b1,b3);return {pass:dHot>=1&&dCool<1e-9,overloadedChange_dB:dHot,normalChange_dB:dCool};});
await UT('touchY_source',async()=>{const p=newPatch();p.layers[0].gen.shape=0;p.layers[0].velsens=0;p.routes=[{src:'touchY',tgt:'layers.0.pitch',amt:0.25,on:1}];
  const o=await renderOffline(p,[{t:0,type:'on',note:69,vel:1},{t:0.2,type:'touch',note:69,y:1}],0.6,{raw:1});const f=440*Math.pow(2,12/12);const m=dft(o.L,f,48000,19200,9600).mag,m0=dft(o.L,440,48000,19200,9600).mag;
  return {pass:m>20*m0,ratio:m/m0};});
await UT('route_assign_button',async()=>{SPECTRA.loadPatch(newPatch());S.assignSrc='lfo1';S.tab='layers';render();const n0=S.patch.routes.length;
  const row=document.querySelector('#content .row[data-path="layers.0.pitch"]');row.querySelector('.ma').click();SPECTRA.flush();await sleep(30);
  const r=S.patch.routes[0];const shown=!!document.querySelector('#content .row[data-path="layers.0.pitch"] .inroutes');const pong=await waitPong();
  return {pass:S.patch.routes.length===n0+1&&r.src==='lfo1'&&r.tgt==='layers.0.pitch'&&shown&&pong===hashStr(JSON.stringify(S.patch))};});
await UT('bar_editor_tap',async()=>{const p=newPatch();p.layers[0]=newLayer('draw');initGen(p.layers[0].gen);SPECTRA.loadPatch(p);S.tab='layers';render();const c=document.querySelector('#content canvas.bars');const r=c.getBoundingClientRect();
  const before=S.patch.layers[0].gen.bars[5];const x=r.left+r.width*(5.5/32),y=r.top+r.height*0.1;c.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,bubbles:true}));c.dispatchEvent(new PointerEvent('pointerup',{clientX:x,clientY:y,bubbles:true}));
  const after=S.patch.layers[0].gen.bars[5];
  // a drag (scroll gesture) must NOT edit
  c.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,bubbles:true}));c.dispatchEvent(new PointerEvent('pointerup',{clientX:x,clientY:y+60,bubbles:true}));const afterDrag=S.patch.layers[0].gen.bars[5];
  SPECTRA.flush();await sleep(30);const pong=await waitPong();return {pass:before!==after&&Math.abs(after-0.9)<0.051&&afterDrag===after&&pong===hashStr(JSON.stringify(S.patch)),before,after};});
await UT('mseg_editor_tap',async()=>{const p=newPatch();p.routes=[{src:'mseg',tgt:'layers.0.pitch',amt:0.1,on:1}];SPECTRA.loadPatch(JSON.parse(JSON.stringify(p)));S.tab='mod';render();const c=document.querySelector('#content canvas.bars');const r=c.getBoundingClientRect();
  const x=r.left+r.width*(0.5/16),y=r.top+r.height*0.95;c.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,bubbles:true}));c.dispatchEvent(new PointerEvent('pointerup',{clientX:x,clientY:y,bubbles:true}));
  const v=S.patch.mods.mseg.steps[0];const a=await renderOffline(p,EV_DEF,1.6),b=await renderOffline(JSON.parse(JSON.stringify(S.patch)),EV_DEF,1.6);return {pass:Math.abs(v-0.05)<0.051&&bandDist(bands(a),bands(b))>=1,step0:v};});
await UT('formula_apply_and_reject',async()=>{const p=newPatch();p.layers[0]=newLayer('formula');initGen(p.layers[0].gen);SPECTRA.loadPatch(p);S.tab='layers';render();
  const ta=document.querySelector('#content .ta');const ap=ta.parentNode.querySelector('button');ta.value='alert(1)';ap.click();const err=ta.parentNode.querySelector('.hint').textContent;const kept=S.patch.layers[0].gen.expr;
  ta.value='(h==1)+(h==3)*0.5';ap.click();await sleep(30);const ok=S.patch.layers[0].gen.expr;const o=await renderOffline(JSON.parse(JSON.stringify(S.patch)),[{t:0,type:'on',note:57,vel:1}],0.6,{raw:1});
  const m1=dft(o.L,220,48000,9600,9600).mag,m2=dft(o.L,440,48000,9600,9600).mag,m3=dft(o.L,660,48000,9600,9600).mag;
  return {pass:/unknown name/.test(err)&&kept!=='alert(1)'&&ok==='(h==1)+(h==3)*0.5'&&Math.abs(m3/m1-0.5)<0.005&&m2<1e-5*m1,err,ratio31:m3/m1};});
await UT('route_remap_on_edit',async()=>{const p=newPatch();p.layers.push(newLayer('zeta'));p.layers[1].fx=[newFx('filter'),newFx('stretch')];p.routes=[{src:'lfo1',tgt:'layers.1.fx.0.cut',amt:0.2,on:1},{src:'lfo2',tgt:'layers.1.fx.1.amt',amt:0.2,on:1},{src:'env2',tgt:'layers.0.pan',amt:0.2,on:1}];
  SPECTRA.loadPatch(p);S.layer=1;S.tab='layers';render();
  // move block 2 up
  const blk=[...document.querySelectorAll('#content .blk')][1];[...blk.querySelectorAll('.blkh button')].find(b=>b.textContent==='↑').click();
  const t1=S.patch.routes.map(r=>r.tgt).join(',');
  // delete layer 1 (index 0): go to layer 0 and press del
  S.layer=0;render();[...document.querySelectorAll('#content .tgs button')].find(b=>b.textContent==='del').click();const t2=S.patch.routes.map(r=>r.tgt).join(',');
  return {pass:t1==='layers.1.fx.1.cut,layers.1.fx.0.amt,layers.0.pan'&&t2==='layers.0.fx.1.cut,layers.0.fx.0.amt',t1,t2};});
await UT('preset_save_load_text',async()=>{SPECTRA.loadPatch(JSON.parse(JSON.stringify(SPECTRA.PRESETS[4])));const txt=JSON.stringify(S.patch);const l=userPresets();l['__t']=JSON.parse(txt);saveUser(l);SPECTRA.loadPatch(newPatch());
  SPECTRA.loadPatch(userPresets()['__t']);const same=JSON.stringify(S.patch)===txt;const l2=userPresets();delete l2['__t'];saveUser(l2);return {pass:same};});
await UT('keyboard_multitouch_gliss_hold',async()=>{SPECTRA.loadPatch(newPatch());const k=document.querySelector('#keys');const ws=[...document.querySelectorAll('.key.w')];
  const sent=[];const orig=S.node.port.postMessage.bind(S.node.port);S.node.port.postMessage=m=>{sent.push(m.type+':'+(m.note||''));orig(m);};
  const at=(el,f)=>{const r=el.getBoundingClientRect();return {clientX:r.left+r.width/2,clientY:r.top+r.height*(f||0.8),bubbles:true};};
  k.dispatchEvent(new PointerEvent('pointerdown',Object.assign({pointerId:11},at(ws[0]))));k.dispatchEvent(new PointerEvent('pointerdown',Object.assign({pointerId:12},at(ws[2]))));
  k.dispatchEvent(new PointerEvent('pointermove',Object.assign({pointerId:11},at(ws[1]))));
  k.dispatchEvent(new PointerEvent('pointermove',Object.assign({pointerId:12},at(ws[2],0.5))));
  document.querySelector('#hold').click();k.dispatchEvent(new PointerEvent('pointerup',Object.assign({pointerId:11},at(ws[1]))));const heldAfterUp=sent.filter(s=>s.startsWith('off')).length;
  document.querySelector('#hold').click();k.dispatchEvent(new PointerEvent('pointerup',Object.assign({pointerId:12},at(ws[2]))));S.node.port.postMessage=orig;
  const exp=['on:60','on:64','off:60','on:62','touch:64'];return {pass:exp.every((e,i)=>sent[i]===e)&&heldAfterUp===1&&sent.includes('off:62')&&sent.includes('off:64'),sent};});
await UT('fuzz_combinations',async()=>{const r=seeded(4242);const pick=a=>a[Math.floor(r()*a.length)];const G=Object.keys(GEN_TYPES).filter(g=>g!=='sample'),F=Object.keys(FX_TYPES).filter(f=>f!=='ffx');let bad=[];let worstPk=0;
  for(let i=0;i<30;i++){const p=newPatch();p.layers=[];const nl=1+Math.floor(r()*3);for(let l=0;l<nl;l++){const L=newLayer(pick(G));initGen(L.gen);const nf=Math.floor(r()*4);for(let f=0;f<nf;f++)L.fx.push(newFx(pick(F)));p.layers.push(L);}
    const T=targetList(p);for(let k=0;k<4;k++)p.routes.push({src:pick(MOD_SOURCES),tgt:pick(T).path,amt:r()*2-1,on:1});for(const k of AFX_ORDER)p.fx[k].on=r()<0.3?1:0;p.arp.on=r()<0.2?1:0;p.master.mono=r()<0.2?1:0;
    const ev=[{t:0,type:'on',note:48+Math.floor(r()*24),vel:r()},{t:0.1,type:'on',note:48+Math.floor(r()*24),vel:r()},{t:0.6,type:'off',note:0}];
    const a=await renderOffline(p,ev,1.0),b=await renderOffline(p,ev,1.0);let fin=true,pk=0,same=true;for(let j=0;j<a.L.length;j++){if(!isFinite(a.L[j])||!isFinite(a.R[j]))fin=false;pk=Math.max(pk,Math.abs(a.L[j]),Math.abs(a.R[j]));if(a.L[j]!==b.L[j]||a.R[j]!==b.R[j])same=false;}
    worstPk=Math.max(worstPk,pk);if(!fin||pk>1||!same)bad.push({i,fin,pk,same,gens:p.layers.map(l=>l.gen.type),fx:p.layers.map(l=>l.fx.map(f=>f.type))});}
  return {pass:bad.length===0,bad,worstPeak:worstPk};});
await UT('preset_levels',async()=>{const out=[];for(const p of SPECTRA.PRESETS){const o=await renderOffline(JSON.parse(JSON.stringify(p)),[{t:0,type:'on',note:60,vel:0.8},{t:0,type:'on',note:64,vel:0.8},{t:0,type:'on',note:67,vel:0.8},{t:1.2,type:'off',note:60},{t:1.2,type:'off',note:64},{t:1.2,type:'off',note:67}],2.0);
  let pk=0;for(let i=0;i<o.L.length;i++)pk=Math.max(pk,Math.abs(o.L[i]),Math.abs(o.R[i]));out.push([p.name,+(20*Math.log10(pk)).toFixed(1),+(20*Math.log10(rms(o,0,57600))).toFixed(1)]);}
  return {pass:out.every(x=>x[1]<=-1&&x[1]>-8),levels:out};});
return U;}
async function vizTruth(){const S=SPECTRA.S;const p=JSON.parse(JSON.stringify(SPECTRA.PRESETS[0]));p.mods.env1={a:1,d:10,s:1,r:20};p.layers[0].velsens=0;SPECTRA.loadPatch(p);await sleep(100);
  S.node.port.postMessage({type:'on',note:57,vel:1});await sleep(700);const rep=Array.from(S.report.spec);S.node.port.postMessage({type:'off',note:57});
  const o=await renderOffline(JSON.parse(JSON.stringify(S.patch)),[{t:0,type:'on',note:57,vel:1}],1,{raw:1});const g=Math.cos(Math.PI/4)*Math.pow(10,S.patch.master.vol/20);let worstF=0,worstA=0;
  for(let i=0;i<Math.min(rep.length,60);i+=3){const f=rep[i+1],a=rep[i+2];const m=dft(o.L,f,48000,24000,19200).mag/g;worstF=Math.max(worstF,Math.abs(1200*Math.log2(f/(220*(i/3+1)))));worstA=Math.max(worstA,Math.abs(20*Math.log10(m/a)));}
  return {pass:worstF<0.01&&worstA<0.1,worstFreq_cents:worstF,worstAmp_dB:worstA,partialsShown:rep.length/3};}
async function uiNew(){const S=SPECTRA.S;const V={};const UT2=async(n,f)=>{try{V[n]=await f();}catch(e){V[n]={pass:false,err:String(e.stack||e)};}};
await UT2('module_loader',async()=>{const p=newPatch();p.layers[0]=newLayer('module');SPECTRA.loadPatch(p);S.tab='layers';render();const sel=[...document.querySelectorAll('#content select')].find(s=>s.options[0]&&s.options[0].text.startsWith('load module'));
  sel.value='b:Twin Worlds Pad';sel.dispatchEvent(new Event('change'));SPECTRA.flush();await sleep(30);const n=S.patch.layers[0].gen.layers.length;const pong=await waitPong();
  const o=await renderOffline(JSON.parse(JSON.stringify(S.patch)),EV_DEF,1.2);let e=0;for(const v of o.L)e+=v*v;return {pass:n===2&&pong===hashStr(JSON.stringify(S.patch))&&e>1&&document.querySelectorAll('#content .blk').length>=2,inner:n,energy:e};});
await UT2('fx_assign_and_live_mod',async()=>{const p=newPatch();p.fx.filter.on=1;p.mods.lfo1.rate=4;SPECTRA.loadPatch(p);S.assignSrc='lfo1';S.tab='fx';render();
  const row=document.querySelector('#content .row[data-path="fx.filter.cut"]');row.querySelector('.ma').click();SPECTRA.flush();await sleep(400);
  const vals=[];for(let i=0;i<6;i++){vals.push((S.report.fxv||{})['fx.filter.cut']||0);await sleep(70);}const varied=Math.max(...vals)-Math.min(...vals);
  return {pass:S.patch.routes.length===1&&S.patch.routes[0].tgt==='fx.filter.cut'&&varied>50,liveCutoffs:vals.map(v=>Math.round(v))};});
await UT2('nested_assign',async()=>{const p=newPatch();p.routes=[{src:'lfo1',tgt:'layers.0.pitch',amt:0.2,on:1}];SPECTRA.loadPatch(p);S.assignSrc='macro1';S.tab='mod';render();
  const row=document.querySelector('#content .row[data-path="routes.0.amt"]');row.querySelector('.ma').click();const r=S.patch.routes[1];
  // deleting route 1 removes routes that target it
  S.tab='mod';render();const outer=document.querySelector('#content .sec .route');[...outer.children].find(c=>c.matches('.b.x')).click();
  return {pass:r&&r.src==='macro1'&&r.tgt==='routes.0.amt'&&S.patch.routes.length===0,left:S.patch.routes.length};});
await UT2('src_refs_follow_layer_delete',async()=>{const p=newPatch();p.layers.push(newLayer('zeta'),Object.assign(newLayer('route'),{}));p.layers[2].gen.src=2;SPECTRA.loadPatch(p);S.layer=0;S.tab='layers';render();
  [...document.querySelectorAll('#content .tgs button')].find(b=>b.textContent==='del').click();return {pass:S.patch.layers[1].gen.type==='route'&&S.patch.layers[1].gen.src===1,src:S.patch.layers[1].gen.src};});
await UT2('phone_bench_button',async()=>{S.tab='play';render();const sec=[...document.querySelectorAll('#content .sec')].find(s=>s.textContent.startsWith('This phone'));[...sec.querySelectorAll('button')].find(b=>b.textContent==='measure').click();
  for(let i=0;i<200&&!S.bench;i++)await sleep(100);const use=[...document.querySelectorAll('#content button')].find(b=>b.textContent.startsWith('use '));const want=+use.textContent.slice(4);use.click();return {pass:!!S.bench&&S.patch.master.budget===want,bench:S.bench};});
return V;}
