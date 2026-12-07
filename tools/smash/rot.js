const A=require('./eng_a.js'),B=require('./eng.js');const out=[];const pass=(n,ok,s)=>out.push(`${ok?'PASS':'FAIL'}  ${n}: ${s}`);
// 1. additive: field straight in (and no field direction given) reproduce the previous build bit for bit
{let diff=0,tot=0;for(const bd of [undefined,[0,0,1]])for(let seed=1;seed<=4;seed++){const P={seed,neon:0.3,Bch:3.5,ebeam:200,beam:'Pion',passing:2,deltas:1,chH:300,Bdir:bd};
 const a=A.chamberEvent(P,0),b=B.chamberEvent(P,0);if(a.tracks.length!==b.tracks.length){diff+=1e9;continue;}
 for(let k=0;k<a.tracks.length;k++){const x=a.tracks[k].pts,y=b.tracks[k].pts;tot+=x.length;if(x.length!==y.length){diff+=1e6;continue;}for(let i=0;i<x.length;i++)if(x[i]!==y[i])diff++;}}
 pass('rotation off is bit-identical',diff===0,`${diff} of ${tot} coordinates differ (8 events, with and without an explicit straight-in field)`);}
// 2. 3-D stepper in vacuum: closed circles at r = p⊥/(3B) when the field is a hair off straight-in (forces the 3-D path)
{const rs=[];for(let seed=1;seed<=6;seed++){const ev=B.chamberEvent({seed,vacuum:1,Bch:3.5,ebeam:0.3,beam:'Neutrino',passing:0,deltas:0,chH:300,Bdir:[0,Math.sin(1e-7),Math.cos(1e-7)]},0);
 for(const tk of ev.tracks){if(tk.pts.length/2<400)continue;const p=Math.hypot(tk.px,tk.py);let mx=-1e9,mn=1e9,my=-1e9,mny=1e9;for(let i=0;i<tk.pts.length;i+=2){mx=Math.max(mx,tk.pts[i]);mn=Math.min(mn,tk.pts[i]);my=Math.max(my,tk.pts[i+1]);mny=Math.min(mny,tk.pts[i+1]);}rs.push(((mx-mn)+(my-mny))/4/(p/(3*3.5)));}}
 const w=Math.max(...rs.map(v=>Math.abs(v-1)));pass('3-D Lorentz radius (vacuum)',w<0.01&&rs.length>3,`${rs.length} circles, measured/expected ${Math.min(...rs).toFixed(4)}–${Math.max(...rs).toFixed(4)}`);}
// 3. bending sense agrees with the 2-D stepper: first 20 points of the first track nearly coincide
{const P={seed:3,vacuum:1,Bch:3.5,ebeam:0.3,beam:'Neutrino',passing:0,deltas:0,chH:300};const a=B.chamberEvent(Object.assign({},P,{Bdir:[0,0,1]}),0),b=B.chamberEvent(Object.assign({},P,{Bdir:[0,Math.sin(1e-7),Math.cos(1e-7)]}),0);
 const x=a.tracks[0].pts,y=b.tracks[0].pts;let m=0;for(let i=0;i<40&&i<x.length&&i<y.length;i++)m=Math.max(m,Math.abs(x[i]-y[i]));pass('3-D turns the same way as 2-D',m<0.5,`max separation over the first 20 points ${m.toFixed(3)} cm (step sizes differ slightly)`);}
// 4. field along the beam: a particle moving across it circles in the x–z plane, so its x–y projection stays on a horizontal line
{const ev=B.chamberEvent({seed:1,vacuum:1,Bch:3.5,ebeam:0.3,beam:'Neutrino',passing:0,deltas:0,chH:300,Bdir:[0,1,0]},0);let worst=0,n=0;
 for(const tk of ev.tracks){const p=Math.hypot(tk.px,tk.py,tk.pz);if(tk.pts.length<200)continue;const y0=tk.pts[1],py0=null;let dy=0;for(let i=1;i<tk.pts.length;i+=2)dy=Math.max(dy,Math.abs(tk.pts[i]-y0));const travel=Math.abs(tk.py)/p*(tk.ts[tk.ts.length-1]-tk.ts[0]);worst=Math.max(worst,Math.abs(dy-travel)/Math.max(1,travel));n++;}
 pass('field along the beam: y-motion is pure drift',worst<0.02&&n>0,`${n} tracks; |Δy − v_y t| relative ${worst.toExponential(1)} (momentum along B is conserved)`);}
console.log(out.join('\n'));
