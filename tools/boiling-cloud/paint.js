// Kandinsky mapping — every colour is a function of the fields (no decoration):
//   clear air:  ground tinted by D' − its horizontal mean (the anomaly that drives buoyancy) (warm → vermilion/orange, cool → ultramarine/violet), strength tanh(|D'|/rms)
//   cloud:      where q_l > 0; opacity tanh(q_l/rms q_l); hue from vertical velocity w/rms through
//               ultramarine (sinking) → violet → crimson (still) → orange → cadmium yellow (fastest rise);
//               emerald mixed in by |ω|/rms (strong spin)
//   line:       the cloud edge q_l = 0, drawn as ink
const E=require('./engine.js');
const C={cream:[237,227,204],black:[16,14,20],ultra:[28,52,160],violet:[106,52,150],crimson:[196,30,58],orange:[236,124,30],yellow:[246,198,32],emerald:[18,140,96],verm:[220,62,34],ink:[22,18,26]};
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function ramp(s){const st=[C.ultra,C.violet,C.crimson,C.orange,C.yellow],x=Math.max(0,Math.min(3.999,(Math.tanh(s*0.8)+1)*2));const i=x|0;return lerp(st[i],st[i+1],x-i);}
function paint(S,W,H,ground){const nx=S.nx,nz=S.nz,N=nx*(nz+1),q=new Float64Array(N);let rq=0,rd=0,rw=0,ro=0,n=0;
 E.velocity(S);const Da=new Float64Array(N);for(let j=0;j<=nz;j++){let m=0;for(let i=0;i<nx;i++)m+=S.D[j*nx+i];m/=nx;for(let i=0;i<nx;i++)Da[j*nx+i]=S.D[j*nx+i]-m;}  // temperature anomaly vs its height's mean
 for(let k=0;k<N;k++){q[k]=E.ql(S,k);if(q[k]>0)rq+=q[k]*q[k];rd+=Da[k]**2;rw+=S.uz[k]**2;ro+=S.w[k]**2;n++;}
 rq=Math.sqrt(rq/n)+1e-9;rd=Math.sqrt(rd/n)+1e-9;rw=Math.sqrt(rw/n)+1e-9;ro=Math.sqrt(ro/n)+1e-9;
 const G=C[ground],img=new Uint8Array(W*H*3);
 const at=(f,gx,gz)=>{gx-=nx*Math.floor(gx/nx);if(gx>=nx)gx=0;gz=Math.max(0,Math.min(nz-1e-6,gz));const i0=gx|0,j0=gz|0,fx=gx-i0,fz=gz-j0,i1=(i0+1)%nx,a=j0*nx,b=a+nx;
  return(f[a+i0]*(1-fx)+f[a+i1]*fx)*(1-fz)+(f[b+i0]*(1-fx)+f[b+i1]*fx)*fz;};
 for(let py=0;py<H;py++)for(let px=0;px<W;px++){const gx=(px+0.5)*nx/W,gz=(H-py-0.5)*nz/H;   // z up
  const d=at(Da,gx,gz),ql=at(q,gx,gz),w=at(S.uz,gx,gz),om=at(S.w,gx,gz);
  // clear-air wash
  let c=lerp(G,d>0?C.verm:C.ultra,0.55*Math.tanh(Math.abs(d)/rd));
  if(ql>0){const a=Math.tanh(1.5*ql/rq);let k=ramp(w/rw);k=lerp(k,C.emerald,0.6*Math.max(0,Math.tanh(Math.abs(om)/ro-1.2)));c=lerp(c,k,a);}
  // ink edge: q_l changes sign within half a grid cell
  const e=0.5,s1=at(q,gx+e,gz),s2=at(q,gx-e,gz),s3=at(q,gx,gz+e),s4=at(q,gx,gz-e);
  if(Math.min(ql,s1,s2,s3,s4)<0&&Math.max(ql,s1,s2,s3,s4)>0)c=lerp(c,C.ink,0.85);
  const o=(py*W+px)*3;img[o]=c[0];img[o+1]=c[1];img[o+2]=c[2];}
 return img;}
module.exports={paint};
