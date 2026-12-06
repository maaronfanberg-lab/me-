import asyncio,sys
from playwright.async_api import async_playwright
async def main(f,tag):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto('file://'+f);await pg.wait_for_timeout(1000)
        await pg.evaluate("()=>[...document.querySelectorAll('#ui button')].find(b=>b.textContent==='Helices (3D)').click()")
        await pg.wait_for_timeout(6000)
        await pg.evaluate("()=>{__smash.P.rate=1}")   # no new collisions for a minute
        await pg.wait_for_timeout(9000)   # newest is done and faded (afterglow 2 s) — anything left is residue
        fps=await pg.evaluate("()=>new Promise(res=>{let n=0;const t=performance.now();function f(){n++;if(performance.now()-t<2000)requestAnimationFrame(f);else res(n/2);}requestAnimationFrame(f);})")
        r=await pg.evaluate("()=>{const c=document.getElementById('c'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n}")
        print(tag,'residue pixels after everything faded:',r,'| fps',round(fps,1),'| errors',errs);await b.close()
asyncio.run(main(sys.argv[1],sys.argv[2]))
