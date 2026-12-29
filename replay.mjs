// Node 20+ · node replay.mjs candles.json (Coinbase rows in seconds)
import fs from 'node:fs';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('./worker-notify.js',import.meta.url),'utf8');
const lib=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {flow,bars,inspect,settle,M};').toString('base64'));
const {flow,bars,inspect,settle,M}=lib;
const n=Date.now();
assert.equal(flow(Array(20).fill({time:new Date(n),side:'sell',size:'1'}),n).delta,20);
assert.equal(flow(Array(20).fill({time:new Date(n),side:'buy',size:'1'}),n).delta,-20);
assert.equal(flow([],n),null);
assert.equal(settle({t:0,d:1,stop:95,target:108,entry:100,risk:5},[{t:M,l:94,h:109,o:100}]).reason,'stop');
assert.equal(settle({t:0,d:-1,stop:105,target:92,entry:100,risk:5},[{t:M,l:91,h:102,o:100}]).reason,'target');
const data=bars(JSON.parse(fs.readFileSync(process.argv[2])));
const sample=data.slice(0,195);
assert.throws(()=>inspect(sample.filter((_,i)=>i!==80)));
let log=[],open,until=0,skip=0,missing=0;
for(let i=195;i<data.length;i++){
 const b=data.slice(i-194,i+1),k=b.at(-1);
 if(k.t-b[0].t!==194*M){if(open)missing++;open=null;skip++;continue}
 if(open){
  const res=settle(open,b);
  if(res){log.push(res);open=null;until=res.end+8*M}
  continue;
 }
 if(k.t>=until)open=inspect(b).trade;
}
console.log({skip,missing,unresolved:!!open});
for(const subset of [log,log.filter(x=>x.t>=data[Math.floor(data.length*.7)].t)]){
 let peak=0,dd=0,net=0;
 for(const x of subset){net+=x.net;peak=Math.max(net,peak);dd=Math.max(dd,peak-net)}
 console.log({count:subset.length,stops:subset.filter(x=>x.reason==='stop').length,targets:subset.filter(x=>x.reason==='target').length,net,dd});
}
