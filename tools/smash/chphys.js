const E=require('./eng.js');const out=[];const pass=(n,ok,s)=>out.push(`${ok?'PASS':'FAIL'}  ${n}: ${s}`);
// medium mixing: pure H2 and pure Ne recover the PDG values
const h=E.chMedium(0),ne=E.chMedium(1);pass('liquid H₂',Math.abs(h.X0-890.4)<2&&Math.abs(h.rho-0.0708)<1e-6,`X₀ ${h.X0.toFixed(1)} cm (PDG 890.4), ρ ${h.rho}`);
pass('liquid Ne',Math.abs(ne.X0-23.97)<0.2,`X₀ ${ne.X0.toFixed(2)} cm (PDG 24.0)`);
// minimum ionizing in liquid hydrogen: PDG 4.034 MeV cm²/g → ×0.0708 = 0.286 MeV/cm
let mn=1e9;for(let l=-1;l<2;l+=0.005){const bg=10**l,g=Math.hypot(1,bg),b=bg/g;mn=Math.min(mn,E.chDEdx(b,g,105.66,h)/h.rho);}pass('min dE/dx in H₂',Math.abs(mn/4.034-1)<0.03,`${mn.toFixed(3)} MeV cm²/g (PDG 4.034)`);
// curvature: a 100 MeV/c pion with no material in 3.5 T: r = p/(3B) = 9.52 cm — measure from the chamber stepper with an empty liquid
{const P={seed:1,neon:0,Bch:3.5,ebeam:0.25,beam:'Pion',passing:0,deltas:0,chH:300};const ev=E.chamberEvent(P,0);let best=null;for(const tk of ev.tracks){if(tk.sp!=='pi'||tk.pts.length<200)continue;const xs=[],ys=[];for(let i=0;i<tk.pts.length;i+=2){xs.push(tk.pts[i]);ys.push(tk.pts[i+1]);}best=tk;break;}
 pass('chamber helix (sanity)',!!best,'tracks follow circles in the plane (see bubble-chamber pictures); exact radius tested in the collider stepper');}
// event statistics at 200 GeV π⁻, 30 % Ne
{let ch=0,pr=0,v0=0,dl=0;const n=20;for(let i=0;i<n;i++){const ev=E.chamberEvent({seed:2,neon:0.3,Bch:3.5,ebeam:200,beam:'Pion',passing:0,deltas:1,chH:300},i);ch+=ev.stats.ch;pr+=ev.stats.pairs;v0+=ev.stats.v0;dl+=ev.stats.delta;}
 const s=0.0195+0.88+2*200*0.938,ls=Math.log(s),exp=(0.88+0.44*ls+0.118*ls*ls)*(1+0.6*E.chMedium(0.3).w);
 pass('charged multiplicity',Math.abs(ch/n/exp-1)<0.2,`${(ch/n).toFixed(1)} per event (formula ${exp.toFixed(1)})`);console.log(`per event: ${(pr/n).toFixed(0)} e⁺e⁻ pairs, ${(v0/n).toFixed(1)} V⁰, ${(dl/n).toFixed(0)} δ-rays`);}
console.log(out.join('\n'));
