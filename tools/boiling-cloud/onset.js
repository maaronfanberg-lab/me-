// Check C1: dry onset. Free-slip Rayleigh–Bénard: (σ+νK²)(σ+κK²)K² = k² Ra_D/Ra_M, K² = k² + π². Critical Ra = 27π⁴/4 ≈ 657.5 at k = π/√2.
// Derived two ways: (a) from the paper's dimensionless equations by substituting D' ∝ sin(πz)cos(kx); (b) Chandrasekhar's classic result Ra_c = 27π⁴/4.
const E=require('./engine.js');
function analytic(Ra,Pr,k){const nu=Math.sqrt(Pr/Ra),ka=1/Math.sqrt(Pr*Ra),K2=k*k+Math.PI**2,b=(nu+ka)*K2,c=nu*ka*K2*K2-k*k/K2;return(-b+Math.sqrt(b*b-4*c))/2;}
function measured(Ra,nz,dt,nx){const Pr=0.7,k=Math.PI/Math.SQRT2,G=2*Math.PI/k,P=Object.assign(E.defaults(),{nx,nz,gamma:G,RaM:Ra,RaD:Ra,Pr,SSD:100,CSA:0,amp:0,cfl:1});
 const S=E.make(P);for(let j=1;j<nz;j++)for(let i=0;i<nx;i++)S.D[j*nx+i]=1e-6*Math.sin(Math.PI*j/nz)*Math.cos(k*i*S.dx);
 let t=0,l0=null,t0=0,l1=0,t1=0;const tw=Math.min(30,4/Math.max(0.02,Math.abs(analytic(Ra,Pr,k))));   // measure over ~4 e-folds after a transient, all in the linear range
 while(t<2*tw){E.step(S,dt);t=S.t;if(t>tw&&l0===null){E.velocity(S);l0=Math.log(E.stats(S).ke);t0=t;}}
 E.velocity(S);l1=Math.log(E.stats(S).ke);if(Math.exp(l1)>1e-6)return NaN;return 0.5*(l1-l0)/(t-t0);}
console.log('Ra_c analytic 27π⁴/4 =',(27*Math.PI**4/4).toFixed(1));
for(const Ra of [600,700,2000,10000]){const a=analytic(Ra,0.7,Math.PI/Math.SQRT2);const m32=measured(Ra,32,0.02,32),m64=measured(Ra,32,0.02,64),m128=measured(Ra,64,0.01,128);
 console.log(`Ra ${Ra}: growth analytic ${a.toFixed(5)} | nx32 ${m32.toFixed(5)} (${(100*Math.abs(m32-a)/Math.abs(a)).toFixed(1)}%) | nx64 ${m64.toFixed(5)} (${(100*Math.abs(m64-a)/Math.abs(a)).toFixed(1)}%) | nx128 ${m128.toFixed(5)} (${(100*Math.abs(m128-a)/Math.abs(a)).toFixed(1)}%) sign ${Math.sign(m128)===Math.sign(a)?'OK':'WRONG'}`);}
