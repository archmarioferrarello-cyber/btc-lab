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
  s.error=now;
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
  s.started=now;delete s.error;delete s.failure;
 }
 if(s.open){
  const result=settle(s.open,b);
  if(s.open.t<b[0].t){s.gap=now;delete s.open}
  else if(result){
   s.log.push(result);s.log=s.log.slice(-1000);delete s.open;s.until=result.end+8*M;
  }
 }
 if(!s.open&&s.last!==k.t&&k.t>=(s.until||0)&&t&&now-k.t-M<180000&&f&&f.delta*t.d>0&&Math.abs(f.px-t.entry)<.2*t.risk){
  s.open=t;msg.push('🧪 Breakout Asia · SIMULAZIONE\n'+details(t)+'\n'+text);
 }
 s.last=k.t;s.checked=now;s.flow=!!f;
 if(msg.length){await send(e,msg.join('\n\n'));s.sent=now}
 await e.BTC_STATE.put(key,JSON.stringify(s));
}

// V3 shadow strategy. Closed five-minute BTCUSDT perpetual bars.
const F=300000;
function setup3(b){
 const end=b.at(-1)[0]+F;
 if(end%(3*F)||end%DAY<8*3600000+12*F||b.length<288||end-b.at(-288)[0]!==288*F)return;
 const day=end-end%DAY,asia=b.filter(x=>x[0]>=day&&x[0]<day+96*F);
 if(asia.length!==96)return;
 const high=a=>Math.max(...a.map(x=>x[2])),low=a=>Math.min(...a.map(x=>x[3]));
 const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
 const delta=a=>sum(a,x=>2*x[6]-x[5]);
 const H=high(asia),L=low(asia),k=b.at(-1),price=k[4],recent=b.slice(-3);
 const avg=sum(b.slice(-51,-3),x=>x[2]-x[3])/48;
 const rv=sum(recent,x=>x[5])/sum(b.slice(-51,-3),x=>x[5])*16;
 const h1=sum(b.slice(-12),x=>x[4])/12,h4=sum(b.slice(-48),x=>x[4])/48;
 if(!(avg>0&&rv>=1&&isFinite(rv)))return;
 for(const d of [1,-1]){
  const level=d===1?L:H,extreme=d===1?low:high;
  const prior=b.slice(-12,-3),swept=extreme(prior);
  if(d*(swept-level)>=-.1*avg||d*(b.at(-4)[4]-level)<=0)continue;
  if(d*(extreme(recent)-level)>.6*avg||d*(extreme(recent)-swept)<0)continue;
  if(d*(price-level)<.25*avg||d*(price-level)>2.5*avg||d*(k[4]-k[1])<=0)continue;
  if(d*(price-h1)<0&&d*(h1-h4)<0)continue;
  const cvd=delta(recent);
  if(d*cvd<=0||d*delta([k])<=0||d*delta(prior)>=0)continue;
  const stop=swept-d*.5*avg;
  return {end,d,stop,price,level,rv,cvd,H,L};
 }
}
function enter3(z,entry){
 const risk=z.d*(entry-z.stop);
 if(!(risk>=.004*entry&&risk<.025*entry&&Math.abs(entry-z.price)<.25*risk))return;
 return {...z,t:z.end+F,entry,risk,target:entry+z.d*1.6*risk};
}
function exit3(t,x){
 if(x[0]<t.t)return;
 const stop=t.d>0?x[3]<=t.stop:x[2]>=t.stop,tp=t.d>0?x[2]>=t.target:x[3]<=t.target;
 if(!stop&&!tp&&x[0]<t.t+95*F)return;
 const gross=stop?Math.min(-1,t.d*(x[1]-t.entry)/t.risk):tp?1.6:t.d*(x[4]-t.entry)/t.risk;
 return {t:t.t,end:x[0],reason:stop?'stop':tp?'target':'tempo',net:gross-fee*t.entry/t.risk};
}

