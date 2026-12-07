import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);errs=[]
        pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2);pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(500)
        async def tap(l):
            await pg.click('#gear');await pg.evaluate(f"()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='{l}').click()");await pg.click('#hide')
        await tap('Ember')
        for k in ['Full storm','Clear swirls','Original']:
            await tap(k);await pg.wait_for_timeout(5500)
            P=await pg.evaluate("()=>{const P=__smash.P;return [P.beam,P.target,P.deltas,P.pshow,P.mrot,P.ebeam,P.rate,P.fade]}")
            print(k,P);await pg.screenshot(path=f"look_{k.split()[0]}.png")
        print('errors',errs);await b.close()
asyncio.run(main())
