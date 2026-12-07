import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        res={}
        for name,setup in [('pion default',"()=>{}"),('lead on lead',"()=>{const P=__smash.P;P.beam='Lead nucleus';P.ebeam=158;P.target='Lead plate';}"),('pion on tungsten',"()=>{__smash.P.target='Tungsten plate'}"),('lead, magnet turning',"()=>{const P=__smash.P;P.beam='Lead nucleus';P.ebeam=158;P.mrot=10;}")]:
            pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            cdp=await pg.context.new_cdp_session(pg);await cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
            await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(300)
            await pg.evaluate(setup);await pg.evaluate("()=>{__smash.P.words='Numbers';__smash.P.seed=7}")
            await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Blue').click()")
            st=await pg.evaluate("()=>new Promise(res=>{let n=0,worst=0,l=performance.now();const t=l;function f(){const now=performance.now();worst=Math.max(worst,now-l);l=now;n++;if(now-t<9000)requestAnimationFrame(f);else res([n/9,worst]);}requestAnimationFrame(f);})")
            cap=await pg.evaluate("document.getElementById('info').innerText");await pg.screenshot(path=f"ion_{name.split()[0]}_{name.split()[-1]}.png")
            print(f"{name} (CPU 4× slower): fps {st[0]:.1f}, worst frame {st[1]:.0f} ms, collisions {await pg.evaluate('__smash.evCount')} | {cap} | errors {errs}");await pg.close()
        await b.close()
asyncio.run(main())
