// each control at min and max vs default, on what Currents shows: swirl size kE, liquid speed, and picture change
// picture change = mean |Δ| of 8×8-block-averaged brightness, relative to the change from a different seed (chaos floor)
const E=require('./eng_new.js'),R=require('./render.js'),kE=require('./spec.js');
const W=108,H=192,FR=400;
function run(set,seed){const P=E.defaults();P.seed=seed||3;Object.assign(P,set);const r=R(E,P,{frames:FR,W,H,silk:false});
 const b=[];const bw=W/12,bh=H/16;for(let by=0;by<16;by++)for(let bx=0;bx<12;bx++){let s=0;for(let y=by*bh;y<(by+1)*bh;y++)for(let x=bx*bw;x<(bx+1)*bw;x++){const o=(y*W+x)*3;s+=r.img[o]+r.img[o+1]+r.img[o+2];}b.push(s);}
 let m=0;for(const v of b)m+=v;m/=b.length;let sd=0;for(const v of b)sd+=(v-m)**2;sd=Math.sqrt(sd/b.length);
 return{k:kE(r.sim.flCore.fl),u:r.sim.fl.umax,b:b.map(v=>v/(m||1)),tex:sd/(m||1),mean:m};}
function d(a,b){let s=0;for(let i=0;i<a.b.length;i++)s+=Math.abs(a.b[i]-b.b[i]);return s/a.b.length;}
const ids=process.argv.slice(2);const base=run({}),alt=run({},11);const floor=d(base,alt);
if(!ids.length){console.log('floor',floor.toFixed(3),'base k',base.k.toFixed(2),'u',base.u.toFixed(2),'tex',base.tex.toFixed(2),'mean',base.mean.toFixed(0));process.exit();}
for(const id of ids){const p=E.PARAMS.find(r=>r[0]===id);const out=[id];
 for(const v of [p[3],p[4]]){const r=run({[id]:v});out.push(`${v}: pic ${(d(base,r)/floor).toFixed(2)} k ${r.k.toFixed(1)} u ${r.u.toFixed(2)} tex ${r.tex.toFixed(2)} ink ${(r.mean/base.mean).toFixed(2)}`);}
 console.log(out.join(' | '));}
