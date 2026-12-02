// extract engine from an html file into a module
const fs=require('fs');const [,,src,dst]=process.argv;const t=fs.readFileSync(src,'utf8');
const a=t.indexOf('/*ENGINE_START*/'),b=t.indexOf('/*ENGINE_END*/');fs.writeFileSync(dst,t.slice(a,b));
