import asyncio
from playwright.async_api import async_playwright
BR="()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0,lit=0;for(let i=0;i<x.length;i+=4){const v=x[i]+x[i+1]+x[i+2];s+=v;if(v>30)lit++;}return [+(s/(x.length/4)/765).toFixed(4),+(lit/(x.length/4)).toFixed(4)]}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]));pg.on('console',lambda m:m.type=='error' and errs.append(m.text[:200]))
        await pg.goto('file:///home/claude/me-/apps/smash.html');
        t0=await pg.evaluate("performance.now()");n0=0
        await pg.wait_for_timeout(1300);await pg.screenshot(path='s_mid.png')
        await pg.wait_for_timeout(1500);await pg.screenshot(path='s_full.png')
        frames=await pg.evaluate("()=>new Promise(res=>{let n=0;const t=performance.now();function f(){n++;if(performance.now()-t<3000)requestAnimationFrame(f);else res(n/3);}requestAnimationFrame(f);})")
        print('fps',round(frames,1),'bright/lit',await pg.evaluate(BR),'events',await pg.evaluate("__smash.evCount"))
        print('info:',await pg.evaluate("document.getElementById('info').innerText"))
        # every process, tap path
        await pg.click('#gear')
        for proc in ['Z bosons','Higgs → γγ','Higgs → 4 leptons','Top quarks','Jets','Soft only','Everything']:
            await pg.evaluate(f"()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='{proc}').click()")
            await pg.click('#hide');await pg.click('#smashb');await pg.wait_for_timeout(2600)
            print(proc,'| bright/lit',await pg.evaluate(BR),'|',(await pg.evaluate("document.getElementById('info').innerText")).split('\n')[0:3])
            await pg.screenshot(path=f"s_{proc.split()[0]}.png");await pg.click('#gear')
        # side view
        await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Along the beam').click()");await pg.click('#hide');await pg.click('#smashb');await pg.wait_for_timeout(2600);await pg.screenshot(path='s_side.png')
        # fast rate + histogram fill check
        await pg.evaluate("()=>{__smash.P.rate=120;__smash.P.proc='Z bosons';__smash.P.slow=0.3}");await pg.wait_for_timeout(30000)
        h=await pg.evaluate("()=>{const d=__smash.hists['Lepton pairs (Z)'];let m=0,i=0;d.forEach((v,k)=>{if(v>m){m=v;i=k}});return [d.reduce((a,b)=>a+b,0),60+i+0.5]}")
        print('Z histogram after 30 s fast: entries',h[0],'peak bin centre',h[1],'GeV')
        await pg.screenshot(path='s_hist.png')
        print('errors',errs);await b.close()
asyncio.run(main())
