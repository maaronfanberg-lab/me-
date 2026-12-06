import asyncio
from playwright.async_api import async_playwright
JS="""()=>{const c=document.createElement('canvas');c.width=200;c.height=20;const g=c.getContext('2d');
 const run=()=>{g.clearRect(0,0,200,20);g.globalCompositeOperation='lighter';g.strokeStyle='rgba(120,200,255,0.8)';g.lineWidth=6;g.beginPath();g.moveTo(0,10);g.lineTo(200,10);g.stroke();};
 run();const out={};
 // old method: 3/fade per frame at 60 fps, fade 2 s => alpha 0.025 per frame, for 20 s (1200 frames)
 for(let i=0;i<1200;i++){g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,0.025)';g.fillRect(0,0,200,20);}
 let d=g.getImageData(100,10,1,1).data;out.old=[...d];
 // new method: the layer is simply drawn at globalAlpha → 0 and then dropped
 run();const m=document.createElement('canvas');m.width=200;m.height=20;const h=m.getContext('2d');h.globalAlpha=0;h.drawImage(c,0,0);d=h.getImageData(100,10,1,1).data;out.new=[...d];return out;}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=await b.new_page()
        print(await pg.evaluate(JS));await b.close()
asyncio.run(main())
