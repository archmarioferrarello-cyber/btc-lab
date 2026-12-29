// BTC Session Lab 2 • BTC-USD Coinbase • paper only
const M=900000, DAY=96*M, fee=.001;
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const hi=a=>Math.max(...a.map(x=>x.h)), lo=a=>Math.min(...a.map(x=>x.l));
const bars=data=>data.map(([t,l,h,o,c,v])=>({t:t*1000,l,h,o,c,v})).sort((a,b)=>a.t-b.t);
function inspect(b){
 const k=b.at(-1),p=b.at(-2),day=Math.floor(k.t/DAY)*DAY;
 if(b.length<120||b.some((x,i)=>x.t%M||!(x.l>0&&x.l<=Math.min(x.c,x.o)&&x.h>=Math.max(x.c,x.o)&&x.v>=0&&Number.isFinite(x.h+x.v))||(i&&x.t-b[i-1].t!==M)))throw Error('Serie incompleta');
 const today=b.filter(x=>x.t>=day),asia=today.slice(0,32),H=hi(asia),L=lo(asia);
 const prev=b.filter(x=>x.t>=day-DAY&&x.t<day);
 const a=b.slice(-21,-1).reduce((s,x,i)=>s+Math.max(x.h,b.at(i-22).c)-Math.min(x.l,b.at(i-22).c),0)/20;
 const rv=k.v/median(b.slice(-33,-1).map(x=>x.v));
 const vw=today.reduce((s,x)=>s+x.v*(x.c+x.h+x.l)/3,0)/today.reduce((s,x)=>s+x.v,0);
 if(!(a>0&&isFinite(rv+vw)))throw Error('Volume non valido');
 const ready=asia.length===32, gap=Math.min(Math.abs(k.c-H),Math.abs(k.c-L));
 const tight=hi(b.slice(-4))-lo(b.slice(-4))<1.6*a;
 const note=ready&&gap<.5*a&&tight?'Compressione vicino al range Asia':rv>=2.5?'Picco di volume 15m':null;
 const out={k,H,L,ready,rv,vw,a,note,yH:hi(prev),yL:lo(prev)};
 if(today.length<=32||rv<1.4||k.h-k.l>2.5*a)return out;
 for(const d of [1,-1]){
  const level=d===1?H:L;
  if(d*(p.c-level)>0||d*(k.c-level)<.1*a||d*(k.c-level)>a||d*(k.c-vw)<=0||d*(k.c-k.o)<=0)continue;
  if((d===1?k.h-k.c:k.c-k.l)>.3*(k.h-k.l))continue;
  const risk=Math.max(1.5*a,d*(k.c-level)+.75*a);
  if(risk<5*fee*k.c)continue;
  out.trade={t:k.t,d,entry:k.c,stop:k.c-d*risk,target:k.c+d*1.6*risk,risk};
 }
 return out;
}
function settle(t,b){
 for(const x of b){
  if(x.t<=t.t)continue;
  const stop=t.d===1?x.l<=t.stop:x.h>=t.stop;
  const tp=t.d===1?x.h>=t.target:x.l<=t.target;
  if(stop||tp||x.t>=t.t+32*M){
   const gross=stop?Math.min(-1,t.d*(x.o-t.entry)/t.risk):tp?1.6:t.d*(x.c-t.entry)/t.risk;
   return {t:t.t,end:x.t,reason:stop?'stop':tp?'target':'tempo',net:gross-fee*t.entry/t.risk};
  }
 }
}
async function sendTelegram(token, chatId, text) {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error("Telegram HTTP " + r.status + ": " + (await r.text()).slice(0, 200));
}
async function tgSecret(env) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("btclab:" + env.TELEGRAM_BOT_TOKEN));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

