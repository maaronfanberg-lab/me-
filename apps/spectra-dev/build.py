import base64,struct,io
sr=8000;n=800;data=bytes([128])*n
wav=b'RIFF'+struct.pack('<I',36+n)+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,sr,sr,1,8)+b'data'+struct.pack('<I',n)+data
sil='data:audio/wav;base64,'+base64.b64encode(wav).decode()
C=open('consts.js').read();Pm=open('params.js').read()
eng=(C+Pm+open('engmath.js').read()+open('engine.js').read()).replace('</script','<\\/script')
host=(C+Pm+open('engmath.js').read()+open('host.js').read()+open('presets.js').read()+open('demo/clair_events.js').read()+open('demo/demo.js').read()+open('app.js').read()).replace('</script','<\\/script')
h=open('shell.html').read().replace('__SILENT__',sil).replace('__ENGINE__',eng).replace('__HOST__',host)
open('spectra.html','w').write(h);print(len(h))
