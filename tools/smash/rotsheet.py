import asyncio
from playwright.async_api import async_playwright
V=[('0° (as before)',0,'Across the beam'),('30° across',30,'Across the beam'),('60° across',60,'Across the beam'),('90°: along the beam',90,'Across the beam'),('60° sideways',60,'Along the beam'),('tumbling, 75°',75,'Tumbling')]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);errs=[]
        for n,(lab,ang,ax) in enumerate(V):
            pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2);pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(300)
            await pg.evaluate("a=>{const P=__smash.P;P.seed=7;P.rate=2;P.words='None';document.getElementById('info').style.display='none';P.maxis=a[1];__smash.setMag(a[0]);}",[ang,ax])
            await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Blue').click()")
            await pg.wait_for_timeout(4500);await pg.screenshot(path=f'rot_{n}.png');await pg.close()
        print('errors',errs);await b.close()
asyncio.run(main())
