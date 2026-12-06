import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for slow in [1,4]:
            pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
            errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
            cdp=await pg.context.new_cdp_session(pg);await cdp.send('Emulation.setCPUThrottlingRate',{'rate':slow})
            await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(2500)
            fps=await pg.evaluate("()=>new Promise(res=>{let n=0,worst=0,l=performance.now();const t=l;function f(){const now=performance.now();worst=Math.max(worst,now-l);l=now;n++;if(now-t<4000)requestAnimationFrame(f);else res([n/4,worst]);}requestAnimationFrame(f);})")
            print(f'CPU ×{slow} slower: chamber fps {fps[0]:.1f}, worst frame {fps[1]:.0f} ms')
            if slow==1:
                await pg.click('#gear')
                vis=lambda: pg.evaluate("()=>[...document.querySelectorAll('#ui .lab, #ui .row .nm')].filter(e=>e.closest('.bar,.row').style.display!=='none').map(e=>e.textContent)")
                print('chamber settings:',await vis())
                await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Helices (3D)').click()")
                print('3D settings:',await vis())
                await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Bubble chamber').click()")
                await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Save picture').click()")
                await pg.wait_for_timeout(500)
                print('save overlay shown:',await pg.evaluate("document.getElementById('shot').style.display"),'| png bytes',await pg.evaluate("document.querySelector('#shot img').src.length"))
                await pg.screenshot(path='c_save.png')
            print('errors',errs);await pg.close()
        await b.close()
asyncio.run(main())
