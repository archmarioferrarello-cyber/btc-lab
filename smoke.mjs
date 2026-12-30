import worker from './worker-notify.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const rows=JSON.parse(fs.readFileSync(process.argv[2]||'full.json')).slice(-195);
rows.at(-1)[5]*=100;
const end=(rows.at(-1)[0]+900)*1000;
Date.now=()=>end+60000;
let sent=0,db={};
const env={TELEGRAM_CHAT_ID:'test',TELEGRAM_BOT_TOKEN:'test',BTC_STATE:{get:async k=>JSON.parse(db[k]||"null"),put:async(k,v)=>db[k]=v}};
global.fetch=async url=>{
 if(url.includes('okx.com'))return new Response('busy',{status:429});
 if(url.includes('candles'))return Response.json(rows);
 if(url.includes('trades'))return Response.json([]);
 if(url.includes('getWebhookInfo'))return Response.json({result:{url:'https://btc-lab-alert.archmarioferrarello.workers.dev/tg'}});
 if(url.includes('sendMessage')){sent++;return Response.json({ok:true})}
 throw Error('unhandled');
};
const pending=[];const ctx={waitUntil:p=>pending.push(p)};
await worker.scheduled({},env,ctx);await Promise.all(pending);
await worker.scheduled({},env,ctx);await Promise.all(pending);
const initial=sent; assert.equal(initial,0);assert.match(JSON.parse(db.lab3).failure,/429/);
assert.equal(JSON.parse(db.lab2).flow,false);
assert.equal((await worker.fetch(new Request('https://example.org/tg',{method:'POST'}),env)).status,403);
const secret=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('btclab:test'))).toString('hex').slice(0,40);
for(const cmd of ['/status','/stats','/lab3','/eth']){
 const req=new Request('https://example.org/tg',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':secret},body:JSON.stringify({message:{chat:{id:'test'},text:cmd}})});
 assert.equal((await worker.fetch(req,env)).status,200)
}
assert.equal(sent,initial+4);
console.log('Smoke tests OK');
