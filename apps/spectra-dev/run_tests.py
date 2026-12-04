import sys,json,subprocess,time
from playwright.sync_api import sync_playwright
page_file=sys.argv[1] if len(sys.argv)>1 else 'dev.html'
srv=subprocess.Popen(['python3','-m','http.server','8765'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(0.8)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=no-user-gesture-required'])
    pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8765/'+page_file);pg.add_script_tag(path='tests.js')
    r=pg.evaluate('runAll()');pg.add_script_tag(path='sweep.js');r.update(pg.evaluate('runNew()'))
    ok=sum(1 for v in r.values() if v.get('pass'));print(f'{ok}/{len(r)} pass')
    for k,v in r.items(): print(('PASS ' if v.get('pass') else 'FAIL ')+k, json.dumps({a:b for a,b in v.items() if a!='pass'})[:300])
    print('errors',errs[:5]);b.close()
finally: srv.kill()
