import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':375,'height':667},device_scale_factor=2)
        logs=[];pg.on('pageerror',lambda e:logs.append('ERR '+str(e)));pg.on('console',lambda m:m.type in('error','warning') and logs.append(m.type+' '+m.text))
        if sys.argv[1]=='noworker': await pg.add_init_script("window.Worker=undefined;")
        if sys.argv[1]=='badworker': await pg.add_init_script("const W0=window.Worker;window.Worker=function(u){const w=new W0(URL.createObjectURL(new Blob(['onmessage=function(){throw new Error(\"boom\")}'])));return w;};")
        await pg.goto('file:///home/claude/me-/apps/loom-fluid.html')
        for k in range(3):
            await pg.wait_for_timeout(5000)
            print(await pg.evaluate("()=>{const s=__loom.sim;const c=document.getElementById('c'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let t=0;for(let i=0;i<x.length;i+=4)t+=x[i]+x[i+1]+x[i+2];return {f:s.frame,inflight:s.inflight,launched:s.launched,used:s.used,mode:__loom.mode,bright:+(t/(x.length/4)/765).toFixed(3)}}"))
        print(logs[:6]);await b.close()
asyncio.run(main())
