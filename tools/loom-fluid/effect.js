// Gate 2: each fluid setting, pushed to its low and high end, must change the picture more than chaos alone does.
// Picture = final composite downsampled to 8×8-px blocks. Floor = same settings, seed changed (pure chaos difference).
const E=require('./eng_new.js'),R=require('./render.js');const view=process.argv[2],F=300,W=144,H=256;
function shot(mod,seed){const P=E.defaults();P.seed=seed||1;P.view=view;if(view==='Fluid'){P.color='Swirl';P.palette='Aurora';}Object.assign(P,mod);
 const r=R(E,P,{frames:F,W,H});const bw=W/8,bh=H/8,o=new Float64Array(bw*bh*3);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let c=0;c<3;c++)o[(((y>>3)*bw)+(x>>3))*3+c]+=r.img[(y*W+x)*3+c]/64;
 let m=0;for(const v of o)m+=v;return{o,mean:m/o.length/255};}
function diff(a,b){let d=0,m=0;for(let i=0;i<a.o.length;i++){d+=Math.abs(a.o[i]-b.o[i]);m+=a.o[i];}return d/m;}
const base=shot({}),floor=Math.max(diff(base,shot({visc:0.0022})),diff(base,shot({kmax:41})));
console.log(view,'mean brightness',base.mean.toFixed(3),'chaos floor',(100*floor).toFixed(1)+'%');
const T={visc:[0.0002,0.08],drag:[0.02,1.5],inj:[0,5],glow:[0,3],tipst:[0,3],selfst:[0,3],flaw:[1,2.6]};
for(const id in T){const r=T[id].map(v=>{const s=shot({[id]:v});return{d:diff(base,s),b:s.mean};});
 const best=Math.max(r[0].d,r[1].d);console.log(id.padEnd(7),'low',(100*r[0].d).toFixed(1)+'%','high',(100*r[1].d).toFixed(1)+'%','×floor',(best/floor).toFixed(2),best>1.5*floor?'PASS':'FAIL','minBright',Math.min(r[0].b,r[1].b).toFixed(3));}
