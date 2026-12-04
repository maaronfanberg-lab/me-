import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html');await pg.wait_for_timeout(4000)
        for mode in ['Striker','None','Chain','Striker']:
            # tap the real chip, as a user would
            await pg.evaluate(f"()=>{{const b=[...document.querySelectorAll('#chips button[data-row=Pendulums]')].find(x=>x.textContent==='{mode}');b.click();}}")
            f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(10000)
            r=await pg.evaluate("""()=>{const P=__loom.P,c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];
              const vis=[...document.querySelectorAll('#groups details')].filter(d=>d.style.display!=='none').map(d=>d.querySelector('summary').textContent);
              const chainChip=[...document.querySelectorAll('#chips button[data-row=View]')].find(b=>b.textContent==='Chain').style.display!=='none';
              const err=[...document.querySelectorAll('div')].some(d=>d.textContent.startsWith('LOOM Fluid hit'));
              return {pend:P.pend,view:P.view,f:__loom.sim.frame,bright:+(s/(x.length/4)/765).toFixed(3),groups:vis.join(','),chainViewChip:chainChip,err}}""")
            r['fps']=round((r['f']-f0)/10,1);print(r);await pg.screenshot(path=f'pend_{mode}.png')
        print('errors',errs);await b.close()
asyncio.run(main())
