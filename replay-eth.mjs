import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw=fs.readFileSync(new URL('./worker-notify.js',import.meta.url),'utf8');
const lib=await import('data:text/javascript;base64,'+Buffer.from(raw+'\nexport {F,bars,momentum,planETH,outcomeETH};').toString('base64'));
const {F,bars,momentum,planETH,outcomeETH}=lib;
const b=bars(JSON.parse(fs.readFileSync(process.argv[2])));
let t,until=0,results=[],missed=0;
for(let i=99;i<b.length-1;i++){
 const a=b.slice(i-99,i+1),k=b[i];
 if(k.t-a[0].t!==99*F){if(t)missed++;t=null;continue}
 if(t){const r=outcomeETH(t,k);if(r){results.push(r);until=r.end+48*F;t=null}}
 if(t||k.t<until)continue;
 const z=momentum(a);
 if(!z)continue;
 assert.equal(planETH(z,z.ref+z.risk),undefined);
 t=planETH(z,b[i+1].o);
 if(t&&k.t>=Date.parse('2026-12-29T16:00Z'))console.log(new Date(k.t+F),t);
}
const cut=Date.parse('2026-12-29T16:00Z');
for(const a of [results.filter(x=>x.t<cut),results.filter(x=>x.t>=cut)])console.log(new Date(b[0].t),new Date(b.at(-1).t),missed,a.length,a.filter(x=>x.net>0).length,a.reduce((s,x)=>s+x.net,0),a.slice(-1));