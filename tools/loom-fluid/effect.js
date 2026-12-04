// Gate 2: each fluid setting, pushed to its low and high end, must change the picture more than chaos alone does.
// Picture = final composite downsampled to 8×8-px blocks. Floor = same settings, seed changed (pure chaos difference).
const E=require('./eng_new.js'),R=require('./render.js');const view=process.argv[2],F=300,W=144,H=256;
function shot(mod,seed){const P=E.defaults();P.seed=seed||1;P.view=view;if(view==='Fluid'){P.color='Swirl';P.palette='Aurora';}Object.assign(P,mod);
 const r=R(E,P,{frames:F,W,H});const bw=W/8,bh=H/8,o=new Float64Array(bw*bh*3),tx=new Float64Array(bw*bh);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let c=0;c<3;c++)o[(((y>>3)*bw)+(x>>3))*3+c]+=r.img[(y*W+x)*3+c]/64;
 // texture: mean edge strength (|∂x L|+|∂y L|) per 8×8 block — what stroke length, density and persistence change
 const Lm=(x,y)=>{const k=(y*W+x)*3;return r.img[k]+r.img[k+1]+r.img[k+2];};
 for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++)tx[((y>>3)*bw)+(x>>3)]+=(Math.abs(Lm(x+1,y)-Lm(x,y))+Math.abs(Lm(x,y+1)-Lm(x,y)))/64;
 let m=0;for(const v of o)m+=v;return{o,tx,mean:m/o.length/255};}
function tdiff(a,b){let d=0,m=0;for(let i=0;i<a.tx.length;i++){d+=Math.abs(a.tx[i]-b.tx[i]);m+=a.tx[i];}return d/m;}
function diff(a,b){let d=0,m=0;for(let i=0;i<a.o.length;i++){d+=Math.abs(a.o[i]-b.o[i]);m+=a.o[i];}return d/m;}
const base=shot({}),n1=shot({visc:0.0022}),n2=shot({kmax:41}),floor=Math.max(diff(base,n1),diff(base,n2)),tfloor=Math.max(tdiff(base,n1),tdiff(base,n2));
console.log(view,'mean brightness',base.mean.toFixed(3),'chaos floor',(100*floor).toFixed(1)+'%');
const T=process.argv[3]?Object.fromEntries(process.argv[3].split(',').map(k=>[k,{silk:[0,3],thread:[0.02,1],persist:[0,0.98],silkn:[4,30],visc:[0.0002,0.08],drag:[0.02,1.5],inj:[0,5],glow:[0,3],tipst:[0,3],selfst:[0,3],flaw:[1,2.6]}[k]])):{silk:[0,3],thread:[0.02,1],persist:[0,0.98],silkn:[4,30],visc:[0.0002,0.08],drag:[0.02,1.5],inj:[0,5],glow:[0,3],tipst:[0,3],selfst:[0,3],flaw:[1,2.6]};
for(const id in T){const r=T[id].map(v=>{const s=shot({[id]:v});return{d:diff(base,s),t:tdiff(base,s),b:s.mean};});
 const best=Math.max(r[0].d,r[1].d)/floor,bt=Math.max(r[0].t,r[1].t)/tfloor;console.log(id.padEnd(7),'brightness ×floor',best.toFixed(2),'| texture ×floor',bt.toFixed(2),Math.max(best,bt)>1.5?'PASS':'FAIL','minBright',Math.min(r[0].b,r[1].b).toFixed(3));}
