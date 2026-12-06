// render N frames like the app does (ink + exposure + LUT) and write a PPM
const fs=require('fs');
module.exports=function render(E,P,opt){opt=opt||{};const W=opt.W||270,H=opt.H||480,F=opt.frames||420;
 const sim=E.makeSim(P);const silkAcc=new Float32Array(W*H*3);let sg=1;const acc=new Float32Array(W*H*3),tmp=new Float32Array(W*H*3);let gain=1;const LUT=new Float32Array(4096);for(let i=0;i<4096;i++)LUT[i]=255*(1-Math.exp(-i/512));
 const flow=opt.flow?E.makeFlow(opt.flow,P):null;
 for(let f=0;f<F;f++){if(flow)E.flowStep(flow,P,sim);if(f%15===0)gain+=0.12*(E.exposure(acc)-gain);
  if(P.fade>0){const k=1-P.fade;for(let i=0;i<acc.length;i++)acc[i]*=k;}
  if(E.carryStep)E.carryStep(sim,W,H);
  const a=0.0004*P.bright*(Math.min(W,H)**2)/(360*360)*9000/(sim.N*(sim.subUsed||P.sub||1));
  const sp=(x,y,r,g,b)=>{x|=0;y|=0;if(x<0||y<0||x>=W||y>=H)return;const k=(y*W+x)*3;acc[k]+=r*a;acc[k+1]+=g*a;acc[k+2]+=b*a;};E.frame(sim,W,H,E.carrySplat?E.carrySplat(sim,sp):sp);
  if(E.silkStep&&P.silk>0){const pk=Math.max(0,Math.min(0.98,P.persist));for(let i=0;i<silkAcc.length;i++)silkAcc[i]*=pk;E.silkStep(sim,W,H,silkAcc,opt.silkCol||'White');
   if(f%10===1){const v=[];for(let i=0;i<silkAcc.length;i+=29)if(silkAcc[i]>1e-6)v.push(silkAcc[i]);v.sort((x,y)=>x-y);const tg=v.length?0.55/v[Math.floor(0.97*(v.length-1))]:1;sg+=(isFinite(tg)?tg-sg:0)*(f<30?1:0.2);}}
  if(opt.after)opt.after(sim,acc,W,H,f);}
 // silk layer, as the app: own buffer, persistence, 97th-percentile exposure, × Silk threads, screen blend
 let sk=null;if(E.silkStep&&opt.silk!==false){sk=silkAcc;}
 const img=new Uint8Array(W*H*3),G=512*gain;
 const bd=E.backdrop?up(E,sim,W,H):null;
 for(let i=0;i<acc.length;i++){let v=acc[i]*G;let c=LUT[v>4095?4095:v|0]/255;if(bd)c=1-(1-c)*(1-bd[i]);if(sk&&P.silk>0){const s=Math.pow(1-Math.exp(-sg*P.silk/1.2*sk[i]),0.62);c=1-(1-c)*(1-s);}img[i]=Math.round(255*c);}
 return{img,W,H,sim,P};};
module.exports.ppm=function(r,file){fs.writeFileSync(file,Buffer.concat([Buffer.from(`P6 ${r.W} ${r.H} 255\n`),Buffer.from(r.img)]));};

// backdrop at 1/3 resolution, bilinear-upsampled (what canvas drawImage smoothing does)
function up(E,sim,W,H){const bw=Math.ceil(W/6),bh=Math.ceil(H/6),b=new Float32Array(bw*bh*3);E.backdrop(sim,W,H,bw,bh,b);const o=new Float32Array(W*H*3);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const fx=Math.max(0,Math.min(bw-1.001,(x+0.5)*bw/W-0.5)),fy=Math.max(0,Math.min(bh-1.001,(y+0.5)*bh/H-0.5)),i=fx|0,j=fy|0,u=fx-i,v=fy-j;
  for(let c=0;c<3;c++){const p=(j*bw+i)*3+c;o[(y*W+x)*3+c]=(b[p]*(1-u)+b[p+3]*u)*(1-v)+(b[p+bw*3]*(1-u)+b[p+bw*3+3]*u)*v;}}
 return o;}
