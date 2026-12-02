// Check C2: latent heat does the work. Same dry stratification (Ra_D = 400 < 657.5, dry-stable) with Ra_M = 5000:
//  (a) saturated layer (CSA = 1 → base state saturated everywhere): must convect (moist Ra 5000 > 657.5)
//  (b) dry surface (SSD = 10 → unsaturated everywhere): must decay
const E=require('./engine.js');
function run(o){const P=Object.assign(E.defaults(),{nx:64,nz:32,gamma:2*Math.PI*Math.SQRT2/Math.PI,RaD:400,RaM:5000,Pr:0.7,amp:1e-4,cfl:1},o);const S=E.make(P);
 E.velocity(S);let s0=null;while(S.t<150){E.step(S,0.05);if(s0===null&&S.t>5){E.velocity(S);s0=E.stats(S);}}E.velocity(S);const s1=E.stats(S);return{grow:s1.ke/s0.ke,cloud:s1.cloud};}
const a=run({SSD:0,CSA:1}),b=run({SSD:10,CSA:0});
console.log('(a) saturated: KE ×',a.grow.toExponential(2),'cloud fraction',a.cloud.toFixed(2),a.grow>100?'PASS (convects)':'FAIL');
console.log('(b) dry      : KE ×',b.grow.toExponential(2),'cloud fraction',b.cloud.toFixed(2),b.grow<0.01?'PASS (decays)':'FAIL');
