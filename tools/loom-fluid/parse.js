// standing check before any publish: every inline <script> in the page must parse (catches UI-side breaks the engine tests miss)
const t=require('fs').readFileSync(process.argv[2],'utf8');let bad=0;
[...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m,i)=>{try{new Function(m[1]);}catch(e){bad++;console.log('script',i,'ERROR',e.message);}});
console.log(bad?'FAIL':'PASS — all scripts parse');process.exit(bad?1:0);
