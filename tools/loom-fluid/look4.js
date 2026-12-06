const E=require('./eng_new.js'),R=require('./render.js');const set=JSON.parse(process.argv[2]),tag=process.argv[3],fr=+(process.argv[4]||600);
const P=E.defaults();P.seed=3;Object.assign(P,set);const t0=Date.now();const r=R(E,P,{frames:fr,W:216,H:384,silk:false});R.ppm(r,`l4_${tag}.ppm`);
const e=r.sim.fl.E;console.log(tag,JSON.stringify(set),'ms/f',((Date.now()-t0)/fr).toFixed(1),'n',r.sim.fl.n,'K',e.K.toFixed(3),'heat',e.heat.toFixed(3),'stir',e.stir.toFixed(3),'drag',e.drag.toFixed(3),'umax',r.sim.fl.umax.toFixed(2),'brms',r.sim.fl.brms.toFixed(2));
