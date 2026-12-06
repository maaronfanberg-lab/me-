import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html');await pg.wait_for_timeout(2500)
        labels=await pg.evaluate("()=>[...document.querySelectorAll('.lab,label,h4,div')].map(e=>e.childNodes[0]&&e.childNodes[0].nodeType==3?e.childNodes[0].textContent.trim():'').filter(t=>/^(View|Colour by)$/i.test(t))")
        btn=await pg.evaluate("()=>[...document.querySelectorAll('button')].map(b=>b.textContent.trim())")
        print('rows',labels);print('gone',[x for x in ['Slingshot','Phase','Weave','Impact','Chain'] if x in btn and x not in ('Slingshot',)], 'Slingshot buttons',btn.count('Slingshot'))
        for pr in ['Glass','Alien','Bone','Slingshot']:
            await pg.evaluate(f"()=>{{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='{pr}');b.click();}}");await pg.wait_for_timeout(6000)
            r=await pg.evaluate("()=>{const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<x.length;i+=4)s+=x[i]+x[i+1]+x[i+2];return [__loom.P.view,__loom.P.view2,__loom.P.color,+(s/(x.length/4)/765).toFixed(3)]}")
            print(pr,r)
        await pg.wait_for_timeout(30000)
        print('after 30s flow',await pg.evaluate("()=>[__loom.P.view,__loom.P.view2,__loom.P.color,__loom.P.color2]"))
        print('errors',errs);await b.close()
asyncio.run(main())
