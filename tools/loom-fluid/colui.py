import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html');await pg.wait_for_timeout(3000)
        views=set();minb=9;f0=None
        for k in range(12):
            await pg.wait_for_timeout(5000)
            r=await pg.evaluate("""()=>{const P=__loom.P,c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];
             const err=[...document.querySelectorAll('div')].some(d=>d.textContent.startsWith('LOOM Fluid hit'));const C=__loom.sim.col;
             return {f:__loom.sim.frame,view:P.view,b:+(s/(x.length/4)/765).toFixed(3),ev:C.events,bub:C.bn,err,groups:[...document.querySelectorAll('#groups details summary')].map(e=>e.textContent).join(','),views:[...document.querySelectorAll('#chips button[data-row=View]')].map(e=>e.textContent).join(',')}}""")
            views.add(r['view']);minb=min(minb,r['b'])
            if f0 is None:f0=r['f'];first=r
            if k in (1,4,11):await pg.screenshot(path=f'colui_{k}.png')
        print('first',first);print('last',r);print('views seen',views,'min bright',minb,'fps',round((r['f']-f0)/55,1),'errors',errs)
        await b.close()
asyncio.run(main())
