const E=require('./eng.js');const r=E.rng(7);
const out=[];const pass=(n,ok,s)=>out.push(`${ok?'PASS':'FAIL'}  ${n}: ${s}`);
// 1. two-body decay closure: daughters' invariant mass = parent mass; 4-momentum conserved
{let worst=0,wp=0;for(let i=0;i<2000;i++){const P=E.produce(r,E.bw(r,E.M.Z,E.M.GZ),30),d=E.twoBody(r,P,E.M.mu,E.M.mu,'1+c2'),s=E.vadd(d[0],d[1]);worst=Math.max(worst,Math.abs(E.vmass(s)-E.vmass(P)));for(let k=0;k<4;k++)wp=Math.max(wp,Math.abs(s[k]-P[k]));}
 pass('decay closure',worst<1e-6&&wp<1e-6,`max |m(μμ)−m(Z)| ${worst.toExponential(1)} GeV, max |Δp| ${wp.toExponential(1)} GeV`);}
// 2. Breit–Wigner: median = M, half the samples within ±Γ/2 (Cauchy quartiles)
{const s=[];for(let i=0;i<40000;i++)s.push(E.bw(r,E.M.Z,E.M.GZ));s.sort((a,b)=>a-b);const med=s[20000],q1=s[10000],q3=s[30000];
 pass('Breit–Wigner',Math.abs(med-E.M.Z)<0.03&&Math.abs((q3-q1)-0.9592*E.M.GZ)<0.05,`median ${med.toFixed(3)} (M ${E.M.Z}), interquartile ${(q3-q1).toFixed(3)} (expected 0.959Γ = ${(0.9592*E.M.GZ).toFixed(3)} for tails trimmed at ±12Γ)`);}
// 3. Z→ℓℓ angular distribution 1+cos²θ: ⟨cos²θ⟩ = 2/5 (isotropic would be 1/3)
{let s=0;const n=40000;for(let i=0;i<n;i++){const P=[91.19,0,0,0],d=E.twoBody(r,P,0,0,'1+c2');s+=(d[0][3]/Math.hypot(d[0][1],d[0][2],d[0][3]))**2;}
 pass('1+cos²θ',Math.abs(s/n-0.4)<0.006,`⟨cos²θ⟩ ${(s/n).toFixed(4)} (expected 0.4000)`);}
// 4. Lorentz: a 1 GeV muon in 3.8 T circles at R = pT/(0.3B) = 0.877 m (inside the tracker the path should bend that much)
{const p={v:E.v4(3,0,0,E.M.mu),q:1,t:'mu',vz:0};const pr=E.propagate(p,{B:3.8});
 // fit radius from three points along the first 0.5 m of path
 const all=pr.pts,pts=[];for(let i=0;i<all.length;i+=3)if(Math.hypot(all[i],all[i+1])<1.2)pts.push(all[i],all[i+1],all[i+2]);let best=null;const a=[pts[0],pts[1]],bI=Math.floor(pts.length/3/2)*3,b=[pts[bI],pts[bI+1]],cI=pts.length-3,c=[pts[cI],pts[cI+1]];
 const d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1])),ux=((a[0]**2+a[1]**2)*(b[1]-c[1])+(b[0]**2+b[1]**2)*(c[1]-a[1])+(c[0]**2+c[1]**2)*(a[1]-b[1]))/d,uy=((a[0]**2+a[1]**2)*(c[0]-b[0])+(b[0]**2+b[1]**2)*(a[0]-c[0])+(c[0]**2+c[1]**2)*(b[0]-a[0]))/d;
 const R=Math.hypot(a[0]-ux,a[1]-uy),Rexp=3/(0.3*3.8);pass('Lorentz radius (3 GeV μ, 3.8 T)',Math.abs(R/Rexp-1)<0.01,`${R.toFixed(3)} m vs pT/0.3B = ${Rexp.toFixed(3)} m `);
 const turn=uy<0;pass('bending sense',turn,'positive charge turns clockwise in +z field: centre at y '+uy.toFixed(3));}
// 5. Lund fragmentation: ⟨z⟩ for pions with Pythia's a,b
{let s=0;const n=20000;for(let i=0;i<n;i++)s+=E.lundZ(r,0.14*0.14+2*0.335*0.335);pass('Lund ⟨z⟩',s/n>0.25&&s/n<0.5,`⟨z⟩ ${(s/n).toFixed(3)} for m⊥² ${(0.14**2+2*0.335**2).toFixed(3)} GeV² (a 0.68, b 0.98)`);}
// 6. jet energy kept: hadrons from a 100 GeV parton carry ~its momentum
{let se=0,n=300;for(let i=0;i<n;i++){const o=[];E.hadronize(r,E.v4(100,0,0,0),o,0);let s=0;for(const h of o)s+=h.v[0];se+=s;}pass('fragmentation energy',Math.abs(se/n/100-0.95)<0.07,`hadrons carry ${(se/n).toFixed(1)} of 100 GeV on average (remnant < 1.2 GeV light-cone dropped)`);}
// 7. reconstruction closure: Z→μμ events reconstruct near the Z with ~1 % resolution
{const ms=[];for(let i=0;i<600;i++){const ev=E.makeEvent({seed:3,proc:'Z bosons',pu:0,sqrts:13.6},i),rc=E.reconstruct(ev,{});if(rc.mll)ms.push(rc.mll);}
 ms.sort((a,b)=>a-b);const med=ms[ms.length>>1];pass('Z peak from reconstruction',Math.abs(med-91.19)<1.2,`${ms.length}/600 events reconstructed, median m(ℓℓ) ${med.toFixed(2)} GeV`);}
// 8. Higgs → γγ peak sits at 125
{const ms=[];for(let i=0;i<3000;i++){const ev=E.makeEvent({seed:5,proc:'Higgs → γγ',pu:0,sqrts:13.6},i),rc=E.reconstruct(ev,{});if(rc.mgg)ms.push(rc.mgg);}
 const near=ms.filter(m=>Math.abs(m-125.25)<2).length,side=ms.filter(m=>(m>129&&m<133)).length;pass('Higgs bump',near>2*side,`${near} events within ±2 GeV of 125 vs ${side} in a 4-GeV sideband (129–133)`);}
// 9. soft multiplicity: charged per unit η at 13 TeV
{let n=0;for(let i=0;i<200;i++){const ev=E.makeEvent({seed:9,proc:'Soft only',pu:0,sqrts:13},i);for(const p of ev.parts)if(p.q!==0)n++;}pass('dN_ch/dη at 13 TeV',Math.abs(n/200/5-6.46)<0.4,`${(n/200/5).toFixed(2)} per unit η (ALICE/CMS ≈ 6.5)`);}
console.log(out.join('\n'));
