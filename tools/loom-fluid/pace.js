// on-screen speed in the chamber: mean bubble drift and track advance per frame, at Flow's slowest and fastest time settings
const E=require(process.argv[2]);
function speed(mod){const P=E.defaults();P.seed=2;Object.assign(P,mod);const sim=E.makeSim(P);let d=0,n=0,adv=0,na=0;
 for(let f=0;f<300;f++){const C=sim.col,sb=[];for(let b=0;b<C.bn;b+=53)if(C.ba[b]<P.blife)sb.push([b,C.bx[b],C.by[b]]);const pos=[];for(let j=0;j<C.np;j++)pos.push([C.x[j],C.y[j]]);
  E.frame(sim,100,100,()=>{});if(f<150)continue;for(const [b,x,y] of sb)if(C.ba[b]<P.blife){d+=Math.hypot(C.bx[b]-x,C.by[b]-y);n++;}
  for(let j=0;j<Math.min(pos.length,C.np);j++){const s=Math.hypot(C.x[j]-pos[j][0],C.y[j]-pos[j][1]);if(s<1){adv+=s;na++;}}}
 return{drift:(d/Math.max(n,1)*1000).toFixed(2),track:(adv/Math.max(na,1)*1000).toFixed(1),events:sim.col.events};}
for(const [nm,m] of [['Flow slowest (sub 3, dt .002)',{sub:3,dt:0.002}],['default',{}],['Flow fastest (sub 10, dt .006)',{sub:10,dt:0.006}],['pace 0.1',{pace:0.1}],['pace 1.0',{pace:1}]]){const r=speed(m);console.log(nm.padEnd(32),'bubble drift',r.drift,'mm/frame | track',r.track,'mm/frame | collisions',r.events);}