async function ok3(path){
 const r=await fetch('https://www.okx.com/api/v5/'+path,{headers:{'User-Agent':'BTCSessionLab/3.0'},signal:AbortSignal.timeout(9000)});
 if(!r.ok){
  const err=Error(path.split('?')[0]+' HTTP '+r.status);
  if(r.status===429){
   const h=r.headers.get('Retry-After');
   err.delay=Math.max(65000,Number(h)*1000||Date.parse(h||'')-Date.now()||0);
  }
  throw err;
 }
 const a=await r.json();if(a.code!=='0'||!a.data?.length)throw Error('OKX '+a.code);
 return a.data;
}
async function scan3(){
 const inst='BTC-USDT-SWAP';
 const pause=()=>new Promise(r=>setTimeout(r,1400));
 const bars=await 
 ok3('market/history-candles?instId='+inst+'&bar=5m&limit=300');await pause();
 const flows=await ok3('rubik/stat/taker-volume-contract?instId='+inst+'&period=5m');await pause();
 const book=await ok3('market/books?instId='+inst+'&sz=100').catch(()=>[]);await pause();
 const oi=await ok3('rubik/stat/contracts/open-interest-volume?ccy=BTC&period=5m').catch(()=>[]);await pause();
 const liq=await ok3('public/liquidation-orders?instType=SWAP&uly=BTC-USDT&state=filled&limit=100').catch(()=>[]);
 const now=Date.now(),end=Math.floor(now/F)*F;
 const buy=new Map(flows.map(x=>[+x[0],+x[2]]));
 const b=bars.filter(x=>x[8]==='1'&&+x[0]<end).reverse().slice(-288).map(x=>[+x[0],...x.slice(1,6).map(Number),buy.get(+x[0])]);
 if(b.length!==288||b.some((x,i)=>x[0]!==end-(288-i)*F||!x.slice(1,6).every(Number.isFinite)||x[3]<=0||x[2]<Math.max(x[1],x[4])||x[3]>Math.min(x[1],x[4])||x[5]<0))throw Error('Candele OKX incomplete');
 const complete=b.slice(-12).every(x=>x[6]>=0&&x[6]<=x[5]*1.001);
 const snapshot={at:now,complete,price:b.at(-1)[4]};
 if(complete)snapshot.delta=b.slice(-3).reduce((s,x)=>s+2*x[6]-x[5],0);
 if(book[0]&&Math.abs(now-Number(book[0].ts))<60000){
 const vol=a=>a.reduce((s,x)=>s+Number(x[1]),0),bid=vol(book[0].bids),ask=vol(book[0].asks);
 if(bid+ask>0)snapshot.book=(bid-ask)/(bid+ask);
 }
 const series=oi.filter(x=>+x[0]<=end-F).sort((a,b)=>b[0]-a[0]);
 if(+series[0]?.[0]===end-F&&+series[3]?.[0]===end-4*F&&+series[3][1]>0)snapshot.oi=series[0][1]/series[3][1]-1;
 const forced=liq.find(x=>x.instId===inst)?.details;
 if(forced)snapshot.liq=forced.filter(x=>+x.ts>=now-15*60000&&+x.ts<=now).length;
 return {b,end,snapshot,z:complete?setup3(b):null};
}
function summary3(s){
 const a=s.log||[],p=s.snapshot,percent=x=>Number.isFinite(x)?(100*x).toFixed(2)+'%':'n.d.';
 const title='BTC Lab 3 · osservazione OKX perpetual\n'+a.filter(x=>x.net>0).length+'/'+a.length+' positivi · '+a.reduce((v,x)=>v+x.net,0).toFixed(2)+'R';
 if(!p||s.failure||Date.now()-p.at>12*60000)return title+'\nDati non aggiornati · ingressi sospesi';
 return title+'\n'+new Date(p.at).toISOString().slice(11,16)+' UTC · '+fmt(p.price)+' USDT\nDelta 15m (contratti) '+(p.complete?fmt(p.delta):'n.d.')+'\nBook 100 livelli '+percent(p.book)+' · OI BTC aggregato 15m '+percent(p.oi)+'\nLiquidazioni 15m (campione fino a 100) '+(p.liq??'n.d.')+'\n'+(s.open?'Simulazione in corso':s.pending?'Retest in verifica':'In osservazione');
}
function advance3(s,{b,end,snapshot,z}){
 if(s.last>=end)return;
 if(s.open){
 if(s.open.t<b[0][0]){delete s.open;s.gaps=(s.gaps||0)+1}
 else for(const x of b){
  const r=exit3(s.open,x);
  if(r){s.log.push({...r,signal:s.open});s.log=s.log.slice(-300);s.until=r.end+24*F;delete s.open;break}
 }
 }
 if(s.pending){
 const o=b.find(x=>x[0]===s.pending.end+F);
 if(o&&end===s.pending.end+2*F){
 const t=enter3(s.pending,o[1]);
 if(t){
 const r=exit3(t,o);
 if(r){s.log.push({...r,signal:t});s.until=r.end+24*F}
 else s.open=t;
 }
 }
 if(end>=s.pending.end+2*F)delete s.pending;
 }
 if(!s.open&&!s.pending&&z&&end+F>=(s.until||0)&&snapshot.at<end+F)s.pending={...z,context:snapshot};
 s.last=end;s.snapshot=snapshot;
}
async function shadow3(e,event){
 const s=await e.BTC_STATE.get('lab3','json')||{log:[]};
 try{
  let data;
  if(event?.cron)await new Promise(r=>setTimeout(r,17000));
  try{data=await scan3()}catch(err){
   if(!event?.cron||!err.delay||err.delay>120000)throw err;
   await new Promise(r=>setTimeout(r,err.delay));
   data=await scan3();
  }
  advance3(s,data);delete s.failure;delete s.attempt;
 }
 catch(err){s.failure=err.message.slice(0,90);s.attempt=Date.now()}
 await e.BTC_STATE.put('lab3',JSON.stringify(s));
}


