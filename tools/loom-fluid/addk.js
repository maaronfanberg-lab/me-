// additive: with Swirls across = 0 the new build must match the pre-ring build bit for bit
const A=require('./eng_a.js'),B=require('./eng_new.js'),R=require('./render.js');
for(const seed of [3,7]){const pa=A.defaults(),pb=B.defaults();pa.seed=pb.seed=seed;
 const ra=R(A,pa,{frames:300,W:108,H:192,silk:false}),rb=R(B,pb,{frames:300,W:108,H:192,silk:false});
 let diff=0;for(let i=0;i<ra.img.length;i++)if(ra.img[i]!==rb.img[i])diff++;
 let sd=0;for(let i=0;i<ra.sim.s.length;i++)if(ra.sim.s[i]!==rb.sim.s[i])sd++;console.log('seed',seed,'pixels differing',diff,'state values differing',sd);}
