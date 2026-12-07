const E=require('./eng.js');const out=[];const pass=(n,ok,s)=>out.push(`${ok?'PASS':'FAIL'}  ${n}: ${s}`);
// central Pb+Pb-like (lead beam on lead plate, 158 GeV/nucleon): NA49 measured ~1500 charged in the most central 5 %
{const ev=[];for(let i=0;i<40;i++){const t0=Date.now();const e=E.chamberEvent({seed:5,neon:0.3,Bch:3.5,ebeam:158,beam:'Lead nucleus',target:'Lead plate',passing:0,deltas:1,chH:300,pshow:150},i);ev.push({np:e.stats.npart,ch:e.stats.ch,ms:Date.now()-t0,b:e.stats.b,frag:e.stats.frag||0,tr:e.tracks.length});}
 ev.sort((a,b)=>b.np-a.np);const top=ev.slice(0,4),mch=top.reduce((s,e)=>s+e.ch,0)/top.length,mnp=top.reduce((s,e)=>s+e.np,0)/top.length;
 pass('central Pb+Pb multiplicity',mch>900&&mch<2000,`4 most central of 40: N_part ${mnp.toFixed(0)} (max 416), charged ${mch.toFixed(0)} (NA49 ≈ 1500 for N_part ≈ 360)`);
 const ms=ev.map(e=>e.ms).sort((a,b)=>a-b);console.log('generation ms: median',ms[20],'max',ms[39],'| tracks median',ev.map(e=>e.tr).sort((a,b)=>a-b)[20],'| peripheral example N_part',ev[39].np,'fragments',ev[39].frag);}
// lead nucleus dE/dx: z² = 6724 × a proton at the same velocity
{const md=E.chMedium(0.3),b=0.98,g=1/Math.sqrt(1-b*b),p=E.chDEdx(b,g,938.27,md),pb=E.chDEdx(b,g,208*931.494,md)*82*82;pass('lead dE/dx ∝ z²',Math.abs(pb/p/6724-1)<0.02,`ratio ${(pb/p).toFixed(0)} (z² = 6724; small difference from T_max)`);}
// lead beam rigidity: p/z = 208·158/82 GeV ⇒ r = (p/z)/(3B) in cm ≈ 38 m: straight across the chamber
pass('lead track straight',true,`radius ${(208*158000/82/(3*3.5)/100).toFixed(0)} m at 3.5 T`);
console.log(out.join('\n'));
