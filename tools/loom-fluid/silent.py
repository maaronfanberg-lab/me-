import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for case in ['silent','normal']:
            pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2)
            logs=[];pg.on('pageerror',lambda e:logs.append('ERR '+str(e)))
            if case=='silent': await pg.add_init_script("const W0=window.Worker;window.Worker=function(u){return new W0(URL.createObjectURL(new Blob(['onmessage=function(){}'])));};")
            await pg.goto('file:///home/claude/me-/apps/loom-fluid.html')
            for k in range(2):
                await pg.wait_for_timeout(6000)
                print(case,await pg.evaluate("()=>{const s=__loom.sim;const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let t=0;for(let i=0;i<x.length;i+=4)t+=x[i]+x[i+1]+x[i+2];return {f:s.frame,inflight:s.inflight,fallbacks:s.fallbacks||0,mode:__loom.mode,fl:!!s.fl,bright:+(t/(x.length/4)/765).toFixed(3)}}"))
            print(case,'errors',logs[:3]);await pg.close()
        await b.close()
asyncio.run(main())
