// BOILING CLOUD — moist Rayleigh–Bénard convection, 2D Boussinesq, after Pauluis & Schumacher (2010, Commun. Math. Sci. 8:295;
// JFM 648:509). Dimensionless (length H, buoyancy M0−MH, time sqrt(H/(M0−MH))):
//   ω_t + u·∇ω = ∂B/∂x + ν∇²ω,      ∇²ψ = ω,  u_x = −∂ψ/∂z, u_z = ∂ψ/∂x
//   D'_t + u·∇D' = κ∇²D' + (Ra_D/Ra_M) u_z
//   M'_t + u·∇M' = κ∇²M' + u_z
//   B = max(M', D' + SSD + (1 − Ra_D/Ra_M) z − CSA z)          (paper eq. 11)
//   ν = sqrt(Pr/Ra_M), κ = 1/sqrt(Pr Ra_M); cloud water q_l = M' − (D' + SSD + (1−Ra_D/Ra_M) z − CSA z) > 0
// Box: periodic in x (width Γ), free-slip walls at z = 0, 1 where ψ = ω = D' = M' = 0.
// Numerics: node grid; Poisson and implicit diffusion by FFT in x + tridiagonal in z (exact for the discrete Laplacian);
// advection semi-Lagrangian (RK2 back-trace, monotone cubic interpolation). Deterministic: seeded noise only.
'use strict';
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function makeFFT(n){const rev=new Uint32Array(n),lg=Math.log2(n);for(let i=0;i<n;i++){let r=0;for(let b=0;b<lg;b++)r|=((i>>b)&1)<<(lg-1-b);rev[i]=r;}
 const c=new Float64Array(n/2),s=new Float64Array(n/2);for(let i=0;i<n/2;i++){c[i]=Math.cos(2*Math.PI*i/n);s[i]=-Math.sin(2*Math.PI*i/n);}return{n,rev,c,s};}
function fft(F,re,im,inv){const n=F.n,rev=F.rev;for(let i=0;i<n;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
 for(let size=2;size<=n;size<<=1){const h=size>>1,st=n/size;for(let i=0;i<n;i+=size)for(let j=0;j<h;j++){const wr=F.c[j*st],wi=inv?-F.s[j*st]:F.s[j*st],a=i+j,b=a+h;
  const xr=re[b]*wr-im[b]*wi,xi=re[b]*wi+im[b]*wr;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;}}
 if(inv)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}}
function defaults(){return{nx:256,nz:128,gamma:2,RaM:2e6,RaD:1e6,Pr:0.7,SSD:0,CSA:0.3,seed:1,amp:1e-3,cfl:1.2,wdrag:0};}
function make(P){const nx=P.nx,nz=P.nz,N=nx*(nz+1),A=()=>new Float64Array(N);
 const S={P,nx,nz,dx:P.gamma/nx,dz:1/nz,w:A(),D:A(),M:A(),psi:A(),ux:A(),uz:A(),t1:A(),t2:A(),t3:A(),B:A(),F:makeFFT(nx),
  re:new Float64Array(nx),im:new Float64Array(nx),Fr:new Float64Array(N),Fi:new Float64Array(N),cp:new Float64Array(nz+1),dr:new Float64Array(nz+1),di:new Float64Array(nz+1),t:0,steps:0};
 S.nu=Math.sqrt(P.Pr/P.RaM);S.ka=1/Math.sqrt(P.Pr*P.RaM);
 const r=rng(P.seed);for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;S.D[k]=P.amp*(r()-0.5);S.M[k]=P.amp*(r()-0.5);}
 return S;}
