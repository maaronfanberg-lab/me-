import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2)
        cdp=await pg.context.new_cdp_session(pg);await cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
        await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const P=__smash.P;P.beam='Lead nucleus';P.ebeam=158;P.target='Lead plate';P.seed=7;}")
        await pg.evaluate("""()=>{window.__T={};for(const n of ['launchCh','unpack','chFrame','chAsk','newLayer']){const f=window[n];window[n]=function(...a){const t=performance.now();const r=f.apply(this,a);const d=performance.now()-t;const o=(__T[n]=__T[n]||{n:0,max:0,sum:0});o.n++;o.sum+=d;o.max=Math.max(o.max,d);return r;};}}""")
        await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Blue').click()")
        await pg.wait_for_timeout(9000)
        print(await pg.evaluate("()=>Object.fromEntries(Object.entries(__T).map(([k,v])=>[k,{n:v.n,max:+v.max.toFixed(1),mean:+(v.sum/v.n).toFixed(1)}]))"))
        await b.close()
asyncio.run(main())
