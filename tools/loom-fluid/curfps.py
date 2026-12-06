import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for fres,sw in [(6,2000),(7,2000)]:
            pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
            errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto('file:///home/claude/me-/apps/loom-fluid.html#seed-3');await pg.wait_for_timeout(2000)
            await pg.evaluate(f"()=>{{__loom.P.fres={fres};__loom.P.swarm={sw};}}");await pg.wait_for_timeout(8000)
            f0=await pg.evaluate("__loom.sim.frame");await pg.wait_for_timeout(20000)
            r=await pg.evaluate("()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0,lit=0;for(let i=0;i<x.length;i+=4){const v=x[i]+x[i+1]+x[i+2];s+=v;if(v>60)lit++;}return {f:__loom.sim.frame,view:__loom.P.view,n:__loom.sim.fl.n,N:__loom.sim.N,b:+(s/(x.length/4)/765).toFixed(3),lit:+(lit/(x.length/4)).toFixed(2)}}")
            print(fres,sw,'fps',round((r['f']-f0)/20,1),r,'errors',errs);await pg.screenshot(path=f'cf_{fres}_{sw}.png');await pg.close()
        await b.close()
asyncio.run(main())
