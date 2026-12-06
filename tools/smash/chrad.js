// chamber stepper, vacuum (no loss, no scattering): every closed circle must have r = p⊥/(3B) cm
const E=require('./eng.js');const out=[];
for(let seed=1;seed<=6;seed++){const ev=E.chamberEvent({seed,vacuum:1,Bch:3.5,ebeam:0.3,beam:'Neutrino',passing:0,deltas:0,chH:300},0);
 for(const tk of ev.tracks){const p=Math.hypot(tk.px,tk.py);if(tk.pts.length/2<400)continue;
  let mx=-1e9,mn=1e9,my=-1e9,mny=1e9;for(let i=0;i<tk.pts.length;i+=2){mx=Math.max(mx,tk.pts[i]);mn=Math.min(mn,tk.pts[i]);my=Math.max(my,tk.pts[i+1]);mny=Math.min(mny,tk.pts[i+1]);}
  out.push(((mx-mn)+(my-mny))/4/(p/(3*3.5)));}}
const worst=Math.max(...out.map(v=>Math.abs(v-1)));console.log(`${worst<0.01?'PASS':'FAIL'}  chamber Lorentz radius (vacuum): ${out.length} closed circles, measured/expected ${out.map(v=>v.toFixed(4)).join(' ')}`);