const key='lab2',fmt=x=>Math.round(x).toLocaleString('en-US');
const read=async e=>await e.BTC_STATE.get(key,'json')||{log:[]};
const send=(e,msg)=>sendTelegram(e.TELEGRAM_BOT_TOKEN,e.TELEGRAM_CHAT_ID,msg);
async function get(path){
 const r=await fetch('https://api.exchange.coinbase.com/products/BTC-USD/'+path,{headers:{'User-Agent':'BTCSessionLab/2.0'},signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('Coinbase '+r.status);
 return r.json();
}
function flow(rows,now){
 const a=rows.filter(x=>now-Date.parse(x.time)<=120000&&Date.parse(x.time)<=now&&['buy','sell'].includes(x.side)&&+x.size>0);
 if(a.length<20||now-Date.parse(a[0].time)>20000)return null;
 const sum=a.reduce((s,x)=>s+Number(x.size),0);
 const delta=a.reduce((s,x)=>s+(x.side==='sell'?1:-1)*x.size,0);
 const sec=Math.max(1,Math.round((Date.parse(a[0].time)-Date.parse(a.at(-1).time))/1000));
 return {delta,sum,sec,n:a.length,px:+a[0].price};
}
async function scan(simple=false){
 const now=Date.now(),end=Math.floor(now/M)*M;
 const [raw,trades]=await Promise.all([get(simple?'candles?granularity=900':'candles?granularity=900&start='+new Date(end-196*M).toISOString()+'&end='+new Date(end).toISOString()),get('trades?limit=500').catch(()=>[])]);
 const b=bars(raw).filter(x=>x.t<end).slice(-195);
 if(b.length!==195||b.at(-1).t!==end-M)throw Error('Dati in ritardo');
 const q=inspect(b),f=flow(trades,Date.now());
 const pressure=f&&Math.abs(f.delta/f.sum)>=.45&&Math.abs(f.delta)>=Math.max(1,median(b.slice(-33,-1).map(x=>x.v))*f.sec/900*1.5);
 const line=f?'Δ aggressori '+(f.delta>0?'+':'')+f.delta.toFixed(2)+' BTC su '+f.sum.toFixed(2)+' BTC · '+f.n+' scambi / '+f.sec+'s':'Flusso non disponibile';
 const text='BTC/USD · Coinbase · '+new Date(end).toISOString().slice(11,16)+' UTC\nChiusura 15m '+fmt(q.k.c)+' · VWAP '+fmt(q.vw)+'\nAsia 00–08 UTC '+(q.ready?'':'(in corso) ')+fmt(q.L)+' – '+fmt(q.H)+'\nIeri '+fmt(q.yL)+' – '+fmt(q.yH)+'\nVolume '+q.rv.toFixed(2)+'× mediana 8h '+(q.rv<.7?'· basso':q.rv>=1.4?'· alto':'· normale')+'\n'+line;
 return {q,f,pressure,text,b};
}
function details(t){return (t.d>0?'LONG':'SHORT')+' · riferimento '+fmt(t.entry)+'\nStop '+fmt(t.stop)+' · 1R '+fmt(t.entry+t.d*t.risk)+' · target '+fmt(t.target)+' (1,6R)\nScadenza 8h · costi ipotizzati 0,10% A/R'}
function stats(s){
 const a=s.log;
 return 'BTC Lab 2 · simulazione\n'+a.length+' chiusi · '+a.filter(x=>x.reason==='stop').length+' stop · '+a.filter(x=>x.reason==='target').length+' target · '+a.filter(x=>x.reason==='tempo').length+' scaduti\nNetto stimato '+a.reduce((z,x)=>z+x.net,0).toFixed(2)+'R';
}
async function run(e){
 const s=await read(e),now=Date.now();
 let data;
 try{
   try{data=await scan()}catch(first){
    s.retry=String(first.message).slice(0,90);
    data=await scan(true);
   }
 }catch(err){
  s.failure=String(err.message).slice(0,90);
  s.attempt=now;
  if(now-(s.error||0)>6*3600000){
   await send(e,'⚠️ BTC Lab · dati Coinbase incompleti o in ritardo. Segnali sospesi fino al ripristino.');
   s.error=now;
  }
  await e.BTC_STATE.put(key,JSON.stringify(s));
  throw err;
 }
 const {q,f,pressure,text,b}=data,k=q.k,t=q.trade;
 const msg=[];
 if(!s.started||s.error){
  const r=await fetch('https://api.telegram.org/bot'+e.TELEGRAM_BOT_TOKEN+'/getWebhookInfo');
  const hook=(await r.json()).result?.url;
  if(hook!=='https://btc-lab-alert.archmarioferrarello.workers.dev/tg'){
   const setup=await fetch('https://api.telegram.org/bot'+e.TELEGRAM_BOT_TOKEN+'/setWebhook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://btc-lab-alert.archmarioferrarello.workers.dev/tg',secret_token:await tgSecret(e),allowed_updates:['message']})});
   if(!setup.ok)throw Error('Webhook');
  }
  msg.push((s.started?'Dati ripristinati':'🟢 BTC Lab 2 attivo · solo simulazione\nControlli ogni 5 min · /status · /stats')+'\n'+text);
  s.started=now;delete s.error;delete s.failure;
 }
 if(s.open){
  const result=settle(s.open,b);
  if(s.open.t<b[0].t){msg.push('Dati mancanti · simulazione annullata');delete s.open}
  else if(result){
   s.log.push(result);s.log=s.log.slice(-1000);delete s.open;s.until=result.end+8*M;
   msg.push('Esito simulato · '+result.reason+' · '+result.net.toFixed(2)+'R netto stimato');
  }
 }
 if(!s.open&&s.last!==k.t&&k.t>=(s.until||0)&&t&&now-k.t-M<180000&&f&&f.delta*t.d>0&&Math.abs(f.px-t.entry)<.2*t.risk){
  s.open=t;msg.push('🧪 Breakout Asia · SIMULAZIONE\n'+details(t)+'\n'+text);
 }
 const warning=q.note||(pressure?'Squilibrio scambi · '+(f.delta>0?'acquisti':'vendite'):null);
 if(!s.open&&!msg.length&&warning&&now-(s.warn||0)>4*3600000){
  msg.push('👀 '+warning+' · nessun ingresso\n'+text);s.warn=now;
 }
 const d=new Date(now);
 if(d.getUTCDay()===0&&d.getUTCHours()>=12&&now-(s.week||0)>6*DAY){msg.push(stats(s));s.week=now}
 s.last=k.t;s.checked=now;s.flow=!!f;
 if(msg.length){await send(e,msg.join('\n\n'));s.sent=now}
 await e.BTC_STATE.put(key,JSON.stringify(s));
}
export default {
 async scheduled(event,e,ctx){ctx.waitUntil(run(e))},
 async fetch(req,e){
  if(new URL(req.url).pathname!=='/tg'||req.method!=='POST')return new Response('BTC Lab 2');
  if(req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==await tgSecret(e))return new Response('Denied',{status:403});
  const m=(await req.json()).message;
  if(m&&String(m.chat.id)===String(e.TELEGRAM_CHAT_ID)){
   const s=await read(e),cmd=m.text?.split(/[@ ]/)[0];
   if(cmd==='/status'||cmd==='/start')await send(e,await scan().then(x=>x.text+'\n'+(s.open?'Simulazione '+details(s.open):'Nessuna simulazione aperta')).catch(()=>'Dati non disponibili'));
   if(cmd==='/stats'||cmd==='/riepilogo')await send(e,stats(s));
  }
  return new Response('ok');
 }
};
