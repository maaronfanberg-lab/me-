// ===== SPECTRA engine (AudioWorklet) — additive, polyphonic, control rate = 1 render quantum =====
const TAU=Math.PI*2;
function hash32(a,b,c,d){let h=(a|0)^Math.imul(b|0,0x9E3779B1)^Math.imul(c|0,0x85EBCA77)^Math.imul(d|0,0xC2B2AE3D);
  h=Math.imul(h^(h>>>16),0x7FEB352D);h=Math.imul(h^(h>>>15),0x846CA68B);h^=h>>>16;return (h>>>0)/4294967296;}
function lim(v){return v>1?1:v<-1?-1:v;}
function frac(v){return v-Math.floor(v);}
function smoothNoise(t,seed){const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);const a=hash32(seed,i,7,1)*2-1,b=hash32(seed,i+1,7,1)*2-1;return a+(b-a)*u;}
// ---- attractors (standard published parameters) ----
const SYS={
  Lorenz:{dt:0.005,ic:[1,1,20],f:(s,o)=>{o[0]=10*(s[1]-s[0]);o[1]=s[0]*(28-s[2])-s[1];o[2]=s[0]*s[1]-8/3*s[2];}},
  Rossler:{dt:0.03,ic:[1,0,0],f:(s,o)=>{o[0]=-s[1]-s[2];o[1]=s[0]+0.2*s[1];o[2]=0.2+s[2]*(s[0]-5.7);}},
  Thomas:{dt:0.06,ic:[0.1,0,-0.1],f:(s,o)=>{const b=0.208186;o[0]=Math.sin(s[1])-b*s[0];o[1]=Math.sin(s[2])-b*s[1];o[2]=Math.sin(s[0])-b*s[2];}},
  Aizawa:{dt:0.01,ic:[0.1,0,0],f:(s,o)=>{const a=0.95,b=0.7,c=0.6,d=3.5,e=0.25,f=0.1;o[0]=(s[2]-b)*s[0]-d*s[1];o[1]=d*s[0]+(s[2]-b)*s[1];o[2]=c+a*s[2]-s[2]*s[2]*s[2]/3-(s[0]*s[0]+s[1]*s[1])*(1+e*s[2])+f*s[2]*s[0]*s[0]*s[0];}}
};
const _k=[new Float64Array(3),new Float64Array(3),new Float64Array(3),new Float64Array(3)],_t=new Float64Array(3);
function rk4(sys,s){const dt=sys.dt,f=sys.f;f(s,_k[0]);for(let i=0;i<3;i++)_t[i]=s[i]+dt/2*_k[0][i];f(_t,_k[1]);for(let i=0;i<3;i++)_t[i]=s[i]+dt/2*_k[1][i];f(_t,_k[2]);
  for(let i=0;i<3;i++)_t[i]=s[i]+dt*_k[2][i];f(_t,_k[3]);for(let i=0;i<3;i++)s[i]+=dt/6*(_k[0][i]+2*_k[1][i]+2*_k[2][i]+_k[3][i]);}
// bounds measured once by integration (deterministic)
const BOUNDS={};
for(const n in SYS){const s=Float64Array.from(SYS[n].ic);for(let i=0;i<3000;i++)rk4(SYS[n],s);const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  for(let i=0;i<40000;i++){rk4(SYS[n],s);for(let j=0;j<3;j++){if(s[j]<lo[j])lo[j]=s[j];if(s[j]>hi[j])hi[j]=s[j];}}
  BOUNDS[n]={c:[0,1,2].map(j=>(lo[j]+hi[j])/2),h:[0,1,2].map(j=>(hi[j]-lo[j])/2||1)};}
function norm3(n,s,j){const b=BOUNDS[n];return (s[j]-b.c[j])/b.h[j];}
// morph filter magnitude responses at ratio fr=f/fc: [LP, BP, HP, Notch], Butterworth-style order ord, Gaussian resonance peak (0.15 oct)
const _fg=new Float64Array(4);
function filtGains(fr,ord,q){const lp=1/Math.sqrt(1+Math.pow(fr,ord)),hp=1/Math.sqrt(1+Math.pow(fr,-ord));const l2=Math.log2(fr);const pk=1+q*6*Math.exp(-l2*l2/(2*0.0225));
  _fg[0]=lp*pk;_fg[1]=2*lp*hp*pk;_fg[2]=hp*pk;_fg[3]=1-Math.exp(-l2*l2/(2*0.05));return _fg;}
const SYS_NAMES=['Lorenz','Rossler','Thomas','Aizawa','Logistic'];
const JI=[1,16/15,9/8,6/5,5/4,4/3,45/32,3/2,8/5,5/3,9/5,15/8];
const MAXCAP=2048; // partial slots per voice-layer
