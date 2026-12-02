const E=require('./engine.js');const [rD,CSA]=[+process.argv[2],+process.argv[3]];
const P=Object.assign(E.defaults(),{nx:128,nz:64,gamma:2,RaM:2e6,RaD:2e6*rD,CSA,SSD:0,seed:3,amp:1e-3});const S=E.make(P);let cf=0,n=0,cmin=1,cmax=0,ke=0;
while(S.t<100){E.step(S,0.05);if(S.t>40&&S.steps%10===0){E.velocity(S);const s=E.stats(S);cf+=s.cloud;ke+=s.ke;n++;cmin=Math.min(cmin,s.cloud);cmax=Math.max(cmax,s.cloud);}}
console.log(`rD ${rD} CSA ${CSA} c ${(1-rD-CSA).toFixed(2)} | cloud mean ${(cf/n).toFixed(3)} range ${cmin.toFixed(2)}–${cmax.toFixed(2)} | ke ${(ke/n).toExponential(1)}`);
