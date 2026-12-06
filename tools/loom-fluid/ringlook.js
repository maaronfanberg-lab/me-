const E=require('./eng_new.js'),R=require('./render.js');const k=+process.argv[2];
const P=E.defaults();P.seed=3;P.kf=k;const r=R(E,P,{frames:600,W:216,H:384,silk:false});R.ppm(r,`rg_${k}.ppm`);
