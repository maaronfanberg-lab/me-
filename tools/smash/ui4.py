import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(2500)
        await pg.click('#gear');await pg.wait_for_timeout(400);await pg.evaluate("document.getElementById('wrap').scrollTop=400");await pg.wait_for_timeout(300);await pg.screenshot(path='p_dark.png')
        # contrast check: text vs panel
        print('panel colours:',await pg.evaluate("()=>{const s=getComputedStyle(document.documentElement);return ['--fg','--panel','--on','--head'].map(k=>k+' '+s.getPropertyValue(k))}"))
        await pg.evaluate("()=>[...document.querySelector('.row').parentNode.querySelectorAll('.row')].find(r=>/[Nn]eon/.test(r.textContent)).querySelectorAll('button')[2].click()")
        await pg.wait_for_timeout(300)
        print('after + tap: panel open',await pg.evaluate("document.getElementById('wrap').classList.contains('open')"),'| slim bar',await pg.evaluate("document.getElementById('mini').classList.contains('show')"),'|',await pg.evaluate("document.getElementById('mini').innerText.replace(/\\n/g,' ')"))
        await pg.screenshot(path='p_mini.png')
        await pg.evaluate("document.querySelector('#mini [data-d=\"1\"]').click()");print('slim + → neon',await pg.evaluate("__smash.P.neon"))
        await pg.wait_for_timeout(5600);print('slim bar after 5.6 s idle:',await pg.evaluate("document.getElementById('mini').classList.contains('show')"))
        await pg.click('#gear');await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Ink').click()");await pg.wait_for_timeout(400);await pg.screenshot(path='p_light.png')
        await pg.wait_for_timeout(15500);print('panel after 15.5 s idle:',await pg.evaluate("document.getElementById('wrap').classList.contains('open')"))
        print('errors',errs);await b.close()
asyncio.run(main())
