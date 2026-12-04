import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html#seed-7')
        views=set();minb=9;bad=0;f0=None
        for k in range(16):
            await pg.wait_for_timeout(5000)
            r=await pg.evaluate("()=>{const P=__loom.P,c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];const e=[...document.querySelectorAll('div')].find(d=>d.textContent.startsWith('LOOM Fluid hit'));return {f:__loom.sim.frame,view:P.view,v2:P.view2,glow:P.glow,silk:P.silk,b:s/(x.length/4)/765,err:!!e,chips:[...document.querySelectorAll('button')].map(b=>b.textContent).filter(t=>/Fluid|Silk|Currents/.test(t))}}")
            views.add(r['view']);views.add(r['v2']);minb=min(minb,r['b']);bad+=(r['glow'] is not None)+(r['silk'] is not None)+r['err']
            if f0 is None:f0=r['f']
        print('views seen',sorted(v for v in views if v),'| Fluid view seen:', 'Fluid' in views,'| glow/silk set or errors:',bad,'| min brightness',round(minb,3),'| fps',round((r['f']-f0)/75,1),'| fluid chips',r['chips'],'| page errors',errs)
        await pg.screenshot(path='nofluid.png');await b.close()
asyncio.run(main())