// solve (a·L − b) f = rhs per x-mode, L = discrete Laplacian (2nd order), f = 0 at walls. Used for Poisson (a=1,b=0) and
// implicit diffusion (a=−dt·κ, b=−1 → (1 − dt κ L) f = rhs).
function helm(S,rhs,out,a,b){const nx=S.nx,nz=S.nz,dx=S.dx,dz2=S.dz*S.dz,Fr=S.Fr,Fi=S.Fi,re=S.re,im=S.im;
 for(let j=1;j<nz;j++){for(let i=0;i<nx;i++){re[i]=rhs[j*nx+i];im[i]=0;}fft(S.F,re,im,false);for(let i=0;i<nx;i++){Fr[j*nx+i]=re[i];Fi[j*nx+i]=im[i];}}
 const cp=S.cp,dr=S.dr,di=S.di;
 for(let i=0;i<nx;i++){const k2=(2-2*Math.cos(2*Math.PI*i/nx))/(dx*dx);           // modified wavenumber: exact for the FD Laplacian
  const off=a/dz2,diag=a*(-2/dz2-k2)-b;                                          // tridiagonal: off, diag, off
  // Thomas algorithm over j=1..nz-1
  let prev=0;for(let j=1;j<nz;j++){const m=diag-(j>1?off*cp[j-1]:0);cp[j]=off/m;const pr=j>1?dr[j-1]:0,pi=j>1?di[j-1]:0;dr[j]=(Fr[j*nx+i]-off*pr)/m;di[j]=(Fi[j*nx+i]-off*pi)/m;}
  for(let j=nz-2;j>=1;j--){dr[j]-=cp[j]*dr[j+1];di[j]-=cp[j]*di[j+1];}
  for(let j=1;j<nz;j++){Fr[j*nx+i]=dr[j];Fi[j*nx+i]=di[j];}}
 for(let j=1;j<nz;j++){for(let i=0;i<nx;i++){re[i]=Fr[j*nx+i];im[i]=Fi[j*nx+i];}fft(S.F,re,im,true);for(let i=0;i<nx;i++)out[j*nx+i]=re[i];}
 for(let i=0;i<nx;i++){out[i]=0;out[nz*nx+i]=0;}}
function velocity(S){const nx=S.nx,nz=S.nz;helm(S,S.w,S.psi,1,0);let um=0;
 for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i,ip=j*nx+(i+1)%nx,im=j*nx+(i+nx-1)%nx;
  S.ux[k]=-(S.psi[k+nx]-S.psi[k-nx])/(2*S.dz);S.uz[k]=(S.psi[ip]-S.psi[im])/(2*S.dx);um=Math.max(um,Math.abs(S.ux[k])/S.dx+Math.abs(S.uz[k])/S.dz);}
 for(let i=0;i<nx;i++){S.ux[i]=S.ux[nx+i];S.uz[i]=0;S.ux[nz*nx+i]=S.ux[(nz-1)*nx+i];S.uz[nz*nx+i]=0;} // free slip: u_x copies, u_z = 0
 S.umax=um;}
// bilinear velocity at (x,z) in grid units
function velAt(S,gx,gz,o){const nx=S.nx,nz=S.nz;gz=Math.max(0,Math.min(nz,gz));gx-=nx*Math.floor(gx/nx);if(gx>=nx)gx=0;
 const i0=gx|0,j0=Math.min(nz-1,gz|0),fx=gx-i0,fz=gz-j0,i1=(i0+1)%nx,a=j0*nx,b=a+nx;
 o[0]=(S.ux[a+i0]*(1-fx)+S.ux[a+i1]*fx)*(1-fz)+(S.ux[b+i0]*(1-fx)+S.ux[b+i1]*fx)*fz;
 o[1]=(S.uz[a+i0]*(1-fx)+S.uz[a+i1]*fx)*(1-fz)+(S.uz[b+i0]*(1-fx)+S.uz[b+i1]*fx)*fz;}
// cubic (Catmull-Rom) along 4 samples; clamped version limits to the middle pair
function cr(p0,p1,p2,p3,t){return p1+0.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)));}
function sampleC(S,f,gx,gz){const nx=S.nx,nz=S.nz;gz=Math.max(0,Math.min(nz,gz));gx-=nx*Math.floor(gx/nx);if(gx>=nx)gx=0;const i1=gx|0,j1=Math.min(nz-1,gz|0),tx=gx-i1,tz=gz-j1;
 // rows beyond a wall are the odd mirror image (every advected field vanishes on the walls)
 const row=j=>{let sg=1;if(j<0){j=-j;sg=-1;}else if(j>nz){j=2*nz-j;sg=-1;}const b=j*nx,g=i=>f[b+((i%nx)+nx)%nx];return sg*cr(g(i1-1),g(i1),g(i1+1),g(i1+2),tx);};
 return cr(row(j1-1),row(j1),row(j1+1),row(j1+2),tz);}
// range of the 4 grid values around a point (the limiter's bounds)
function range4(S,f,gx,gz,o){const nx=S.nx,nz=S.nz;gz=Math.max(0,Math.min(nz-1e-9,gz));gx-=nx*Math.floor(gx/nx);if(gx>=nx)gx=0;const i0=gx|0,j0=gz|0,i1=(i0+1)%nx,a=j0*nx,b=a+nx;
 const v0=f[a+i0],v1=f[a+i1],v2=f[b+i0],v3=f[b+i1];o[0]=Math.min(v0,v1,v2,v3);o[1]=Math.max(v0,v1,v2,v3);}
