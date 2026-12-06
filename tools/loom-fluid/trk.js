const src=require('fs').readFileSync('eng_new.js','utf8')+'\nmodule.exports.__t={dEdx,newParticle,stepParticle,ME};';
const m={exports:{}};new Function('module','require',src)(m,require);const {dEdx,newParticle,stepParticle,ME}=m.exports.__t;
// 1. Bethe–Bloch minimum for a muon in liquid hydrogen (PDG: 4.034 MeV cm²/g at βγ≈3.5, ρ=0.0708)
let best=1e9,bgb=0;for(let lbg=-1;lbg<2;lbg+=0.005){const bg=10**lbg,g=Math.sqrt(1+bg*bg),b=bg/g,v=dEdx(b,g,105.66,1);if(v<best){best=v;bgb=bg;}}
console.log('min dE/dx (ρ=1)',best.toFixed(3),'MeV cm²/g at βγ',bgb.toFixed(2),'| PDG liquid H2: 4.034 at βγ≈3.5');
// 2. curvature: a 300 MeV/c muon in 1.5 T with loss/scatter off should circle at r = p/(3B) cm
const P={Bf:1.5,bsw:0,rho:1e-9,delta:0,drops:0};const S={P,r:()=>0.5,frame:0,parts:[],fl:null,dx:new Float32Array(10),dy:new Float32Array(10),db:new Int32Array(10),dv:new Float32Array(30),dHead:0,dCount:0};
const pt=newParticle(S,0,0,1,0,105.66,1,60);pt.smax=1e9;const xs=[],ys=[];
for(let k=0;k<400;k++){stepParticle(S,pt,0.5);xs.push(pt.x*10);ys.push(pt.y*10);}
// circle fit: centre from mean of points over whole turns ~ approximate by max extent
const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
console.log('measured radius',(w/2).toFixed(2),'/',(h/2).toFixed(2),'cm | expected p/(3B) =',(60/(3*1.5)).toFixed(2),'cm');
