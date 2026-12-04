// Control sweep: every numeric/select control in a context must render, transmit (live engine got it) and land (perceptible change >= 1 dB in some semitone band x time segment, either channel)
function fftMag(x,s,N){const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++){re[i]=(x[s+i]||0)*(0.5-0.5*Math.cos(2*Math.PI*i/(N-1)));}
  for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
  for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<N;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const ur=re[i+k],ui=im[i+k],vr=re[i+k+len/2]*cr-im[i+k+len/2]*ci,vi=re[i+k+len/2]*ci+im[i+k+len/2]*cr;re[i+k]=ur+vr;im[i+k]=ui+vi;re[i+k+len/2]=ur-vr;im[i+k+len/2]=ui-vi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}}
  const m=new Float64Array(N/2);for(let i=0;i<N/2;i++)m[i]=re[i]*re[i]+im[i]*im[i];return m;}
function bands(o){const N=8192,sr=o.sr,segs=6,out=[];const len=o.L.length;
  for(const ch of [o.L,o.R])for(let s=0;s<segs;s++){const st=Math.floor(s*(len-N)/(segs-1));const m=fftMag(ch,st,N);const b=new Float64Array(110);
    for(let i=1;i<N/2;i++){const f=i*sr/N;if(f<40||f>16000)continue;const k=Math.floor(12*Math.log2(f/40));b[k]+=m[i];}out.push(b);}
  return out;}
function bandDist(A,B){let mx=-1e9;for(const a of A)for(const v of a)mx=Math.max(mx,v);const floor=mx*1e-7;let worst=0;
  for(let i=0;i<A.length;i++)for(let k=0;k<A[i].length;k++){const a=A[i][k],b=B[i][k];if(a<floor&&b<floor)continue;const d=Math.abs(10*Math.log10((a+floor*0.01)/(b+floor*0.01)));if(d>worst)worst=d;}return worst;}
const EV_DEF=[{t:0,type:'on',note:57,vel:0.6},{t:0,type:'on',note:64,vel:0.6},{t:0.45,type:'on',note:69,vel:0.6},{t:0.9,type:'off',note:57},{t:0.9,type:'off',note:64},{t:0.9,type:'off',note:69}];
async function waitPong(){const S=SPECTRA.S;S.pong=null;S.node.port.postMessage({type:'ping'});for(let i=0;i<50&&S.pong===null;i++)await new Promise(r=>setTimeout(r,10));return S.pong;}
function hashStr(t){let h=0;for(let i=0;i<t.length;i++)h=(Math.imul(h,31)+t.charCodeAt(i))|0;return h;}
async function sweepContext(name,patch,tab,opts){opts=opts||{};const S=SPECTRA.S;const res=[];const ev=opts.ev||EV_DEF;const dur=opts.dur||1.6;
  const load=()=>{SPECTRA.loadPatch(JSON.parse(JSON.stringify(patch)));S.tab=tab;S.layer=opts.layer||0;document.querySelector(`#tabs button[data-t="${tab}"]`).click();};
  load();const rows0=[...document.querySelectorAll('#content .row')];const n=rows0.length;
  const sopt={samples:S.samples};
  const baseR=await renderOffline(JSON.parse(JSON.stringify(S.patch)),ev,dur,sopt);const baseB=bands(baseR);
  for(let i=0;i<n;i++){load();const row=[...document.querySelectorAll('#content .row')][i];if(!row)continue;
    const label=(row.querySelector('.lab')||{}).textContent||'?';const ctx=row.closest('.sec,.blk');const where=(ctx&&(ctx.querySelector('.sech span,.blkh span')||{}).textContent)||'';
    if(opts.only&&!opts.only(label,where))continue;
    const before=JSON.stringify(S.patch);let shown0,shown1;
    const sel=row.querySelector('select');const val=row.querySelector('.val');
    if(val){shown0=val.textContent;const btns=row.querySelectorAll('button.b');const minus=btns[0],plus=btns[1];
      const spec=row._spec;const cur=parseFloat(val.textContent);const goDown=spec&&(toNorm(spec,Math.max(spec.min,Math.min(spec.max,getNum(row))))>0.5);
      for(let k=0;k<(opts.taps||8);k++)(goDown?minus:plus).click();shown1=val.textContent;}
    else if(sel){shown0=sel.value;sel.value=String((+sel.value+1)%sel.options.length);if(isNaN(+sel.value))sel.selectedIndex=(sel.selectedIndex+1)%sel.options.length;sel.dispatchEvent(new Event('change'));shown1=sel.value;}
    else continue;
    SPECTRA.flush();await new Promise(r=>setTimeout(r,30));
    const after=JSON.stringify(S.patch);await new Promise(r=>setTimeout(r,220));SPECTRA.flush();const pong=await waitPong();const transmitted=tab==='fx'?S.fxSig===JSON.stringify(S.patch.fx):pong===hashStr(after);
    const r=await renderOffline(JSON.parse(after),ev,dur,sopt);const d=bandDist(baseB,bands(r));
    res.push({ctx:name,where,label,rendered:shown0!==shown1,model:before!==after,transmitted,dB:+d.toFixed(2),pass:shown0!==shown1&&before!==after&&transmitted&&d>=1});}
  return res;}
