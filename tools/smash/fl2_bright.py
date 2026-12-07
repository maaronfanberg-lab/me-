import asyncio,sys
from playwright.async_api import async_playwright
CON="()=>{const c=document.getElementById('art'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;const L=[];for(let i=0;i<d.length;i+=16)L.push(0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2]);L.sort((a,b)=>a-b);const q=f=>L[Math.floor(f*(L.length-1))];return {p10:+q(.1).toFixed(0),p50:+q(.5).toFixed(0),p90:+q(.9).toFixed(0),dark:+(L.filter(v=>v<25).length/L.length).toFixed(2)}}"
async def main(f,tag):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file://'+f);await pg.evaluate("()=>{const i=document.getElementById('light');i.value=4;i.dispatchEvent(new Event('input'))}");await pg.wait_for_timeout(20000)
        print(tag,'luminance',await pg.evaluate(CON),'errors',errs);await pg.screenshot(path=f'fl2_{tag}.png');await b.close()
asyncio.run(main(sys.argv[1],sys.argv[2]))
