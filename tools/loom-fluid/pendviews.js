const E=require('./eng_new.js'),R=require('./render.js');const mode=process.argv[2];const out=[];
for(const v of ['Slingshot','Phase','Euler','Weave']){const P=E.defaults();P.seed=1;P.pend=mode;P.view=v;const r=R(E,P,{frames:600,W:180,H:320});R.ppm(r,`pv_${mode}_${v}.ppm`);out.push(v+' rmsω '+r.sim.fl.wrms.toFixed(2));}
console.log(mode,out.join(' | '));