function getNum(row){const t=row.querySelector('.val').textContent;let v=parseFloat(t);if(/k/.test(t))v*=1000;return v;}
async function sweepToggles(name,patch,tab,opts){opts=opts||{};const S=SPECTRA.S;const res=[];const ev=opts.ev||EV_DEF;const dur=opts.dur||1.6;
  const load=()=>{SPECTRA.loadPatch(JSON.parse(JSON.stringify(patch)));S.tab=tab;S.layer=opts.layer||0;document.querySelector(`#tabs button[data-t="${tab}"]`).click();};
  load();const n=document.querySelectorAll('#content .tg').length;const baseB=bands(await renderOffline(JSON.parse(JSON.stringify(S.patch)),ev,dur,{samples:S.samples}));
  for(let i=0;i<n;i++){load();const t=[...document.querySelectorAll('#content .tg')][i];const ctx=t.closest('.sec,.blk,.route');const where=(ctx&&(ctx.querySelector('.sech span,.blkh span')||{}).textContent)||'route';
    if(opts.only&&!opts.only(t.textContent,where))continue;
    const before=JSON.stringify(S.patch);const c0=t.classList.contains('on');t.click();const c1=t.classList.contains('on');SPECTRA.flush();await new Promise(r=>setTimeout(r,250));SPECTRA.flush();
    const after=JSON.stringify(S.patch);const pong=await waitPong();const tr=tab==='fx'?S.fxSig===JSON.stringify(S.patch.fx):pong===hashStr(after);const d=bandDist(baseB,bands(await renderOffline(JSON.parse(after),ev,dur,{samples:S.samples})));
    res.push({ctx:name,where,label:'toggle '+t.textContent,rendered:c0!==c1,model:before!==after,transmitted:tr,dB:+d.toFixed(2),pass:c0!==c1&&before!==after&&tr&&d>=1});}
  return res;}
function synthSample(){const H=64,F=60,fr=new Float32Array(F*H);for(let f=0;f<F;f++)for(let h=1;h<=H;h++)fr[f*H+h-1]=0.6/h*(0.5+0.5*Math.cos(h*0.3+f*0.2));
  const s={f0:220,H,hop:0.02,frames:fr};SPECTRA.S.samples.syn=s;SPECTRA.S.node.port.postMessage({type:'sample',id:'syn',data:s});}
