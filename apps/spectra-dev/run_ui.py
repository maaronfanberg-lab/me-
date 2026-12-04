import subprocess,time,json,struct,math
from playwright.sync_api import sync_playwright
# make a test WAV: 220 Hz harmonic tone
sr=44100;n=sr*2;fr=[sum(0.3/h*math.sin(2*math.pi*220*h*i/sr) for h in range(1,9)) for i in range(n)]
data=b''.join(struct.pack('<h',int(max(-1,min(1,v))*32000)) for v in fr)
open('tone.wav','wb').write(b'RIFF'+struct.pack('<I',36+len(data))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,sr,sr*2,2,16)+b'data'+struct.pack('<I',len(data))+data)
srv=subprocess.Popen(['python3','-m','http.server','8765'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(0.8)
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=no-user-gesture-required'])
  ctx=b.new_context(viewport={'width':375,'height':667},device_scale_factor=2,has_touch=True,is_mobile=True);pg=ctx.new_page()
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('dialog',lambda d:d.dismiss())
  pg.goto('http://localhost:8765/spectra.html');pg.click('#power');time.sleep(0.5)
  pg.add_script_tag(path='tests.js');pg.add_script_tag(path='sweep.js');pg.add_script_tag(path='ui_tests.js');pg.set_default_timeout(0)
  r=pg.evaluate('uiTests()');r['display_matches_audio']=pg.evaluate('vizTruth()')
  r.update(pg.evaluate('uiNew()'))
  # wavetable through the real file input: 3 frames of 2048
  import struct as _s,math as _m
  fr=[]
  for f in range(3):
    for i in range(2048): fr.append(sum((0.4/h if f>0 else (0.4 if h==1 else 0))*_m.sin(2*_m.pi*h*i/2048) for h in range(1,1+8*f+1)))
  d=b''.join(_s.pack('<h',int(max(-1,min(1,v))*32000)) for v in fr)
  open('wt.wav','wb').write(b'RIFF'+_s.pack('<I',36+len(d))+b'WAVEfmt '+_s.pack('<IHHIIHH',16,1,1,48000,96000,2,16)+b'data'+_s.pack('<I',len(d))+d)
  pg.evaluate("(()=>{const p=newPatch();p.layers[0]=newLayer('wavetable');SPECTRA.loadPatch(p);SPECTRA.S.tab='layers';render();})()")
  pg.set_input_files('#content input[type=file]','wt.wav');time.sleep(2)
  m=pg.evaluate("document.querySelector('#content .expr .hint').textContent")
  r['wavetable_file_input']={'pass':m.startswith('3 frames'),'msg':m}
  # sample load through the real file input
  pg.evaluate("(()=>{const p=newPatch();p.layers[0]=newLayer('sample');SPECTRA.loadPatch(p);SPECTRA.S.tab='layers';render();})()")
  pg.set_input_files('#content input[type=file]','tone.wav');time.sleep(2.5)
  msg=pg.evaluate("document.querySelector('#content .expr .hint').textContent");sid=pg.evaluate("SPECTRA.S.patch.layers[0].gen.sampleId")
  ok='220.0 Hz' in msg or '219.9' in msg or '220.1' in msg
  r['sample_file_input']={'pass':ok and bool(sid),'msg':msg}
  # scroll gesture starting on a + button must scroll, not change the value
  pg.evaluate("(()=>{SPECTRA.loadPatch(newPatch());SPECTRA.S.tab='layers';render();document.querySelector('#content').scrollTop=0;})()")
  bb=pg.query_selector_all('#content .row .b')[1].bounding_box();v0=pg.evaluate("SPECTRA.S.patch.layers[0].vol")
  cdp=ctx.new_cdp_session(pg);x=bb['x']+bb['width']/2;y=bb['y']+bb['height']/2
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  for i in range(1,13): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y-i*15}]});time.sleep(0.016)
  time.sleep(0.6);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});time.sleep(0.6)
  st=pg.evaluate("document.querySelector('#content').scrollTop");v1=pg.evaluate("SPECTRA.S.patch.layers[0].vol")
  r['scroll_not_grabbed']={'pass':st>50 and v0==v1,'scrollTop':st,'vol_before':v0,'vol_after':v1}
  json.dump(r,open('ui_results.json','w'))
  for k,v in r.items(): print(('PASS ' if v.get('pass') else 'FAIL ')+k, json.dumps({a:b for a,b in v.items() if a!='pass'})[:400])
  print('errors',errs[:5]);b.close()
finally: srv.kill()
