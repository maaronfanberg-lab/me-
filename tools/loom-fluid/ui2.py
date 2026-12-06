import asyncio
from playwright.async_api import async_playwright
BR="()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];return +(s/(x.length/4)/765).toFixed(3)}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html');await pg.wait_for_timeout(2500)
        info=await pg.evaluate("()=>{const d=[...document.querySelectorAll('#groups details')].map(x=>[x.querySelector('summary').textContent,x.open,[...x.querySelectorAll('.row')].filter(r=>r.style.display!=='none').map(r=>r.dataset.id)]);return d.filter(x=>x[2].length)}")
        for x in info[:3]: print(x)
        print('hidden in Currents:',await pg.evaluate("()=>['zoom','yaw','pitch','spin'].map(id=>document.querySelector(`.row[data-id=${id}]`).style.display)"))
        # tap path: Swirls across » twice (1/6 range each = 4) then + once
        async def tap(id,lbl,n=1):
            for _ in range(n): await pg.evaluate(f"()=>[...document.querySelector('.row[data-id={id}]').querySelectorAll('button')].find(b=>b.textContent==='{lbl}').click()")
        await tap('kf','»',2);await tap('kf','+',1)
        print('kf after » » +',await pg.evaluate("__loom.P.kf"))
        await tap('visc','+',1);print('visc one + tap: 0.002 ->',await pg.evaluate("__loom.P.visc"))
        await pg.evaluate("()=>{const b=[...document.querySelectorAll('button')].find(b=>/Hide settings/.test(b.textContent));if(b)b.click();}")
        await pg.wait_for_timeout(8000);f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(20000)
        print('kf 9: fps',round((await pg.evaluate("__loom.sim.frame")-f0)/20,1),'grid',await pg.evaluate("__loom.sim.fl.n"),'kf still',await pg.evaluate("__loom.P.kf"),'bright',await pg.evaluate(BR))
        await pg.screenshot(path='ui2_k9.png')
        await pg.evaluate("()=>{__loom.P.kf=16}");await pg.wait_for_timeout(8000);f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(20000)
        print('kf 16: fps',round((await pg.evaluate("__loom.sim.frame")-f0)/20,1),'grid',await pg.evaluate("__loom.sim.fl.n"),'bright',await pg.evaluate(BR));await pg.screenshot(path='ui2_k16.png')
        await pg.evaluate("()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Settings');if(b)b.click();}");await pg.wait_for_timeout(500)
        await tap('bright','«',2);await pg.wait_for_timeout(2500);print('Ink',await pg.evaluate("__loom.P.bright"),'brightness',await pg.evaluate(BR))
        await tap('bright','»',4);await pg.wait_for_timeout(2500);print('Ink',await pg.evaluate("__loom.P.bright"),'brightness',await pg.evaluate(BR))
        print('errors',errs);await b.close()
asyncio.run(main())
