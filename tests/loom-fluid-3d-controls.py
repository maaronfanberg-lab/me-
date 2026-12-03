import sys, json, time
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/apps/loom-fluid-3d.html#seed-7'
CHROME=os.environ.get('CHROME','/usr/bin/google-chrome')
OUT=os.environ.get('OUT','.')
K=int(sys.argv[1]) if len(sys.argv)>1 else 30
only=sys.argv[2].split(',') if len(sys.argv)>2 else None
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':195,'height':422},device_scale_factor=1)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); time.sleep(1.5)
    pg.evaluate("""()=>{const L=window.__lm;L.hold(true);L.setAuto(false);L.setFlow(false);L.applyRung(0);const E=L.E;E.setParticles(262144);E.reset(7);
      for(let i=0;i<150;i++){E.step();E.stepParticles();if(i%8==1)E.measure();if(i>120)E.render();}window.__snap=E.snapshot();window.__P0=Object.assign({},E.P);}""")
    params=pg.evaluate("()=>LM.PARAMS.map(r=>[r[0],r[1],r[2],r[3],r[4],r[6]])")
    out=[]
    def run(over):
        return pg.evaluate("""(a)=>{const E=window.__lm.E;Object.assign(E.P,window.__P0,a.o);E.show=a.o.show||'Both';E.restore(window.__snap);
          for(let i=0;i<a.k;i++){E.step();E.stepParticles();if(i%8==1)E.measure();E.render();}
          const c=document.createElement('canvas');c.width=E.gl.canvas.width;c.height=E.gl.canvas.height;const x=c.getContext('2d');x.drawImage(E.gl.canvas,0,0);return Array.from(x.getImageData(0,0,c.width,c.height).data);}""",{'o':over,'k':K})
    for pid,name,grp,lo,hi,d in params:
        if only and pid not in only: continue
        hi2=0 if pid=='yaw' else hi   # Turn is periodic: −180° and +180° are the same view, so compare −180° with 0°
        a=run({pid:lo}); c=run({pid:hi2})
        n=len(a)//4; tot=0; big=0
        for i in range(0,len(a),4):
            dd=(abs(a[i]-c[i])+abs(a[i+1]-c[i+1])+abs(a[i+2]-c[i+2]))/3; tot+=dd
            if dd>10: big+=1
        mean=tot/n; frac=big/n; ok=mean>=1.5 or frac>=0.02
        out.append(dict(param=pid,name=name,group=grp,mean_abs_diff=round(mean,2),frac_pixels_gt10=round(frac,4),result='pass' if ok else 'FAIL'))
        print(('PASS ' if ok else 'FAIL ')+f'{pid:8s} {name:32s} mean {mean:6.2f}  frac>10 {frac:.4f}',flush=True)
    print('page errors',errs)
    json.dump(out,open(os.path.join(OUT,f'loom-fluid-3d-controls-{K}.json'),'w'),indent=1)
    sys.exit(0 if all(o['result']=='pass' for o in out) and not errs else 1)
    b.close()
