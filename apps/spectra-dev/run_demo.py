import subprocess,time,json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(0.8)
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=no-user-gesture-required'])
  pg=b.new_page(viewport={'width':375,'height':667});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('http://localhost:8765/spectra.html');time.sleep(0.5);pg.add_script_tag(path='demo_tests.js');pg.set_default_timeout(0)
  r=pg.evaluate('demoTests()')
  for k,v in r.items(): print(('PASS ' if v.get('pass') else 'FAIL ')+k,json.dumps({a:b for a,b in v.items() if a!='pass'}))
  # live: tap DEMO tab, play a track, confirm voices sound and display fills
  pg.click('#tabs button[data-t="demo"]');time.sleep(0.3);pg.click('text=Neon Drive');time.sleep(3)
  st=pg.evaluate("document.querySelector('#stat').textContent");n=pg.evaluate("SPECTRA.DEMO.nodes.length");rep=pg.evaluate("(()=>{const r=demoReport();return r?r.spec.length/3:0})()")
  pg.screenshot(path='shot_demo.png');pg.click('text=■ stop');time.sleep(0.3);n2=pg.evaluate("SPECTRA.DEMO.nodes.length")
  print('live',st,'nodes',n,'partials shown',rep,'after stop',n2);print('errors',errs[:5]);b.close()
finally: srv.kill()
