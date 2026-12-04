import subprocess,time,json,sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(0.8)
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=no-user-gesture-required'])
  pg=b.new_page(viewport={'width':375,'height':667});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.on('dialog',lambda d:d.dismiss())
  pg.goto('http://localhost:8765/spectra.html');pg.click('#power');time.sleep(0.5);pg.add_script_tag(path='sweep.js')
  pg.set_default_timeout(0)
  r=pg.evaluate('runSweep()')
  json.dump(r,open('sweep.json','w'),indent=0)
  fails=[x for x in r if not x['pass']]
  print(len(r),'controls tested,',len(r)-len(fails),'pass')
  for f in fails: print('FAIL',f)
  print('errors',errs[:5]);b.close()
finally: srv.kill()
