// Gate 4: resize keeps the field (old code: fresh fluid each frame). Same Rd → identical to before; drifting Rd → field survives
const E=require('./eng_new.js'),O=require('./eng_orig.js');
for(const [nm,M] of [['orig',O],['new',E]]){const P=M.defaults();P.seed=3;const sim=M.makeSim(P);const ws=[];
 for(let f=0;f<400;f++){P.Rd=3+0.3*Math.sin(f/60);M.frame(sim,100,100,()=>{});if(f%100===99)ws.push(sim.fl.wrms.toFixed(2)+'/'+sim.fl.umax.toFixed(2));}
 console.log(nm,'Rd drifting — wrms/umax at f=100..400:',ws.join('  '));}
