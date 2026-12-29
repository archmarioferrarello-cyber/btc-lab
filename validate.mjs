import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw=fs.readFileSync(new URL('./worker-notify.js',import.meta.url),'utf8');
const lib=await import('data:text/javascript;base64,'+Buffer.from(raw+'\nexport {F,setup3,advance3,enter3,exit3,inspect,M,fee};').toString('base64'));
const {F,setup3,advance3,enter3,exit3,inspect,M,fee}=lib;
const a=JSON.parse(fs.readFileSync(process.argv[2]||'futures.json'));
assert.ok(a.every((x,i)=>!i||x[0]-a[i-1][0]===F));
const state={log:[]};
for(let i=287;i<a.length;i++){
 const b=a.slice(i-287,i+1),end=a[i][0]+F;
 const input={b,end,snapshot:{at:end+60000},z:setup3(b)};
 advance3(state,input);
 if(input.z)advance3(state,input);
}
const extra=fs.existsSync('actual3.json')?JSON.parse(fs.readFileSync('actual3.json')):{};
const series=[];
for(let i=2;i<a.length;i++){
 const x=a[i],y=a[i-1],z=a[i-2];
 if((x[0]+F)%M)continue;
 series.push({t:z[0],o:z[1],h:Math.max(x[2],y[2],z[2]),l:Math.min(x[3],y[3],z[3]),c:x[4],v:x[5]+y[5]+z[5],i});
}
const trades=[],base=[];
for(let j=95;j<series.length;j++){
 const i=series[j].i;
 if(!a[i+2]||a[i+2][0]-a[i-287][0]!==289*F)continue;
 const z=setup3(a.slice(i-287,i+1)),entry=a[i+2][1];
 if(z){const t=enter3(z,entry);if(t)trades.push({...t,i:i+2})}
 if(j<194||series[j].t-series[j-194].t!==194*M)continue;
 const t=inspect(series.slice(j-194,j+1)).trade;
 if(t&&t.d*(2*a[i][6]-a[i][5])>0&&Math.abs(entry-t.entry)<.2*t.risk)
 base.push({...t,entry,t:a[i+2][0],risk:Math.abs(t.stop-entry),i:i+2});
}
function simulate(list){
 let until=0,log=[];
 for(const t of list){
 if(t.t<until)continue;
 for(let j=t.i;j<Math.min(a.length,t.i+96);j++){
 if(a[j][0]!==t.t+(j-t.i)*F)throw Error('gap');
 const r=exit3(t,a[j]);
 if(r){if(list===base&&r.reason==='target')r.net+=Math.abs(t.target-t.entry)/t.risk-1.6;
 log.push({...r,year:new Date(t.t).getUTCFullYear(),cost:fee*t.entry/t.risk});until=r.end+24*F;break}
 }
 }
 if(list===trades)assert.deepEqual(state.log.map(r=>[r.t,r.net]),log.map(r=>[r.t,r.net]));
 for(const year of ['all',2024,2025,2026]){
 let n=0,w=0,tp=0,sl=0,net=0,peak=0,dd=0,cost=0;
 for(const x of log.filter(x=>year==='all'||x.year===year)){
 n++;w+=+(x.net>0);tp+=+(x.reason==='target');sl+=+(x.reason==='stop');net+=x.net;cost+=x.cost;peak=Math.max(peak,net);dd=Math.max(dd,peak-net);
 }
 if(n)console.log(year,{n,w,tp,sl,net:+net.toFixed(2),dd:+dd.toFixed(2),stress:+(net-.5*cost).toFixed(2)})
 }
}
console.log(a.length,new Date(a[0][0]),new Date(a.at(-1)[0]),'v2 proxy');simulate(base);
console.log('v3');simulate(trades);
if(process.argv[3]==="features"){
 const valid=trades.filter(x=>extra[x.end]?.every(Number.isFinite));
 console.log('coverage',valid.length,trades.length,'OI and book');simulate(valid.filter(x=>extra[x.end][0]>=0&&extra[x.end][1]*x.d>0));
}