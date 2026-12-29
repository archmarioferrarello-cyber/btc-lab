# BTC Session Lab 2

Monitor Telegram BTC/USD Coinbase. Solo simulazione, nessun accesso al conto di trading. Il progetto web in index.html conserva il simulatore storico v1. L'autotrader resta disattivato.

## Uso

- /status mostra ultima chiusura 15m, VWAP UTC, livelli asiatici, estremi di ieri, volume relativo, delta degli scambi recenti ed eventuale simulazione aperta.
- /stats riporta i risultati cumulativi v2. La domenica dalle 12 UTC arriva il riepilogo. La statistica in R somma i risultati normalizzati per la distanza ingresso-stop. Non misura il rendimento di un conto.
- Preavvisi al massimo ogni quattro ore. Compressione delle ultime quattro barre entro 1,6 range medi vicino a un estremo asiatico, volume almeno 2,5 volte la mediana o squilibrio di scambi con delta assoluto almeno 45% del volume e dimensione significativa. Un preavviso non anticipa necessariamente un movimento.
- I dati del flusso coprono al massimo 500 esecuzioni degli ultimi 120 secondi. Il lato maker sell conta come acquisto aggressivo. I campioni sono distanziati di cinque minuti, quindi discontinui. Ordini pendenti e cancellazioni restano fuori. Riferimento [Coinbase trades](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-trades).

## Strategia sperimentale

Range Asia 00–08 UTC. Dopo le 08 UTC serve un attraversamento confermato in chiusura di 0,1–1 range medi oltre il livello. Il range medio è la media dei 20 true range precedenti. Candela nella direzione del breakout, chiusura nel 30% esterno, ampiezza massima di 2,5 range, lato coerente del VWAP giornaliero e volume almeno 1,4 volte la mediana delle precedenti 32 barre. Il controllo live richiede anche delta concorde e ultimo scambio entro 0,2R dalla chiusura nei primi tre minuti.

Stop a distanza pari al massimo tra 1,5 range medi e distanza dal livello più 0,75 range. Costo ipotizzato 0,10% andata e ritorno, massimo 0,20R. Uscita a 1,6R o dopo otto ore. 1R è un livello informativo. Una simulazione alla volta, due ore di pausa dopo la chiusura. Si usa il prezzo di chiusura teorico anche se il messaggio arriva dopo. Esiti sulle barre chiuse successive, stop prioritario se la barra tocca entrambi i livelli.

## Verifica su candele

Eseguire con Node 20+ `node replay.mjs candles.json`. File JSON con righe Coinbase [timestamp secondi, minimo, massimo, apertura, chiusura, volume]. Usare barre concluse. Lo script controlla segno del delta, dati incompleti, ambiguità intrabar e calcola risultati e drawdown. Manca lo storico degli scambi campionati in tempo reale, quindi il replay valuta solo il filtro a candele.

Campione 19 giugno 02:00 – 29 dicembre 09:45 UTC 2026, 18.553 candele. Sette barre mancanti, 194 finestre escluse. 32 segnali, 12 target, 15 stop, 5 scadenze. Risultato lordo +3,91R, netto −0,73R, drawdown massimo 7,79R. Al costo 0,05% il netto sarebbe +1,59R, allo 0,15% −3,05R. Nel 30% finale del periodo 15 segnali per +5,10R. Nessun vantaggio stabile dimostrato.

## Cloudflare

Worker btc-lab-alert, modulo worker-notify.js. Cron UTC `1,6,11,16,21,26,31,36,41,46,51,56 * * * *`. Variabili TELEGRAM_CHAT_ID e TELEGRAM_BOT_TOKEN (segreto), namespace BTC_STATE. La chiave lab2 conserva lo stato e fino a 1000 esiti. Il log v1 resta separato. La route /tg accetta POST autenticati dal webhook. La root non esegue controlli. Il deploy Cloudflare è separato dai commit GitHub.
