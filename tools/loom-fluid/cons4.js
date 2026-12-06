const E=require('./engine2.js');
function setup(withB){const n=64,L=6,fl=E.makeFluid(n,L),k0=2*Math.PI/L;
 for(let i=0;i<n*n;i++)fl.inv[i]=fl.k2[i]>0?1/fl.k2[i]:0;fl.aCache=2;
 let a=12345;const r=()=>{a=(a*1103515245+12345)%2147483648;return a/2147483648-0.5;};
 for(let id=0;id<n*n;id++){const kk=Math.sqrt(fl.k2[id])/k0;if(kk>0&&kk<2.2){fl.wr[id]=r()*n*n;fl.wi[id]=r()*n*n;const t1=r(),t2=r();if(withB){fl.tr[id]=t1*n*n;fl.ti[id]=t2*n*n;}}}
 for(let id=0;id<n*n;id++){const p=fl.pid[id];if(p>id){for(const [R,I] of [[fl.wr,fl.wi],[fl.tr,fl.ti]]){const x=(R[id]+R[p])/2,y=(I[id]-I[p])/2;R[id]=x;R[p]=x;I[id]=y;I[p]=-y;}}}
 return fl;}
function inv(fl){let K=0,Z=0,B=0;for(let i=0;i<fl.n**2;i++){const w2=fl.wr[i]**2+fl.wi[i]**2;Z+=w2;if(fl.k2[i]>0)K+=w2/fl.k2[i];B+=fl.tr[i]**2+fl.ti[i]**2;}return[K/2,Z,B/2];}
{const fl=setup(false),c={alpha:0,N2:0,cool:0,nu:0,kappa:0},i0=inv(fl);for(let s=0;s<100;s++)E.fluidStep(fl,0.002,c);const i1=inv(fl);
 console.log('no heat:   energy',(i1[0]/i0[0]-1).toExponential(2),' enstrophy',(i1[1]/i0[1]-1).toExponential(2),' (old engine: -1.03e-3, -1.94e-3)');}
{const N2=0.7,fl=setup(true),c={alpha:0,N2,cool:0,nu:0,kappa:0,noElev:1},i0=inv(fl);for(let s=0;s<100;s++)E.fluidStep(fl,0.002,c);const i1=inv(fl);
 const T0=i0[0]-i0[2]/N2,T1=i1[0]-i1[2]/N2;console.log('heated:    K changed',(i1[0]/i0[0]-1).toExponential(2),' K − ⟨b²⟩/2N² changed',((T1-T0)/i0[0]).toExponential(2),'(of K)');}
