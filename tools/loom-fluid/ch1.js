const E=require('./eng_new.js'),R=require('./render.js');const set=JSON.parse(process.argv[2]),tag=process.argv[3],fr=+(process.argv[4]||400);
const P=E.defaults();P.seed=3;Object.assign(P,set);const t0=Date.now();const r=R(E,P,{frames:fr,W:216,H:384,silk:false});R.ppm(r,`ch_${tag}.ppm`);
const S=r.sim;let ne=0;for(const p of S.parts)if(p.M===0.511)ne++;
console.log(tag,JSON.stringify(set),'ms/f',((Date.now()-t0)/fr).toFixed(1),'parts',S.parts.length,'e',ne,'droplets',S.dCount,'alive',S.N,'brms',S.fl.brms.toFixed(3));
