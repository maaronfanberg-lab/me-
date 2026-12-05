import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html#seed-3');await pg.wait_for_timeout(2000)
        for k in range(4):
            await pg.evaluate("()=>{const P=__loom.P;P.view='Detector';P.view2=null;P.viewMix=0;}")
            await pg.wait_for_timeout(5000)
            await pg.screenshot(path=f'det_{k}.png')
        print('errors',errs);await b.close()
asyncio.run(main())
