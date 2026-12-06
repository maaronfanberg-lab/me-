import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html#seed-3');await pg.wait_for_timeout(12000)
        for mode in ['Currents','Both','Tracks']:
            await pg.evaluate(f"()=>{{__loom.setChamber('{mode}');const P=__loom.P;P.view='Detector';P.view2=null;P.viewMix=0;}}");await pg.wait_for_timeout(6000)
            b2=await pg.evaluate("()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];return +(s/(x.length/4)/765).toFixed(3)}")
            print(mode,'brightness',b2);await pg.screenshot(path=f'cur_{mode}.png')
        print('errors',errs);await b.close()
asyncio.run(main())
