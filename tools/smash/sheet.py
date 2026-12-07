import asyncio
from playwright.async_api import async_playwright
FILMS=['Violet','Ice','Blue','Aurora','Ember','Kandinsky','Ink']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        errs=[]
        for n,f in enumerate(FILMS):
            pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2);pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(500)
            await pg.evaluate("()=>{const P=__smash.P;P.seed=7;P.rate=2;P.words='None';document.getElementById('info').style.display='none';}")
            await pg.evaluate(f"()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='{f}').click()")
            await pg.wait_for_timeout(4200);await pg.screenshot(path=f'film_{n}.png');await pg.close()
        print('errors',errs);await b.close()
asyncio.run(main())
