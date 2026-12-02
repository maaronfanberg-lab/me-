// Gate R1: switching detail keeps the fluid. (a) 64→128→64 coefficient round trip; (b) live switch: field energy carries across
const E=require('./eng_new.js'),O=require('./eng_orig.js');
{const P=E.defaults();P.seed=2;P.fres=6;const sim=E.makeSim(P);for(let f=0;f<300;f++)E.frame(sim,100,100,()=>{});
 const a=sim.flCore.fl,b=E.fluidRegrid(a,128,a.L),c=E.fluidRegrid(b,64,a.L);let e=0,m=0;
 for(let i=0;i<a.wr.length;i++){e=Math.max(e,Math.abs(c.wr[i]-a.wr[i]),Math.abs(c.wi[i]-a.wi[i]));m=Math.max(m,Math.abs(a.wr[i]));}
 // Parseval: rms vorticity from coefficients (|ŵ|²/n⁴ summed) must match across grids
 const pr=fl=>{let s=0;for(let i=0;i<fl.wr.length;i++)s+=fl.wr[i]**2+fl.wi[i]**2;return Math.sqrt(s)/(fl.n*fl.n);};
 console.log('round trip max err / max coef',(e/m).toExponential(2),'| rms ω 64:',pr(a).toFixed(4),'128:',pr(b).toFixed(4));}
for(const [nm,M] of [['before',O],['after',E]]){const P=M.defaults();P.seed=2;P.fres=6;const sim=M.makeSim(P);const out=[];
 for(let f=0;f<420;f++){if(f===300)P.fres=7;M.frame(sim,100,100,()=>{});if(f===299||f===302||f===330||f===419)out.push(`f${f}: rms ${sim.fl.wrms.toFixed(2)} umax ${sim.fl.umax.toFixed(2)}`);}
 console.log(nm.padEnd(6),'switch 64→128 at frame 300 |',out.join(' | '));}
