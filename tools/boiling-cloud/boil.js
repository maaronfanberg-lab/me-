const fs=require('fs'),E=require('./engine.js'),{paint}=require('./paint.js');
const [tag,RaD,RaM,CSA,SSD,T,wdrag]=[process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5],+process.argv[6],+process.argv[7],+(process.argv[8]||0)];
const P=Object.assign(E.defaults(),{nx:256,nz:128,gamma:2,RaD,RaM,CSA,SSD,seed:3,amp:1e-3,wdrag});const S=E.make(P);const t0=Date.now();const snaps=[];
while(S.t<T){E.step(S,0.05);for(const ts of [T*0.5,T*0.75])if(!snaps.includes(ts)&&S.t>=ts){snaps.push(ts);const img=paint(S,512,256,'cream');fs.writeFileSync(`${tag}_${Math.round(ts)}.ppm`,Buffer.concat([Buffer.from('P6 512 256 255\n'),Buffer.from(img)]));}}
E.velocity(S);const st=E.stats(S);
for(const g of ['cream','black']){const img=paint(S,512,256,g);fs.writeFileSync(`${tag}_${g}.ppm`,Buffer.concat([Buffer.from('P6 512 256 255\n'),Buffer.from(img)]));}
console.log(tag,'t',S.t.toFixed(1),'steps',S.steps,'ms/step',((Date.now()-t0)/S.steps).toFixed(0),'cloud',st.cloud.toFixed(2),'ke',st.ke.toExponential(2));
