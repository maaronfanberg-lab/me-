import asyncio
from playwright.async_api import async_playwright
V=[('150 MeV/c (new default)',{}),('60 MeV/c',{'pshow':60}),('400 MeV/c',{'pshow':400}),('150, more neon',{'neon':0.6})]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);errs=[]
        for n,(lab,s) in enumerate(V):
            pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2);pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(300)
            await pg.evaluate("s=>{const P=__smash.P;P.seed=7;P.rate=2;P.words='None';document.getElementById('info').style.display='none';Object.assign(P,s);}",s)
            await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Blue').click()")
            await pg.wait_for_timeout(4500);await pg.screenshot(path=f's3_{n}.png');await pg.close()
        print('errors',errs);await b.close()
asyncio.run(main())
