// derivation check two ways: a single convective mode grows at the rate the dispersion relation gives.
// (σ+α+νk²)(σ+1/τ+κk²) = N²·kx²/k²  (a = 2)  — measure σ from the code's own time stepping.
const E=require('./engine2.js');const n=32,L=6,fl=E.makeFluid(n,L);
const c={alpha:0.4,N2:0.02,cool:1/8,nu:0.001,kappa:0.002};
const kxi=2,kyi=1,k0=2*Math.PI/L;   // mode (2,1)
const id=kyi*n+kxi,ip=fl.pid[id];fl.tr[id]=1e-6*n*n;fl.tr[ip]=1e-6*n*n;
const flaw=2;
// fluidLaw is internal; set inv for a=2
for(let i=0;i<n*n;i++)fl.inv[i]=fl.k2[i]>0?1/fl.k2[i]:0;fl.aCache=2;
const dt=0.01;let prev=null;const amps=[];
for(let s=0;s<6000;s++){E.fluidStep(fl,dt,c);if(s%1000===999){const a=Math.hypot(fl.wr[id],fl.wi[id],fl.tr[id],fl.ti[id]);amps.push(a);}}
const sig=Math.log(amps[5]/amps[4])/(1000*dt);
const kx=kxi*k0,k2=(kxi*kxi+kyi*kyi)*k0*k0,km=(n/3)*k0,h4=15/(km**4);
const A=c.alpha+c.nu*k2+h4*k2*k2,B=c.cool+c.kappa*k2+h4*k2*k2,G=c.N2*kx*kx/k2;
const th=(-(A+B)+Math.sqrt((A-B)**2+4*G))/2;
console.log('measured σ',sig.toFixed(5),'theory σ',th.toFixed(5),'rel err',Math.abs(sig/th-1).toExponential(2));
// stable case: N² below α/τ-ish gives decay