function P0(gen,extra){const p=newPatch();p.layers[0]=newLayer(gen);initGen(p.layers[0].gen);if(extra)extra(p);return p;}
async function runSweep(){const all=[];const push=a=>{for(const x of a)all.push(x);};synthSample();
  { const H=256,F=8,fr=new Float32Array(F*H);for(let f=0;f<F;f++)for(let h=1;h<=H;h++)fr[f*H+h-1]=f%2?0.6/h:(h===1?0.6:0.6/(h*h)*(h%2));const s={f0:0,H,hop:0,frames:fr};SPECTRA.S.samples.wt=s;SPECTRA.S.node.port.postMessage({type:'sample',id:'wt',data:s});}
  for(const g of ['route','mixer']){const p=P0('basic',p=>{p.layers.push(newLayer('zeta'));p.layers.push(newLayer(g));});push(await sweepContext('gen '+g,p,'layers',{layer:2,only:(l,w)=>w==='Generator'}));}
  {const p=P0('module',p=>{p.layers[0].gen.layers=[newLayer('basic'),Object.assign(newLayer('zeta'),{oct:1})];});push(await sweepContext('gen module',p,'layers',{only:(l,w)=>w==='Generator'||/^m\d/.test(w)}));push(await sweepToggles('gen module',p,'layers',{only:(l,w)=>/^m\d/.test(w)}));}
  for(const f of ['sidechain','resonator']){const p=P0('basic',p=>{p.layers[0].fx=[Object.assign(newFx(f),{src:2})];p.layers.push(Object.assign(newLayer('zeta'),{mute:1}));});push(await sweepContext('spectral '+f,p,'layers',{only:(l,w)=>w.indexOf(FX_TYPES[f].label)>=0}));push(await sweepToggles('spectral '+f,p,'layers',{only:(l,w)=>w.indexOf(FX_TYPES[f].label)>=0}));}
  for(const g in GEN_TYPES){if(['route','mixer','module'].includes(g))continue;const pre=p=>{if(g==='sample'){p.layers[0].gen.sampleId='syn';}if(g==='wavetable'){p.layers[0].gen.sampleId='wt';}};
    if(g==='attractor'){push(await sweepContext('gen attractor/Lorenz',P0(g,pre),'layers',{only:(l,w)=>w==='Generator'&&l!=='r'}));push(await sweepContext('gen attractor/Logistic',P0(g,p=>{p.layers[0].gen.system=4;}),'layers',{only:(l,w)=>w==='Generator'&&l==='r'}));}
    else push(await sweepContext('gen '+g,P0(g,pre),'layers',{only:(l,w)=>w==='Generator'}));}
  push(await sweepContext('layer',P0('basic'),'layers',{only:(l,w)=>w.startsWith('Layer')}));
  const two=P0('basic',p=>{p.layers.push(newLayer('zeta'));});push(await sweepToggles('layer toggles (2 layers)',two,'layers',{only:(l,w)=>w.startsWith('Layer')}));
  for(const f in FX_TYPES){if(f==='ffx'||f==='sidechain'||f==='resonator'||f==='chain')continue;const p=P0('basic',p=>{p.layers[0].fx=[newFx(f)];});push(await sweepContext('spectral '+f,p,'layers',{only:(l,w)=>w.indexOf(FX_TYPES[f].label)>=0}));push(await sweepToggles('spectral '+f,p,'layers',{only:(l,w)=>w.indexOf(FX_TYPES[f].label)>=0}));}
  {const p=P0('basic',p=>{p.layers[0].fx=[Object.assign(newFx('chain'),{chain:[Object.assign(newFx('stretch'),{amt:0.06}),Object.assign(newFx('filter'),{cut:3000})]})];});
   push(await sweepContext('spectral chain',p,'layers',{only:(l,w)=>/Effect module|^1\.\d/.test(w)}));push(await sweepToggles('spectral chain',p,'layers',{only:(l,w)=>/Effect module|^1\.\d/.test(w)}));}
  {const p=P0('basic',p=>{p.fx.filter.on=1;p.fx.filter.cut=800;p.routes=[{src:'vel',tgt:'fx.filter.cut',amt:0.3,on:1,gmode:0}];});push(await sweepContext('fx route global mode',p,'mod',{only:(l,w)=>l.startsWith('voices')||l.startsWith('amt'),ev:[{t:0,type:'on',note:57,vel:1},{t:0.4,type:'on',note:64,vel:0.2},{t:1.0,type:'off',note:64}]}));}
  const mp=P0('basic',p=>{p.routes=['env2','lfo1','lfo2','chaos','mseg','noise','vel','key','rand','macro1','macro2'].map((s,i)=>({src:s,tgt:'layers.0.pitch',amt:0.08,on:1}));p.mods.macro1.value=0.4;p.mods.macro2.value=0.6;
    p.fx.filter.on=1;p.fx.filter.cut=1200;p.routes.push({src:'lfo2',tgt:'fx.filter.cut',amt:0.3,on:1},{src:'macro2',tgt:'routes.1.amt',amt:0.3,on:1});});
  push(await sweepContext('mod',mp,'mod',{}));push(await sweepToggles('mod routes',mp,'mod',{}));
  for(const k of AFX_ORDER){const p=P0('basic',p=>{p.fx[k].on=1;if(k==='eq'){p.fx.eq.g1=6;p.fx.eq.g2=-6;}});push(await sweepContext('fx '+k,p,'fx',{only:(l,w)=>w===AFX[k].label,dur:2.2}));push(await sweepToggles('fx '+k,p,'fx',{only:(l,w)=>w===AFX[k].label,dur:2.2}));}
  const pp=P0('basic',p=>{p.master.tuning=1;p.master.root=2;p.master.poly=2;p.layers[0].gen.parts=128;p.layers[0].fx=[Object.assign(newFx('unison'),{voices:7}),newFx('detune')];});
  push(await sweepContext('play/master',pp,'play',{only:(l,w)=>w==='Master'&&l!=='guard'&&l!=='budget'}));
  const bp=P0('basic',p=>{p.master.poly=8;p.master.budget=600;p.layers[0].gen.parts=128;p.layers[0].fx=[Object.assign(newFx('unison'),{voices:7})];});push(await sweepContext('play/budget',bp,'play',{only:(l,w)=>l==='budget'}));
  const ap=P0('basic',p=>{p.arp.on=1;p.arp.swing=0.2;});push(await sweepContext('play/arp',ap,'play',{only:(l,w)=>w==='Arpeggiator',ev:[{t:0,type:'on',note:57,vel:0.6},{t:0,type:'on',note:64,vel:0.6},{t:0,type:'on',note:67,vel:0.6}],dur:1.6}));
  return all;}
