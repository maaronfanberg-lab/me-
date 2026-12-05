const E=require('./eng_new.js');const out=[];const ok=(name,val,pass,note)=>out.push(`${pass?'PASS':'FAIL'}  ${name}: ${val}${note?'  ('+note+')':''}`);
// C1 α_s(M_Z) vs PDG 0.1180
{const a=E.alphaS(91.1876**2);ok('α_s(M_Z) one-loop',a.toFixed(4),Math.abs(a-0.118)<0.0005,'PDG 0.1180');}
// C2 √s: (a) invariant under a boost  (b) non-relativistic limit = ½μv_rel²
{const c=4,m1=1,m2=3,v1=[1.2,0.3],v2=[-0.8,0.5];const a=E.sqrtS(m1,v1[0],v1[1],m2,v2[0],v2[1],c);
 // relativistic velocity addition: boost both by u along x
 const u=1.1,add=(v)=>{const g=1/Math.sqrt(1-u*u/(c*c)),d=1-v[0]*u/(c*c);return[(v[0]-u)/d,v[1]/(g*d)];};
 const b=E.sqrtS(m1,...add(v1),m2,...add(v2),c);ok('√s boost invariance',`${a.toFixed(6)} vs ${b.toFixed(6)}`,Math.abs(a-b)<1e-9*Math.max(1,a));
 const C=1e4,nr=E.sqrtS(m1,v1[0],v1[1],m2,v2[0],v2[1],C),mu=m1*m2/(m1+m2),vr2=(v1[0]-v2[0])**2+(v1[1]-v2[1])**2,an=0.5*mu*vr2;
 ok('√s non-relativistic limit',`${nr.toFixed(5)} vs ½μv² ${an.toFixed(5)}`,Math.abs(nr-an)/an<1e-3);}
// C3 Lorentz: circle radius with no energy loss vs r = pT/(0.3 q B)
{const P=E.defaults();P.Bt=2;P.rho=0;P.csp=6;P.Rd=6;const C=E.makeCollider(P);const sim={P,col:C,onsets:[],s:new Float64Array(64)};
 C.np=1;C.x[0]=0;C.y[0]=0;C.z[0]=0;C.px[0]=1;C.py[0]=0;C.pz[0]=0;C.q[0]=1;let xs=[],ys=[];
 for(let f=0;f<120;f++){E.collStep(sim,0.004);xs.push(C.x[0]);ys.push(C.y[0]);}
 // fit circle: centre should be (0,-r) for q=+1 turning clockwise
 const r=1/(0.3*2),cx=0,cy=-r;let err=0;for(let k=0;k<xs.length;k++)err=Math.max(err,Math.abs(Math.hypot(xs[k]-cx,ys[k]-cy)-r));
 ok('helix radius (1 GeV, 2 T)',`r=${r.toFixed(4)} m, max deviation ${err.toExponential(1)} m`,err<1e-3*r,'clockwise for +q');}
// C4 Bethe–Bloch: (a) dE/dx minimum in liquid H₂ ≈ 4 MeV cm²/g·ρ (PDG 4.03 MeV cm²/g) (b) range = ∫dE/(dE/dx) vs tracked range
{let mn=1e9;for(let bg=0.5;bg<50;bg*=1.02)mn=Math.min(mn,E.dEdx(1,bg,1));ok('dE/dx minimum per (g/cm²)',`${(mn*10).toFixed(2)} MeV cm²/g`,mn*10>1.6&&mn*10<4.1,'PDG: 1.6 (heavy) – 4.03 (H₂) MeV cm²/g; Z/A=0.5 gives ~2');
 const P=E.defaults();P.Bt=0;P.rho=1.5;P.csp=6;P.Rd=50;const C=E.makeCollider(P);const sim={P,col:C,onsets:[],s:new Float64Array(64)};
 const p0=0.5;C.np=1;C.x[0]=-40;C.y[0]=0;C.px[0]=p0;C.q[0]=1;let f=0;while(C.np&&f<200000){E.collStep(sim,0.004);f++;}const xr=C.np?NaN:null;
 // tracked range: last bubble x (approx stopping point)
 let xmax=-1e9;for(let b=0;b<C.bn;b++)xmax=Math.max(xmax,C.bx[b]);const tracked=xmax+40;
 let R=0;const m=0.13957;for(let p=0.02;p<p0;p+=1e-4){const En=Math.sqrt(p*p+m*m);R+=(p/En)*1e-4/E.dEdx(1,p/m,1.5);}   // dE = β dp
 ok('range of a 0.5 GeV/c pion in ρ=1.5',`tracked ${tracked.toFixed(3)} m vs ∫ ${R.toFixed(3)} m`,Math.abs(tracked-R)/R<0.03);}
// C5 shower: energy conservation and Sudakov no-emission probability (first slice structure) vs direct integral
{let worst=0,mult=[];const r=(()=>{let a=12345;return()=>{a^=a<<13;a>>>=0;a^=a>>>17;a^=a<<5;a>>>=0;return a/4294967296;};})();
 for(let k=0;k<400;k++){const fin=[];E.shower(50,[0,0,1],'q',1,Math.PI/2,1,r,fin);const s=fin.reduce((p,c)=>p+c[0],0);worst=Math.max(worst,Math.abs(s-50));mult.push(fin.length);}
 ok('shower energy conservation (50 GeV quark, 400 showers)',`max error ${worst.toExponential(1)} GeV`,worst<1e-9);
 // no-emission probability: run showers with a huge Q0 band… simulate fraction of quarks that never branch, vs Δ = exp(−∫dθ²/θ² ∫α_s P dz/2π)
 const Eq=50,Q0=1;let none=0,NT=4000;for(let k=0;k<NT;k++){const fin=[];const c=E.shower(Eq,[0,0,1],'q',1,Math.PI/2,Q0,r,fin);if(c===0)none++;}
 let I=0;const thMin=4*Q0/Eq,M=4000;for(let i=0;i<M;i++){const lt=Math.log(thMin)+(i+0.5)*(Math.log(Math.PI/2)-Math.log(thMin))/M,th=Math.exp(lt),cc=Q0/(Eq*th);if(cc>=0.25)continue;
  const rt=Math.sqrt(1-4*cc),z0=(1-rt)/2,z1=(1+rt)/2;let s=0;const K=400;for(let j=0;j<K;j++){const z=z0+(j+0.5)*(z1-z0)/K,kt=z*(1-z)*Eq*th;s+=E.alphaS(kt*kt)*E.Pqq(z)*(z1-z0)/K;}
  I+=2*(Math.log(Math.PI/2)-Math.log(thMin))/M*s/(2*Math.PI);}
 const an=Math.exp(-I),sim=none/NT,se=Math.sqrt(an*(1-an)/NT);
 ok('Sudakov no-emission probability (50 GeV quark)',`shower ${sim.toFixed(3)} vs analytic ${an.toFixed(3)} ±${se.toFixed(3)}`,Math.abs(sim-an)<Math.max(4*se,0.04*an),'discrete slices vs fine integral');
 const mm=mult.reduce((p,c)=>p+c,0)/mult.length;out.push(`info  mean partons per 50 GeV quark: ${mm.toFixed(1)}`);}
console.log(out.join('\n'));
