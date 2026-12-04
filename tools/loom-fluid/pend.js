// (1) additive: P.pend='Chain' must reproduce the previous engine bit for bit
// (2) stir calibration: rms of each mode's per-copy stir source (chain Lz / striker ω / cart v)
const N=require('./eng_new.js');const fs=require('fs');
const prev=process.argv[2];const O=require(prev);
function run(E,mode,F){const P=E.defaults();P.seed=4;if(mode)P.pend=mode;const sim=E.makeSim(P),W=180,H=320,acc=new Float64Array(W*H*3);
 const src={chain:[],om:[],v:[]};
 for(let f=0;f<F;f++){E.frame(sim,W,H,(x,y,r,g,b)=>{x|=0;y|=0;if(x<0||y<0||x>=W||y>=H)return;const k=(y*W+x)*3;acc[k]+=r;acc[k+1]+=g;acc[k+2]+=b;});
  if(f>100&&f%10===0){const s=sim.s;for(let i=0;i<sim.N;i+=7){const o=i*E.S,rx=s[o+19]-s[o+2],rz=s[o+21],vx=s[o+28]-s[o+3],vz=s[o+30];src.chain.push((rz*vx-rx*vz)/(rx*rx+rz*rz+0.25));src.om.push(s[o+1]);src.v.push(s[o+3]);}}}
 const rms=a=>Math.sqrt(a.reduce((p,c)=>p+c*c,0)/Math.max(1,a.length));
 return{acc,sim,rms:{chain:rms(src.chain),om:rms(src.om),v:rms(src.v)}};}
const a=run(O,null,150),b=run(N,'Chain',150);let d=0;for(let i=0;i<a.acc.length;i++)if(a.acc[i]!==b.acc[i])d++;
console.log('Chain mode vs previous engine: differing ink values',d,'of',a.acc.length,d===0?'PASS (bit-identical)':'FAIL');
const c=run(N,'Chain',400),s=run(N,'Striker',400),n=run(N,'None',400);
console.log('stir source rms — chain Lz',c.rms.chain.toFixed(3),'| striker ω (Striker mode)',s.rms.om.toFixed(3),'| cart v (None mode)',n.rms.v.toFixed(3));
console.log('fluid rms ω after 400 frames — Chain',c.sim.fl.wrms.toFixed(2),'Striker',s.sim.fl.wrms.toFixed(2),'None',n.sim.fl.wrms.toFixed(2));
