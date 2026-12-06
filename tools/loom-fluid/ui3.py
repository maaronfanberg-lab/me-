import asyncio
from playwright.async_api import async_playwright
BR="()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];return +(s/(x.length/4)/765).toFixed(3)}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]));pg.on('console',lambda m:m.type=='error' and errs.append(m.text[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html');await pg.wait_for_timeout(3000)
        print('mode',await pg.evaluate("__loom.mode"))
        f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(15000);f1=await pg.evaluate("__loom.sim.frame")
        print('default fps',round((f1-f0)/15,1),'grid',await pg.evaluate("__loom.sim.fl.n"),'bright',await pg.evaluate(BR),'resets',await pg.evaluate("__loom.sim.flResets||0"))
        await pg.screenshot(path='ui3_default.png')
        await pg.click('#gear');await pg.wait_for_timeout(1500)
        print('energy line:',await pg.evaluate("document.getElementById('energy').textContent"))
        print('groups',await pg.evaluate("()=>[...document.querySelectorAll('#groups details')].map(d=>d.querySelector('summary').textContent+(d.open?'(open)':'')+': '+[...d.querySelectorAll('.row .nm')].map(x=>x.textContent).join(', '))"))
        print('chips',await pg.evaluate("()=>[...document.querySelectorAll('#chips .lab')].map(x=>x.textContent)"))
        async def tap(id,lbl,n=1):
            for _ in range(n): await pg.evaluate(f"()=>[...document.querySelector('.row[data-id={id}]').querySelectorAll('button')].find(b=>b.textContent==='{lbl}').click()")
        await tap('layers','+',2);await tap('heat','»',1)
        print('after taps layers',await pg.evaluate("__loom.P.layers"),'heat',await pg.evaluate("__loom.P.heat"))
        await pg.click('#hide')
        for pr in ['Convection','Storm','Lace','Calm','Layers']:
            await pg.click('#gear');await pg.evaluate(f"()=>[...document.querySelectorAll('#chips button')].find(b=>b.textContent==='{pr}').click()");await pg.click('#hide')
            f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(9000);f1=await pg.evaluate("__loom.sim.frame")
            print(pr,'fps',round((f1-f0)/9,1),'grid',await pg.evaluate("__loom.sim.fl.n"),'bright',await pg.evaluate(BR),'heat',round(await pg.evaluate("__loom.P.heat"),2),'layers',await pg.evaluate("__loom.P.layers"))
            await pg.screenshot(path=f'ui3_{pr}.png')
        print('resets',await pg.evaluate("__loom.sim.flResets||0"),'errors',errs);await b.close()
asyncio.run(main())