// MacCormack / BFECC-style semi-Lagrangian (Selle et al. 2008): forward SL, backward SL of the result, half the round-trip error
// added back, then limited to the departure cell's range (reverting to plain SL where the limiter acts). Far less smearing than plain SL.
function advect(S,dt,out,fields){const nx=S.nx,nz=S.nz,o=[0,0],r=[0,0],idx=1/S.dx,idz=1/S.dz,N=nx*(nz+1);
 if(!S.bx){S.bx=new Float64Array(N);S.bz=new Float64Array(N);S.fx=new Float64Array(N);S.fz=new Float64Array(N);S.hat=new Float64Array(N);}
 for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;
  let hx=i-0.5*dt*S.ux[k]*idx,hz=j-0.5*dt*S.uz[k]*idz;velAt(S,hx,hz,o);S.bx[k]=i-dt*o[0]*idx;S.bz[k]=j-dt*o[1]*idz;
  hx=i+0.5*dt*S.ux[k]*idx;hz=j+0.5*dt*S.uz[k]*idz;velAt(S,hx,hz,o);S.fx[k]=i+dt*o[0]*idx;S.fz[k]=j+dt*o[1]*idz;}
 const hat=S.hat;
 for(let f=0;f<fields.length;f++){const F=fields[f],G=out[f];
  for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;hat[k]=sampleC(S,F,S.bx[k],S.bz[k]);}
  for(let i=0;i<nx;i++){hat[i]=0;hat[nz*nx+i]=0;}
  for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;const back=sampleC(S,hat,S.fx[k],S.fz[k]);let v=hat[k]+0.5*(F[k]-back);
   range4(S,F,S.bx[k],S.bz[k],r);if(v<r[0]||v>r[1])v=Math.max(r[0],Math.min(r[1],hat[k]));G[k]=v;}}
 for(const g of out)for(let i=0;i<nx;i++){g[i]=0;g[nz*nx+i]=0;}}
function buoy(S){const P=S.P,nx=S.nx,nz=S.nz,c=1-P.RaD/P.RaM-P.CSA;
 for(let j=0;j<=nz;j++){const z=j*S.dz;for(let i=0;i<nx;i++){const k=j*nx+i;S.B[k]=Math.max(S.M[k],S.D[k]+P.SSD+c*z);}}}
function ql(S,k){const P=S.P,z=Math.floor(k/S.nx)*S.dz;return S.M[k]-(S.D[k]+P.SSD+(1-P.RaD/P.RaM-P.CSA)*z);}
function step(S,dtMax){const P=S.P,nx=S.nx,nz=S.nz;velocity(S);
 const dt=Math.min(dtMax||0.05,P.cfl/Math.max(S.umax,1e-9));
 // 1 advect ω, D', M' (semi-Lagrangian); 2 sources from the pre-advection state (buoyancy torque, base-state lifting)
 buoy(S);const src=new Float64Array(S.w.length);
 for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;src[k]=(S.B[j*nx+(i+1)%nx]-S.B[j*nx+(i+nx-1)%nx])/(2*S.dx);}
 const uz=Float64Array.from(S.uz);
 advect(S,dt,[S.t1,S.t2,S.t3],[S.w,S.D,S.M]);
 const rD=P.RaD/P.RaM;for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;S.t1[k]+=dt*src[k];S.t2[k]+=dt*rD*uz[k];S.t3[k]+=dt*uz[k];}
 // 3 implicit diffusion
 helm(S,S.t1,S.w,-dt*S.nu,-1);helm(S,S.t2,S.D,-dt*S.ka,-1);helm(S,S.t3,S.M,-dt*S.ka,-1);
 // ground friction stand-in: Rayleigh drag on the layer-wide wind only (the x-mean of ω in each row). In 2D free-slip boxes
 // convection otherwise spins up a mean shear flow that tilts and smothers the plumes (Goluskin et al. 2014, JFM 759:360).
 if(P.wdrag>0){const f=Math.exp(-P.wdrag*dt);for(let j=1;j<nz;j++){let m=0;for(let i=0;i<nx;i++)m+=S.w[j*nx+i];m/=nx;const d=m*(1-f);for(let i=0;i<nx;i++)S.w[j*nx+i]-=d;}}
 S.t+=dt;S.steps++;S.dt=dt;
 if(!isFinite(S.w[nx*(nz>>1)]))throw new Error('blew up at t='+S.t);
 return dt;}
function stats(S){const nx=S.nx,nz=S.nz;let ke=0,cl=0,n=0;for(let j=1;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;ke+=S.ux[k]**2+S.uz[k]**2;if(ql(S,k)>0)cl++;n++;}return{ke:ke/n,cloud:cl/n};}
module.exports={defaults,make,step,velocity,stats,ql,buoy};
