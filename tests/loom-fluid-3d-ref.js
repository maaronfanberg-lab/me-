// Independent CPU reference (float64) for LOOM Fluid 3D's fluid step — written from the equations, not from the shaders' text.
// Works on the same atlas layout so GPU read-backs compare cell by cell.
(function(G){
'use strict';
function make(N,TX,H){const [nx,ny,nz]=N,W=nx*TX;
 const idx=(x,y,z)=>{x=((x%nx)+nx)%nx;y=((y%ny)+ny)%ny;z=((z%nz)+nz)%nz;return 4*((z+Math.floor(y/TX)*nz)*W+x+(y%TX)*nx);};
 const get=(A,x,y,z,c)=>A[idx(x,y,z)+c];
 function tri(A,X,Y,Z){X=((X%nx)+nx)%nx;Y=((Y%ny)+ny)%ny;Z=((Z%nz)+nz)%nz;const i=Math.floor(X),j=Math.floor(Y),k=Math.floor(Z),a=X-i,b=Y-j,c=Z-k,o=[0,0,0,0];
  for(let q=0;q<8;q++){const dx=q&1,dy=(q>>1)&1,dz=(q>>2)&1,w=(dx?a:1-a)*(dy?b:1-b)*(dz?c:1-c),p=idx(i+dx,j+dy,k+dz);for(let ch=0;ch<4;ch++)o[ch]+=w*A[p+ch];}return o;}
 const each=f=>{for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++)f(x,y,z);};
 const blank=()=>new Float64Array(W*nz*(ny/TX)*4);
 function curl(V){const C=blank();each((x,y,z)=>{const g=(dx,dy,dz,c)=>get(V,x+dx,y+dy,z+dz,c);
  const wx=((g(0,1,0,2)-g(0,-1,0,2))/H[1]-(g(0,0,1,1)-g(0,0,-1,1))/H[2])/2,wy=((g(0,0,1,0)-g(0,0,-1,0))/H[2]-(g(1,0,0,2)-g(-1,0,0,2))/H[0])/2,wz=((g(1,0,0,1)-g(-1,0,0,1))/H[0]-(g(0,1,0,0)-g(0,-1,0,0))/H[1])/2;
  const p=idx(x,y,z);C[p]=wx;C[p+1]=wy;C[p+2]=wz;C[p+3]=Math.hypot(wx,wy,wz);});return C;}
 function lap(A,x,y,z,c){const v=get(A,x,y,z,c);return (get(A,x+1,y,z,c)+get(A,x-1,y,z,c)-2*v)/(H[0]*H[0])+(get(A,x,y+1,z,c)+get(A,x,y-1,z,c)-2*v)/(H[1]*H[1])+(get(A,x,y,z+1,c)+get(A,x,y,z-1,c)-2*v)/(H[2]*H[2]);}
 // reduced van der Waals molar volume: solved numerically (bisection on each bracket), not by Cardano — an independent route
 function vdwNum(T,p){const f=v=>3*p*v*v*v-(p+8*T)*v*v+9*v-3,roots=[];// scan finely where liquid and middle roots crowd together (v < 3), coarsely beyond
  let a=0.3334,fa=f(a);for(let i=1;i<=3466;i++){const b=i<=2666?0.3334+i*0.001:3.0+(i-2666)*0.025,fb=f(b);
  if(fa*fb<=0){let lo=a,hi=b;for(let k=0;k<80;k++){const m=(lo+hi)/2;if(f(lo)*f(m)<=0)hi=m;else lo=m;}roots.push((lo+hi)/2);}a=b;fa=fb;}
  return roots.length?[roots[0],roots[roots.length-1]]:[NaN,NaN];}
 function force(V,S,C,U){const Vo=blank(),So=blank();const L=U.L;
  each((x,y,z)=>{const p=idx(x,y,z);const u=[V[p],V[p+1],V[p+2]],th=V[p+3],w=[C[p],C[p+1],C[p+2]];
   const gw=[(get(C,x+1,y,z,3)-get(C,x-1,y,z,3))/(2*H[0]),(get(C,x,y+1,z,3)-get(C,x,y-1,z,3))/(2*H[1]),(get(C,x,y,z+1,3)-get(C,x,y,z-1,3))/(2*H[2])];
   const gl=Math.hypot(...gw)+1e-5,Nn=gw.map(v=>v/gl);
   const f=[U.conf*H[0]*(Nn[1]*w[2]-Nn[2]*w[1]),U.conf*H[0]*(Nn[2]*w[0]-Nn[0]*w[2]),U.conf*H[0]*(Nn[0]*w[1]-Nn[1]*w[0])];
   const Te=U.Tamb-U.lapse*((y+0.5)/ny-0.5),T=Math.max(Te+th,0.3),r=vdwNum(T,U.pr),sm=Math.min(1,Math.max(0,(S[p]+0.5)));const ss=sm*sm*(3-2*sm);
   const vol=r[1]+(r[0]-r[1])*ss,rhoE=1/Math.max(vdwNum(Math.max(Te,0.3),U.pr)[1],0.34);f[1]+=U.gb*Math.min(3,Math.max(-3,(rhoE-1/Math.max(vol,0.34))/rhoE));
   const X=[(x+0.5)*H[0],(y+0.5)*H[1],(z+0.5)*H[2]];let hs=0,is=0;
   for(let k=0;k<3;k++){const d=[0,1,2].map(i=>{const t=X[i]-U.sp[4*k+i];return t-L[i]*Math.floor(t/L[i]+0.5);}),a=[U.sa[4*k],U.sa[4*k+1],U.sa[4*k+2]];
    const dp=d[0]*a[0]+d[1]*a[1]+d[2]*a[2],rp=d.map((v,i)=>v-dp*a[i]),e=Math.exp(-(rp[0]**2+rp[1]**2+rp[2]**2)/(U.sig*U.sig)-dp*dp/(U.sigy*U.sigy)),G=U.sp[4*k+3];
    f[0]+=G*(a[1]*rp[2]-a[2]*rp[1])/(U.sig*U.sig)*e;f[1]+=G*(a[2]*rp[0]-a[0]*rp[2])/(U.sig*U.sig)*e;f[2]+=G*(a[0]*rp[1]-a[1]*rp[0])/(U.sig*U.sig)*e;hs+=U.sa[4*k+3]*e;is+=Math.abs(G)*e;}
   for(let i=0;i<3;i++)f[i]+=-U.drag*u[i]+U.nu*lap(V,x,y,z,i);
   const un=u.map((v,i)=>v+U.dt*f[i]);const ca=Math.cos(2*U.rot*U.dt),sa=Math.sin(2*U.rot*U.dt);const ux=ca*un[0]-sa*un[2],uz=sa*un[0]+ca*un[2];
   Vo[p]=ux;Vo[p+1]=un[1];Vo[p+2]=uz;Vo[p+3]=th+U.dt*(-U.cool*th+U.kap*lap(V,x,y,z,3)+hs);
   const ph=S[p],phEq=Math.tanh((U.Tsat-T)/0.02);So[p]=Math.min(1.5,Math.max(-1.5,ph+U.dt*(U.mob*(U.eps2*lap(S,x,y,z,0)+ph-ph*ph*ph)+U.cond*(phEq-ph))));
   const cc=Math.min(1-1e-4,Math.max(1e-4,S[p+1])),E=(T/U.zE)*Math.log(cc/(1-cc)),eta=U.bias+U.beta*Math.tanh(w[1]/U.wref)-E,q=Math.min(6,Math.max(-6,U.zE*eta/(2*T)));
   So[p+1]=Math.min(1-1e-4,Math.max(1e-4,cc+U.dt*U.kr*cc*(1-cc)*Math.sinh(q)));So[p+2]=S[p+2]+U.dt*(-U.inkr*S[p+2]+0.15*is);So[p+3]=0;});
  return[Vo,So];}
 function advect(U,Q0,Q1,dt,sgn){const A0=blank(),A1=blank();each((x,y,z)=>{const p=idx(x,y,z),v1=[0,1,2].map(i=>U[p+i]*dt/H[i]);
  const m=tri(U,x-0.5*sgn*v1[0],y-0.5*sgn*v1[1],z-0.5*sgn*v1[2]),xb=[x-sgn*m[0]*dt/H[0],y-sgn*m[1]*dt/H[1],z-sgn*m[2]*dt/H[2]];
  const a=tri(Q0,...xb),b=tri(Q1,...xb);for(let c=0;c<4;c++){A0[p+c]=a[c];A1[p+c]=b[c];}});return[A0,A1];}
 function maccormack(U,Q0,Q1,dt){const [A0,A1]=advect(U,Q0,Q1,dt,1),[B0,B1]=advect(U,A0,A1,dt,-1),O0=blank(),O1=blank();
  each((x,y,z)=>{const p=idx(x,y,z),v1=[0,1,2].map(i=>U[p+i]*dt/H[i]),m=tri(U,x-0.5*v1[0],y-0.5*v1[1],z-0.5*v1[2]);
   let xb=[x-m[0]*dt/H[0],y-m[1]*dt/H[1],z-m[2]*dt/H[2]];xb=[(xb[0]%nx+nx)%nx,(xb[1]%ny+ny)%ny,(xb[2]%nz+nz)%nz];const i0=xb.map(Math.floor);
   for(const [Q,A,B,O] of [[Q0,A0,B0,O0],[Q1,A1,B1,O1]])for(let c=0;c<4;c++){let mn=1e30,mx=-1e30;for(let q=0;q<8;q++){const v=get(Q,i0[0]+(q&1),i0[1]+((q>>1)&1),i0[2]+((q>>2)&1),c);mn=Math.min(mn,v);mx=Math.max(mx,v);}
    O[p+c]=Math.min(mx,Math.max(mn,A[p+c]+0.5*(Q[p+c]-B[p+c])));}});return[O0,O1];}
 // pressure projection by a plain 3-D DFT (separable, O(n²) per line) — a different algorithm from the GPU's FFT
 function dft1(re,im,n,sign){const or=new Float64Array(n),oi=new Float64Array(n);for(let k=0;k<n;k++){let a=0,b=0;for(let j=0;j<n;j++){const t=sign*-2*Math.PI*j*k/n,c=Math.cos(t),s=Math.sin(t);a+=re[j]*c-im[j]*s;b+=re[j]*s+im[j]*c;}or[k]=a;oi[k]=b;}return[or,oi];}
 function dft3(re,im,sign){const n=[nx,ny,nz],line=(ax,fix)=>{const r=new Float64Array(n[ax]),i=new Float64Array(n[ax]),ids=[];
   for(let t=0;t<n[ax];t++){const c=fix.slice();c[ax]=t;const q=(c[1]*nz+c[2])*nx+c[0];ids.push(q);r[t]=re[q];i[t]=im[q];}const [a,b]=dft1(r,i,n[ax],sign);ids.forEach((q,t)=>{re[q]=a[t];im[q]=b[t];});};
  for(let ax=0;ax<3;ax++){const o=[0,1,2].filter(a=>a!==ax);for(let u=0;u<n[o[0]];u++)for(let v=0;v<n[o[1]];v++){const c=[0,0,0];c[o[0]]=u;c[o[1]]=v;line(ax,c);}}}
 function project(V){const n=nx*ny*nz,re=new Float64Array(n),im=new Float64Array(n);
  each((x,y,z)=>{const g=(dx,dy,dz,c)=>get(V,x+dx,y+dy,z+dz,c);re[(y*nz+z)*nx+x]=0.5*((g(1,0,0,0)-g(-1,0,0,0))/H[0]+(g(0,1,0,1)-g(0,-1,0,1))/H[1]+(g(0,0,1,2)-g(0,0,-1,2))/H[2]);});
  dft3(re,im,1);
  each((x,y,z)=>{const q=(y*nz+z)*nx+x,s=[Math.sin(2*Math.PI*x/nx)/H[0],Math.sin(2*Math.PI*y/ny)/H[1],Math.sin(2*Math.PI*z/nz)/H[2]],lam=s[0]**2+s[1]**2+s[2]**2,
   thr=1e-7*(1/H[0]**2+1/H[1]**2+1/H[2]**2);if(lam>thr){re[q]=-re[q]/lam/n;im[q]=-im[q]/lam/n;}else{re[q]=0;im[q]=0;}});
  dft3(re,im,-1);const O=blank(),pr=(x,y,z)=>re[((((y%ny)+ny)%ny)*nz+(((z%nz)+nz)%nz))*nx+(((x%nx)+nx)%nx)];
  each((x,y,z)=>{const p=idx(x,y,z);O[p]=V[p]-(pr(x+1,y,z)-pr(x-1,y,z))/(2*H[0]);O[p+1]=V[p+1]-(pr(x,y+1,z)-pr(x,y-1,z))/(2*H[1]);O[p+2]=V[p+2]-(pr(x,y,z+1)-pr(x,y,z-1))/(2*H[2]);O[p+3]=V[p+3];});return O;}
 function divergence(V){let s=0,g=0;each((x,y,z)=>{const q=(a,b,c,ch)=>get(V,x+a,y+b,z+c,ch);const d=0.5*((q(1,0,0,0)-q(-1,0,0,0))/H[0]+(q(0,1,0,1)-q(0,-1,0,1))/H[1]+(q(0,0,1,2)-q(0,0,-1,2))/H[2]);s+=d*d;
  const gr=[(q(1,0,0,0)-q(-1,0,0,0))/(2*H[0]),(q(0,1,0,1)-q(0,-1,0,1))/(2*H[1]),(q(0,0,1,2)-q(0,0,-1,2))/(2*H[2])];g+=gr[0]**2+gr[1]**2+gr[2]**2;});return Math.sqrt(s/Math.max(g,1e-300));}
 function step(V,S,U){const C=curl(V);const [Vt,St]=force(V,S,C,U);const [Vn,Sn]=maccormack(Vt,Vt,St,U.dt);return[project(Vn),Sn];}
 return{idx,curl,force,maccormack,project,divergence,step,vdwNum,dft3,blank};}
G.LMREF={make};
})(typeof window!=='undefined'?window:globalThis);
