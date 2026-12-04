import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html#seed-7');await pg.wait_for_timeout(15000)
        for n,col in [('Silk','White'),('Both','White'),('Silk','Spin')]:
            await pg.evaluate(f"()=>{{__loom.setShow('{n}');__loom.setSilkCol('{col}');}}")
            f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(8000)
            r=await pg.evaluate("()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];return {frame:__loom.sim.frame,bright:+(s/(x.length/4)/765).toFixed(3),view:__loom.P.view}}")
            r['fps']=round((r['frame']-f0)/8,1);print(n,col,r);await pg.screenshot(path=f'silk_{n}_{col}.png')
        print('errors',errs);await b.close()
        # (checked by caller: Silk-only brightness must exceed 0.05)
asyncio.run(main())
