// eddy scale of the liquid: energy-weighted mean wavenumber in box units (≈ eddies across the box)
const E=require('./eng_new.js'),R=require('./render.js');
function kE(fl){const n=fl.n,k0=2*Math.PI/fl.L;let num=0,den=0;for(let i=0;i<n*n;i++){if(!fl.mask[i])continue;const k2=fl.k2[i];if(k2<=0)continue;const e=(fl.wr[i]**2+fl.wi[i]**2)/k2;num+=Math.sqrt(k2)/k0*e;den+=e;}return num/den;}
module.exports=kE;
if(require.main===module){const set=JSON.parse(process.argv[2]||'{}'),fr=+(process.argv[3]||500);
 const P=E.defaults();P.seed=3;Object.assign(P,set);const r=R(E,P,{frames:fr,W:108,H:192,silk:false});
 console.log(JSON.stringify(set),'kE',kE(r.sim.flCore.fl).toFixed(2),'wrms',r.sim.fl.wrms.toFixed(2),'umax',r.sim.fl.umax.toFixed(2),'n',r.sim.fl.n);}
