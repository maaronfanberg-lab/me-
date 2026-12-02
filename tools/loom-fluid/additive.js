// Gate 1: with carry=0 the ink buffer must be bit-identical to the original engine (backdrop is a separate layer)
const O=require('./eng_orig.js'),N=require('./eng_new.js');
function run(E,view,carry){const P=E.defaults();if(E===O)P.tipst=4;P.fres=7;P.seed=5;P.view=view;if(carry!=null)P.carry=carry;const sim=E.makeSim(P),W=180,H=320,acc=new Float64Array(W*H*3),tmp=new Float32Array(W*H*3);
 for(let f=0;f<150;f++){E.frame(sim,W,H,(x,y,r,g,b)=>{x|=0;y|=0;if(x<0||y<0||x>=W||y>=H)return;const k=(y*W+x)*3;acc[k]+=r;acc[k+1]+=g;acc[k+2]+=b;});}
 return acc;}
for(const v of ['Slingshot','Fluid']){const a=run(O,v),b=run(N,v,0);let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])d++;console.log(v,'differing values:',d,'of',a.length);}
