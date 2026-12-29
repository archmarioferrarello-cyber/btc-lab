import worker from './worker-notify.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const rows=JSON.parse(fs.readFileSync(process.argv[2]||'full.json')).slice(-195);
const end=(rows.at(-1)[0]+900)*1000;
Date.now=()=>end+60000;
let sent=0,db=null;
const env={TELEGRAM_CHAT_ID:'test',TELEGRAM_BOT_TOKEN:'test',BTC_STATE:{get:async()=>JSON.parse(db),put:async(k,v)=>db=v}};
global.fetch=async url=>{
 if(url.includes('candles'))return Response.json(rows);
 if(url.includes('trades'))return Response.json([]);
 if(url.includes('getWebhookInfo'))return Response.json({result:{url:'https://btc-lab-alert.archmarioferrarello.workers.dev/tg'}});
 if(url.includes('sendMessage')){sent++;return Response.json({ok:true})}
 throw Error('unhandled');
};
const ctx={waitUntil:p=>ctx.p=p};
await worker.scheduled({},env,ctx);await ctx.p;
await worker.scheduled({},env,ctx);await ctx.p;
const initial=sent; assert.ok(initial>=1);
assert.equal(JSON.parse(db).flow,false);
assert.equal((await worker.fetch(new Request('https://example.org/tg',{method:'POST'}),env)).status,403);
const secret=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('btclab:test'))).toString('hex').slice(0,40);
for(const cmd of ['/status','/stats']){
 const req=new Request('https://example.org/tg',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':secret},body:JSON.stringify({message:{chat:{id:'test'},text:cmd}})});
 assert.equal((await worker.fetch(req,env)).status,200)
}
assert.equal(sent,initial+2);
console.log('Smoke tests OK');
