import asyncio
from playwright.async_api import async_playwright
BR="()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lit=0;for(let i=0;i<x.length;i+=4){if(x[i+3]>20)lit++;}return +(lit/(x.length/4)).toFixed(4)}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]));pg.on('console',lambda m:m.type=='error' and errs.append(m.text[:200]))
        await pg.goto('file:///home/claude/me-/apps/smash.html');await pg.wait_for_timeout(3500)
        fps=await pg.evaluate("()=>new Promise(res=>{let n=0;const t=performance.now();function f(){n++;if(performance.now()-t<3000)requestAnimationFrame(f);else res(n/3);}requestAnimationFrame(f);})")
        print('chamber default fps',round(fps,1),'inked',await pg.evaluate(BR),'|',await pg.evaluate("document.getElementById('info').innerText"))
        await pg.screenshot(path='c_violet.png')
        async def tap(lbl):
            await pg.click('#gear');await pg.evaluate(f"()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='{lbl}').click()");await pg.click('#hide')
        for film in ['Ice','Ember','Ink']:
            await tap(film);await pg.wait_for_timeout(3200);print(film,'inked',await pg.evaluate(BR));await pg.screenshot(path=f'c_{film}.png')
        await tap('Violet');await tap('Neutrino');await pg.wait_for_timeout(3200);print('neutrino',await pg.evaluate("document.getElementById('info').innerText"));await pg.screenshot(path='c_nu.png')
        await tap('Helices (3D)');await tap('Jets');await pg.wait_for_timeout(3000)
        fps=await pg.evaluate("()=>new Promise(res=>{let n=0;const t=performance.now();function f(){n++;if(performance.now()-t<2000)requestAnimationFrame(f);else res(n/2);}requestAnimationFrame(f);})")
        print('3D fps',round(fps,1),'inked',await pg.evaluate(BR));await pg.screenshot(path='c_3d.png')
        await tap('Soft only');await pg.wait_for_timeout(3000);await pg.screenshot(path='c_3dsoft.png')
        print('errors',errs);await b.close()
asyncio.run(main())
