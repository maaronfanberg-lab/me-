import sys, json, time, math
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/apps/loom-fluid-3d.html#seed-7'
REF=ROOT+'/tests/loom-fluid-3d-ref.js'
CHROME=os.environ.get('CHROME','/usr/bin/google-chrome')
OUT=os.environ.get('OUT','.')
which=sys.argv[1] if len(sys.argv)>1 else 'core'
res=[]
def rep(name,val,thr,ok,note=''):
    res.append(dict(check=name,value=val,threshold=thr,result='pass' if ok else 'FAIL',note=note)); print(('PASS ' if ok else 'FAIL ')+name,val,thr,note,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':195,'height':422},device_scale_factor=1)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); time.sleep(1.5); pg.add_script_tag(path=REF)
    pg.evaluate("()=>{const L=window.__lm;L.hold(true);L.setAuto(false);L.setFlow(false);}")
    if which in('core','all'):
        # E: Cardano vs bisection
        r=pg.evaluate("""()=>{const R=LMREF.make([16,8,16],4,[1,1,1]);let m=0,mr=0;for(let T=0.8;T<=1.3;T+=0.01)for(let p=0.3;p<=1.6;p+=0.02){const a=LM.vdwRoots(T,p),b=R.vdwNum(T,p);
          for(const v of a)mr=Math.max(mr,Math.abs(3*p*v**3-(p+8*T)*v*v+9*v-3)/(3*p*v**3+(p+8*T)*v*v+9*v+3));
          if(Math.abs(T-1)+Math.abs(p-1)<0.03)continue; // the critical point is a triple root: any solver's error there grows like ε^⅓
          for(let i=0;i<2;i++){if(!isFinite(b[i]))continue;m=Math.max(m,Math.abs(a[i]-b[i])/b[i]);}}return [m,mr];}""")
        rep('van der Waals roots: Cardano/trig vs bisection, away from the critical point (max rel err)',r[0],1e-9,r[0]<1e-9)
        rep('van der Waals roots: residual of the cubic at every Cardano/trig root (max rel)',r[1],1e-10,r[1]<1e-10)
        # F: pendulum energy + normal modes
        r=pg.evaluate("""()=>{const s={th:[2.3,2.6,2.9],om:[0,0,0]},m=[1,1,1],l=[1,1,1],g=9.8,E0=LM.pendEnergy(s,m,l,g),h=0.016*0.45/8;let maxd=0;
          for(let i=0;i<Math.round(60/h);i++){LM.pendStep(s,h,m,l,g);if(i%50==0)maxd=Math.max(maxd,Math.abs(LM.pendEnergy(s,m,l,g)-E0)/Math.abs(E0));}
          // linearised modes: K = −∂a/∂θ at rest (finite differences), eigenvalues of K (in units g/l) vs roots of λ³−9λ²+18λ−6
          const K=[[0,0,0],[0,0,0],[0,0,0]],e=1e-6;for(let j=0;j<3;j++){const th=[0,0,0];th[j]=e;const a=LM.pendAcc(th,[0,0,0],m,l,1,[0,0,0]);for(let i=0;i<3;i++)K[i][j]=-a[i]/e;}
          const tr=K[0][0]+K[1][1]+K[2][2],det=K[0][0]*(K[1][1]*K[2][2]-K[1][2]*K[2][1])-K[0][1]*(K[1][0]*K[2][2]-K[1][2]*K[2][0])+K[0][2]*(K[1][0]*K[2][1]-K[1][1]*K[2][0]);
          const c2=K[0][0]*K[1][1]-K[0][1]*K[1][0]+K[0][0]*K[2][2]-K[0][2]*K[2][0]+K[1][1]*K[2][2]-K[1][2]*K[2][1];
          return {drift:maxd,coef:[tr,c2,det]};}""")
        rep('triple pendulum: energy drift over 60 s of chaos (RK4)',r['drift'],1e-6,r['drift']<1e-6)
        ce=max(abs(r['coef'][0]-9)/9,abs(r['coef'][1]-18)/18,abs(r['coef'][2]-6)/6)
        rep('triple pendulum: small-swing characteristic polynomial vs λ³−9λ²+18λ−6',ce,1e-5,ce<1e-5,str(r['coef']))
        # spectral colour sanity: the fit's luminance peak is near 555 nm
        r=pg.evaluate("()=>{let best=0,bl=0;for(let l=380;l<=780;l++){const y=LM.cieXYZ(l)[1];if(y>best){best=y;bl=l;}}return bl;}")
        rep('CIE ȳ fit peak wavelength (nm)',r,'555±5',abs(r-555)<=5)
        # Held controls: Flow never moves them; with nothing held, Flow is bit-identical to Flow without the feature
        r=pg.evaluate("""()=>{const run=(hold)=>{const P=LM.defaults();const fl=LM.makeFlow(9,P);fl.speed=2.5;fl.reach=3;fl.leaps=true;fl.nextLeap=100;if(hold)fl.hold=hold;const out=[];
            for(let i=0;i<1500;i++){LM.flowStep(fl,P);out.push(LM.PARAMS.map(q=>P[q[0]]));}return out;};
          const a=run(null),b=run(new Set()),c=run(new Set(['psize','conf']));let diff=0;for(let i=0;i<a.length;i++)for(let k=0;k<a[i].length;k++)if(a[i][k]!==b[i][k])diff++;
          const ip=LM.PARAMS.findIndex(q=>q[0]==='psize'),ic=LM.PARAMS.findIndex(q=>q[0]==='conf'),ig=LM.PARAMS.findIndex(q=>q[0]==='gam');
          const d=LM.defaults();let moved=0,gMoved=0;for(const row of c){if(row[ip]!==d.psize||row[ic]!==d.conf)moved++;if(row[ig]!==d.gam)gMoved++;}return [diff,moved,gMoved];}""")
        r2=pg.evaluate("""()=>{const P=LM.defaults();P.view='World';const fl=LM.makeFlow(9,P);fl.speed=2.5;fl.hold=new Set(['view']);let sw=0;
          for(let i=0;i<20000;i++){LM.flowStep(fl,P);if(P.view!=='World'||P.view2)sw++;}
          const Q=LM.defaults();const f2=LM.makeFlow(9,Q);f2.speed=2.5;let sw2=0;for(let i=0;i<20000;i++){LM.flowStep(f2,Q);if(Q.view2)sw2++;}return [sw,sw2];}""")
        rep('held view: frames off the chosen view in 20,000 Flow frames (held), and with view not held (Flow still able to switch)',r2,'[0, >0]',r2[0]==0 and r2[1]>0)
        rep('held controls: Flow with nothing held vs no hold feature (differing values), held psize+conf moved (frames), unheld Γ moved (frames)',r,'[0, 0, >0]',r[0]==0 and r[1]==0 and r[2]>0)
        # A: FFT vs DFT
        r=pg.evaluate("""()=>{const E=window.__lm.E;E.setGrid('Tiny');const g=E.g;const n=g.W*g.H*4,d=new Float32Array(n);const rr=LM.rng(5);for(let i=0;i<n;i+=4){d[i]=rr()-.5;d[i+1]=rr()-.5;}
          const out=E.fftTest(d,1);const R=LMREF.make(g.N,g.TX,g.hv);const [nx,ny,nz]=g.N,N=nx*ny*nz,re=new Float64Array(N),im=new Float64Array(N);
          for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const q=R.idx(x,y,z);re[(y*nz+z)*nx+x]=d[q];im[(y*nz+z)*nx+x]=d[q+1];}
          R.dft3(re,im,1);let m=0,mx=0;for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const q=R.idx(x,y,z),k=(y*nz+z)*nx+x;m=Math.max(m,Math.abs(out[q]-re[k]),Math.abs(out[q+1]-im[k]));mx=Math.max(mx,Math.abs(re[k]));}
          return m/mx;}""")
        rep('GPU FFT (Stockham) vs direct DFT, 16×8×16 (max err / max)',r,1e-5,r<1e-5)
        # B/C: full step vs CPU reference
        for grid,warm in [('Tiny',40),('Low',30)]:
            r=pg.evaluate("""(a)=>{const E=window.__lm.E;E.setGrid(a.g);E.reset(7);for(let i=0;i<a.w;i++)E.step();const g=E.g;
              const V0=E.read('V'),S0=E.read('S');const R=LMREF.make(g.N,g.TX,g.hv);const divBefore=R.divergence(V0);
              E.step();const V1=E.read('V'),S1=E.read('S');const [Vr,Sr]=R.step(Float64Array.from(V0),Float64Array.from(S0),E.lastU);
              const cmp=(A,B)=>{let m=0,mx=0,s=0,s2=0;for(let i=0;i<A.length;i++){const d=Math.abs(A[i]-B[i]);m=Math.max(m,d);mx=Math.max(mx,Math.abs(B[i]));s+=d*d;s2+=B[i]*B[i];}return[m/mx,Math.sqrt(s/s2)];};
              return {v:cmp(V1,Vr),s:cmp(S1,Sr),div:R.divergence(V1),divRef:R.divergence(Vr),divPre:divBefore,G:E.lastU.sp};}""",{'g':grid,'w':warm})
            rep(f'one full step GPU vs CPU reference, {grid}: velocity+θ (max err/max, rms rel)',r['v'],'<1e-3, <1e-4',r['v'][0]<1e-3 and r['v'][1]<1e-4)
            rep(f'one full step GPU vs CPU reference, {grid}: φ,c,ink (max err/max, rms rel)',r['s'],'<1e-3, <1e-4',r['s'][0]<1e-3 and r['s'][1]<1e-4)
            rep(f'discrete divergence after projection, {grid} (rms div / rms grad)',r['div'],1e-5,r['div']<1e-5,f"cpu ref {r['divRef']:.2e}")
        # G: particles (no jitter, no rebirth) vs CPU
        r=pg.evaluate("""()=>{const E=window.__lm.E,P=E.P;E.setGrid('Low');E.reset(7);E.setParticles(1024*4);for(let i=0;i<20;i++){E.step();E.stepParticles();}
          const s={ptemp:P.ptemp,plife:P.plife};P.ptemp=0;P.plife=1e9;const a=E.readParticles();E.stepParticles();const b=E.readParticles();Object.assign(P,s);
          const g=E.g,V=E.read('V'),R=LMREF.make(g.N,g.TX,g.hv);let m=0;const e=P.tau>1e-4?Math.exp(-P.dt/P.tau):0;
          const tri=(X,Y,Z)=>{const nx=g.N[0],ny=g.N[1],nz=g.N[2];X=((X%nx)+nx)%nx;Y=((Y%ny)+ny)%ny;Z=((Z%nz)+nz)%nz;const i=Math.floor(X),j=Math.floor(Y),k=Math.floor(Z),fa=X-i,fb=Y-j,fc=Z-k,o=[0,0,0];
            for(let q=0;q<8;q++){const dx=q&1,dy=(q>>1)&1,dz=(q>>2)&1,w=(dx?fa:1-fa)*(dy?fb:1-fb)*(dz?fc:1-fc),p=R.idx(i+dx,j+dy,k+dz);for(let c=0;c<3;c++)o[c]+=w*V[p+c];}return o;};
          for(let i=0;i<4096;i+=7){const q=4*i;if(a.x[q+3]<0)continue;const x=[a.x[q],a.x[q+1],a.x[q+2]],v=[a.v[q],a.v[q+1],a.v[q+2]];const u=tri(x[0]/g.hv[0]-.5,x[1]/g.hv[1]-.5,x[2]/g.hv[2]-.5);
            for(let c=0;c<3;c++){const vn=u[c]+(v[c]-u[c])*e;let xn=x[c]+vn*P.dt;xn=((xn%g.L[c])+g.L[c])%g.L[c];let d=Math.abs(xn-b.x[q+c]);d=Math.min(d,g.L[c]-d);m=Math.max(m,d);}}
          E.setParticles(524288);return m;}""")
        rep('particle step (Stokes drag, exact OU, no jitter) GPU vs CPU (max position err)',r,1e-4,r<1e-4)
        # H: determinism
        r=pg.evaluate("""()=>{const E=window.__lm.E;E.setGrid('Low');const run=()=>{E.reset(11);for(let i=0;i<25;i++){E.step();E.stepParticles();}return [E.read('V'),E.readParticles().x];};
          const [a,pa]=run(),[b,pb]=run();let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i]&&!(isNaN(a[i])&&isNaN(b[i])))d++;let dp=0;for(let i=0;i<pa.length;i++)if(pa[i]!==pb[i])dp++;return [d,dp];}""")
        rep('determinism: same seed twice, 25 steps (differing fluid values, differing particle values)',r,'[0,0]',r==[0,0])
        # I: never black + NaN recovery
        r=pg.evaluate("""()=>{const E=window.__lm.E;E.setGrid('Low');E.reset(3);for(let i=0;i<20;i++){E.step();E.stepParticles();E.render();}
          const d=E.read('V');d[1000]=NaN;d[5000]=Infinity;E.write('V',d);for(let i=0;i<10;i++){E.step();E.stepParticles();if(i%8==1)E.measure();E.render();}
          const c=document.createElement('canvas');c.width=E.gl.canvas.width;c.height=E.gl.canvas.height;const x=c.getContext('2d');x.drawImage(E.gl.canvas,0,0);const im=x.getImageData(0,0,c.width,c.height).data;
          let s=0;for(let i=0;i<im.length;i+=4)s+=im[i]+im[i+1]+im[i+2];const V=E.read('V');let bad=0;for(const v of V)if(!isFinite(v))bad++;return {mean:s/(im.length/4)/3,bad};}""")
        rep('never black after NaN injection (mean pixel 0–255, non-finite cells left)',[round(r['mean'],2),r['bad']],'mean>3, 0 bad',r['mean']>3 and r['bad']==0)
    if which in('combos','all'):
        # combinations: every physics/light control drawn at random over its full range, together; then Flow (with leaps) driving everything
        pg.evaluate("()=>{window.__lm.E.setGrid('Low');}")
        for trial in range(6):
            r=pg.evaluate("""(t)=>{const E=window.__lm.E,P=E.P,rr=LM.rng(1000+t);Object.assign(P,LM.defaults());
              for(const q of LM.PARAMS){if(q[2]==='Camera')continue;let v=q[3]+rr()*(q[4]-q[3]);v=Math.round(v/q[5])*q[5];P[q[0]]=v;}
              E.reset(50+t);E.nanResets=0;for(let i=0;i<120;i++){E.step();E.stepParticles();if(i%8==1)E.measure();if(i>100)E.render();}
              const g=E.g,R=LMREF.make(g.N,g.TX,g.hv),div=R.divergence(E.read('V'));
              const c=document.createElement('canvas');c.width=E.gl.canvas.width;c.height=E.gl.canvas.height;const x=c.getContext('2d');x.drawImage(E.gl.canvas,0,0);const im=x.getImageData(0,0,c.width,c.height).data;
              let s=0,white=0;for(let i=0;i<im.length;i+=4){s+=im[i]+im[i+1]+im[i+2];if(im[i]>250&&im[i+1]>250&&im[i+2]>250)white++;}
              return {div,resets:E.nanResets||0,mean:s/(im.length/4)/3,white:white/(im.length/4)};}""",trial)
            ok=r['div']<1e-5 and r['resets']==0 and r['mean']>3 and r['white']<0.25
            rep(f'random combination {trial}: divergence, NaN resets, mean pixel, white fraction',[f"{r['div']:.1e}",r['resets'],round(r['mean'],1),round(r['white'],3)],'<1e-5, 0, >3, <0.25',ok)
        r=pg.evaluate("""()=>{const E=window.__lm.E,P=E.P;Object.assign(P,LM.defaults());E.reset(77);E.nanResets=0;const fl=LM.makeFlow(5,P);fl.speed=2.5;fl.reach=3;fl.leaps=true;fl.nextLeap=200;
          let minMean=1e9;for(let i=0;i<900;i++){LM.flowStep(fl,P);E.step();E.stepParticles();if(i%8==1)E.measure();if(i%60==59){E.render();
            const c=document.createElement('canvas');c.width=E.gl.canvas.width;c.height=E.gl.canvas.height;const x=c.getContext('2d');x.drawImage(E.gl.canvas,0,0);const im=x.getImageData(0,0,c.width,c.height).data;
            let s=0;for(let k=0;k<im.length;k+=4)s+=im[k]+im[k+1]+im[k+2];minMean=Math.min(minMean,s/(im.length/4)/3);}}
          return {resets:E.nanResets||0,minMean,leaps:fl.leapCount||0,views:P.view};}""")
        rep('Flow at Fast/Full with leaps, 900 frames: NaN resets, darkest frame mean, leaps',[r['resets'],round(r['minMean'],1),r['leaps']],'0, >3, ≥1',r['resets']==0 and r['minMean']>3 and r['leaps']>=1)
    print('page errors:',errs)
    json.dump(res,open(os.path.join(OUT,f'loom-fluid-3d-verify-{which}.json'),'w'),indent=1)
    sys.exit(0 if all(r['result']=='pass' for r in res) and not errs else 1)
    b.close()
