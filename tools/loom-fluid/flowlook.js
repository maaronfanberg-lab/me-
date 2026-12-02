// Gate 3: share of time Flow spends in the screenshot's look (Fluid view + Swirl/Vorticity colour), old vs new, 2 h of frames
for(const nm of ['orig','new']){const E=require('./eng_'+nm+'.js');let tot=0,fluid=0,look=0,aur=0;
 for(const seed of [1,2,3,4,5,6]){const P=E.defaults(),fl=E.makeFlow(seed,P);
  for(let f=0;f<60*60*120;f++){E.flowStep(fl,P,null);tot++;if(P.view==='Fluid'&&!P.view2){fluid++;if(P.color==='Swirl'||P.color==='Vorticity'){look++;if(P.palette==='Aurora')aur++;}}}}
 console.log(nm.padEnd(5),'Fluid view',(100*fluid/tot).toFixed(1)+'%','| Fluid+Swirl/Vorticity',(100*look/tot).toFixed(1)+'%','| …+Aurora',(100*aur/tot).toFixed(2)+'%');}
