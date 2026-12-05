// Noticeable chamber statistics (averaged over frames 150–400), across 3 seeds for the variation floor.
const E=require('./eng_new.js');
function stats(mod,seed){const P=E.defaults();P.seed=seed;P.view='Detector';Object.assign(P,mod);const sim=E.makeSim(P);const C=()=>sim.col;
 let bub=0,curv=0,nc=0,cl=[],livep=0,ev0=0,parts0=0,energy=0,drift=0,nd=0,frames=0,lastEv=0,mult=0,nev=0;const prevNp=[];
 for(let f=0;f<400;f++){const evBefore=sim.col.events,npBefore=sim.col.np;
  // bubble drift: sample bubble positions before/after
  const c=sim.col,sb=[];for(let b=0;b<c.bn;b+=97)if(c.ba[b]<P.blife)sb.push([b,c.bx[b],c.by[b]]);
  E.frame(sim,100,100,()=>{});
  const c2=sim.col;if(c2.events>evBefore){mult+=Math.max(0,c2.np-npBefore);nev+=c2.events-evBefore;}
  if(f>=150){frames++;let live=0;for(let b=0;b<c2.bn;b++)if(c2.ba[b]<P.blife)live++;bub+=live;
   livep+=c2.np;for(let j=0;j<c2.np;j++){if(!c2.q[j])continue;const pT=Math.hypot(c2.px[j],c2.py[j]);if(pT>1e-6){curv+=0.3*P.Bt/pT;nc++;cl.push(0.3*P.Bt/pT);}}
   for(const [b,x,y] of sb){if(c2.ba[b]<P.blife){drift+=Math.hypot(c2.bx[b]-x,c2.by[b]-y);nd++;}}}}
 cl.sort((a,b)=>a-b);return{liveTracks:livep/frames,medCurl:cl.length?cl[cl.length>>1]:0,bubbles:bub/frames,curl:nc?curv/nc:0,perEvent:nev?mult/nev:0,rate:sim.col.events,drift:nd?drift/nd:0,depositPerEvent:sim.col.deposit/Math.max(1,sim.col.events)};}
const keys=['liveTracks','medCurl','bubbles','curl','perEvent','rate','drift','depositPerEvent'];
const base=[1,2,3].map(s=>stats({},s));const mean={},sd={};for(const k of keys){const v=base.map(b=>b[k]);mean[k]=v.reduce((a,b)=>a+b)/3;sd[k]=Math.sqrt(v.reduce((a,b)=>a+(b-mean[k])**2,0)/2);}
console.log('baseline',keys.map(k=>`${k} ${mean[k].toPrecision(3)}±${sd[k].toPrecision(2)}`).join(' | '));
const T=process.argv[2]?Object.fromEntries(process.argv[2].split(',').map(k=>[k,{crate:[0.3,8],cm:[1.5,20],escale:[0.1,10],Q0:[0.5,5],Bt:[0,8],rho:[0.05,2],csp:[1,30],blife:[0.3,10],push:[0,5]}[k]])):{crate:[0.3,8],cm:[1.5,20],escale:[0.1,10],Q0:[0.5,5],Bt:[0,8],rho:[0.05,2],csp:[1,30],blife:[0.3,10],push:[0,5]};
for(const id in T){let best=null;for(const v of T[id]){const r=[1,2].map(s=>stats({[id]:v},s));for(const k of keys){const m=(r[0][k]+r[1][k])/2,rel=Math.abs(m-mean[k])/Math.max(Math.abs(mean[k]),1e-9),z=Math.abs(m-mean[k])/Math.max(sd[k],1e-9*Math.abs(mean[k])+1e-12);
   const score=Math.min(z/3,rel/0.25);if(!best||score>best.score)best={score,k,v,rel,z};}}
 console.log(id.padEnd(7),best.score>=1?'PASS':'FAIL',`via ${best.k} at ${best.v}: change ${(100*best.rel).toFixed(0)}%, ${best.z.toFixed(1)}× seed sd`);}