// ETH/USD Coinbase. Paper only, never send a late breakout.
const ETHKEY='ethMomentum1';
function momentum(b){
 const k=b.at(-1),p=b.at(-2),w=b.slice(-49,-1);
 if(w.length!==48||k.t-w[0].t!==48*F)return;
 const start=Math.floor(k.t/(48*F))*48*F;
 const first=b.find(x=>x.t===start);
 const med=median(w.map(x=>x.v)),avg=w.reduce((s,x)=>s+x.h-x.l,0)/48;
 if(!first||!(med>0&&avg>0&&k.h>k.l)||k.v<3*med||p.v<med)return;
 for(const d of [1,-1]){
  const level=d===1?hi(w):lo(w);
  if(d*(k.c-level)<=0||d*(k.c-first.o)<.006*first.o||d*(p.c-p.o)<=0||d*(k.c-k.o)<=0)continue;
  if((d===1?k.h-k.c:k.c-k.l)>.25*(k.h-k.l))continue;
  const stop=(d===1?k.l:k.h)-d*.2*avg,risk=d*(k.c-stop);
  if(risk<k.c*.005||risk>k.c*.015)continue;
  return {d,level,stop,risk,ref:k.c,t:k.t,rv:k.v/med};
 }
}
function planETH(z,entry){
 if(!z||!Number.isFinite(entry)||Math.abs(entry-z.ref)>.2*z.risk||z.d*(entry-z.level)<=0)return;
 const risk=z.d*(entry-z.stop);
 return {...z,entry,risk,target:entry+1.6*z.d*risk};
}
function outcomeETH(t,k){
 if(k.t<=t.t)return;
 const sl=t.d>0?k.l<=t.stop:k.h>=t.stop,tp=t.d>0?k.h>=t.target:k.l<=t.target;
 if(!sl&&!tp&&k.t<t.t+48*F)return;
 const gross=sl?Math.min(-1,t.d*(k.o-t.entry)/t.risk):tp?1.6:t.d*(k.c-t.entry)/t.risk;
 return {t:t.t,end:k.t,reason:sl?'stop':tp?'target':'tempo',net:gross-fee*t.entry/t.risk};
}
async function ethGet(path){
 const r=await fetch('https://api.exchange.coinbase.com/products/ETH-USD/'+path,{headers:{'User-Agent':'SessionLab/2.1'},signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('ETH HTTP '+r.status);
 return r.json();
}
const priceETH=x=>x.toFixed(2);
function ethText(t){
 return 'ETH/USD · Coinbase · SIMULAZIONE '+(t.d===1?'LONG':'SHORT')+'\nIngresso '+priceETH(t.entry)+' · stop '+priceETH(t.stop)+' · target '+priceETH(t.target)+'\nRottura 4h '+priceETH(t.level)+' · volume 5m '+t.rv.toFixed(1)+'× · durata max 4h';
}
async function runETH(e){
 const s=await e.BTC_STATE.get(ETHKEY,'json')||{log:[]};
 const end=Math.floor(Date.now()/F)*F;
 try{
  const b=bars(await ethGet('candles?granularity=300')).filter(x=>x.t<end).slice(-100);
  if(b.length!==100||b.some((x,i)=>x.t!==end-(100-i)*F||!(x.l>0&&x.h>=Math.max(x.o,x.c)&&x.l<=Math.min(x.o,x.c)&&x.v>=0)))throw Error('ETH dati incompleti');
  const k=b.at(-1);
  if(s.open){
   if(s.open.t<b[0].t){delete s.open;s.gap=end}
   else for(const x of b){
    const res=outcomeETH(s.open,x);
    if(res){s.log.push(res);s.log=s.log.slice(-500);s.until=res.end+48*F;delete s.open;break}
   }
  }
  s.checked=Date.now();s.price=k.c;delete s.failure;
  const z=momentum(b);
  if(!s.open&&z&&k.t>=(s.until||0)&&s.last!==k.t&&Date.now()-end<120000){
   const q=await ethGet('ticker'),age=Date.now()-Date.parse(q.time),t=planETH(z,+(z.d>0?q.ask:q.bid));
   if(t&&age>=0&&age<20000&&Date.now()-end<120000){
    s.last=k.t;s.open=t;
    s.detected=Date.now();
   }
  }
  s.last=k.t;
 }catch(err){s.failure=String(err.message).slice(0,80)}
 await e.BTC_STATE.put(ETHKEY,JSON.stringify(s));
}
async function ethStatus(e){
 const s=await e.BTC_STATE.get(ETHKEY,'json');
 if(!s||s.failure||Date.now()-s.checked>600000)return 'ETH/USD · dati non aggiornati';
 return 'Osservazione silenziosa · '+(s.open?ethText(s.open):'ETH/USD · '+priceETH(s.price)+' · nessuna simulazione aperta')+'\n'+s.log.length+' chiuse · '+s.log.reduce((n,x)=>n+x.net,0).toFixed(2)+'R';
}

export default {
 async scheduled(event,e,ctx){ctx.waitUntil(run(e));ctx.waitUntil(runETH(e));ctx.waitUntil(shadow3(e,event))},
 async fetch(req,e){
  if(new URL(req.url).pathname!=='/tg'||req.method!=='POST')return new Response('BTC Lab 2');
  if(req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==await tgSecret(e))return new Response('Denied',{status:403});
  const m=(await req.json()).message;
  if(m&&String(m.chat.id)===String(e.TELEGRAM_CHAT_ID)){
   const s=await read(e),cmd=m.text?.split(/[@ ]/)[0];
   if(cmd==='/eth')await send(e,await ethStatus(e));
   if(cmd==='/lab3')await send(e,summary3(await e.BTC_STATE.get('lab3','json')||{}));
   if(cmd==='/status'||cmd==='/start')await send(e,await scan().then(x=>x.text+'\n/eth · ETH/USD · /lab3 · osservazione OKX\n'+(s.open?'Simulazione '+details(s.open):'Nessuna simulazione aperta')).catch(()=>'Dati non disponibili'));
   if(cmd==='/stats'||cmd==='/riepilogo')await send(e,stats(s));
  }
  return new Response('ok');
 }
};
