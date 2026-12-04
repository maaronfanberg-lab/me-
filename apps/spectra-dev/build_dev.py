eng=open('consts.js').read()+open('params.js').read()+open('engmath.js').read()+open('engine.js').read()
host=open('consts.js').read()+open('params.js').read()+open('engmath.js').read()+open('host.js').read()
html='<!doctype html><html><body><script id="engine-src" type="text/plain">'+eng.replace('</script','<\\/script')+'</script><script>'+host+'</script></body></html>'
open('dev.html','w').write(html)
