# BTC Session Lab 2

Monitor Telegram BTC/USD Coinbase. Solo simulazione, nessun accesso al conto di trading. Il progetto web in index.html conserva il simulatore storico v1. L'autotrader resta disattivato.

## Laboratorio v3 · 29 dicembre 2026

Il comando /lab3 mostra una simulazione separata sul perpetual BTC-USDT di OKX. V2 resta su Coinbase e continua a gestire i messaggi automatici. Nessun ordine viene inviato. V3 registra le simulazioni in lab3 senza mandare avvisi di ingresso. Le statistiche live partono da zero.

Ogni cinque minuti il Worker legge le ultime barre chiuse OKX e i volumi taker dello stesso contratto. Cerca un falso superamento dei livelli 00–08 UTC nei 45 minuti precedenti la conferma di 15 minuti. Richiede rientro, retest, volume sopra la media, inversione del delta cumulato, conferma a cinque minuti e confronto con le medie mobili di una e quattro ore. Il primo ingresso possibile è alle 09:05 UTC. Esclude un rischio inferiore allo 0,4% o pari o superiore al 2,5%, e uno scostamento dal segnale pari o superiore a 0,25R. L'ingresso simulato usa l'apertura della barra cinque minuti dopo la conferma. Stop oltre l'estremo, obiettivo 1,6R, scadenza otto ore, pausa due ore. In caso di ambiguità prevale lo stop. Le interruzioni possono far perdere opportunità.

Book dei primi 100 livelli per lato, variazione a 15 minuti dell'open interest aggregato BTC e campione di liquidazioni OKX sono dati di contesto. Possono mancare. Il conteggio delle liquidazioni è parziale. Il campione storico Binance con OI crescente e book entro ±1% concorde ha prodotto 0 successi su 8 nel periodo 2024–26, con dati disponibili per 46 dei 47 candidati. Nessun filtro aggiuntivo è stato promosso in produzione. Le liquidazioni non sono state ricostruite nel replay.

### Risultati

Simulazione BTCUSDT perpetual Binance, 1 gennaio 2022 – 28 dicembre 2026 UTC, 525.024 barre. Costi ipotizzati 0,10% andata e ritorno, funding escluso. V2 è un confronto adattato con segno del delta della barra di cinque minuti appena chiusa, ingresso ritardato e uscite su barre di cinque minuti. Non replica il campione di esecuzioni Coinbase. I risultati storici non misurano il rendimento live OKX.

| Modello | Positivi | Target | Stop | Scadenze | Netto | Drawdown massimo | Netto con costi 0,15% |
|---|---:|---:|---:|---:|---:|---:|---:|
| V2 adattata | 62/150 | 52 | 81 | 17 | −13,65R | 20,59R | −24,56R |
| V3 | 34/92 | 25 | 53 | 14 | −21,49R | 22,93R | −27,76R |

V3 ha chiuso il 2024–26 a −1,70R e il controllo separato 2022–23 a −19,79R. Nessuna evidenza di un vantaggio economico stabile. La prova tecnica OKX di 1.439 barre non ha prodotto ingressi.

### Riproduzione

Python 3 con requests e Node 22 o successivo. Eseguire nella directory del repository. Lo script scarica gli archivi pubblici di Binance e conserva gli ZIP. Il test confronta il calcolo in sequenza del Worker con un secondo ciclo di valutazione in batch sugli stessi segnali.

```sh
python hist3.py older
python hist3.py
python -c "import json;json.dump(json.load(open('older.json'))+json.load(open('futures.json')),open('five.json','w'))"
node validate.mjs five.json
node validate.mjs older.json
node validate.mjs futures.json
```

## Uso

- /status mostra ultima chiusura 15m, VWAP UTC, livelli asiatici, estremi di ieri, volume relativo, delta degli scambi recenti ed eventuale simulazione aperta.
- /stats riporta i risultati cumulativi v2. La statistica in R somma i risultati normalizzati per la distanza ingresso-stop. Non misura il rendimento di un conto.
- Solo i nuovi ingressi simulati BTC generano messaggi automatici. Esiti, avvisi tecnici e riepiloghi restano silenziosi.
- /eth mostra il laboratorio ETH/USD Coinbase. Ogni 5 minuti studia il superamento degli estremi delle 48 barre precedenti con volume e direzione della candela 4h corrente. Registra solo simulazioni, senza notifiche. Le quotazioni tardive o distanti oltre 0,2R vengono scartate. Il replay usa l'apertura della barra seguente, senza ricostruire il book. Eseguire node replay-eth.mjs con il percorso di un JSON di candele Coinbase 5m in ordine cronologico.
- I dati del flusso coprono al massimo 500 esecuzioni degli ultimi 120 secondi. Il lato maker sell conta come acquisto aggressivo. I campioni sono distanziati di cinque minuti, quindi discontinui. Ordini pendenti e cancellazioni restano fuori. Riferimento [Coinbase trades](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-trades).

## Strategia sperimentale

Range Asia 00–08 UTC. Dopo le 08 UTC serve un attraversamento confermato in chiusura di 0,1–1 range medi oltre il livello. Il range medio è la media dei 20 true range precedenti. Candela nella direzione del breakout, chiusura nel 30% esterno, ampiezza massima di 2,5 range, lato coerente del VWAP giornaliero e volume almeno 1,4 volte la mediana delle precedenti 32 barre. Il controllo live richiede anche delta concorde e ultimo scambio entro 0,2R dalla chiusura nei primi tre minuti.

Stop a distanza pari al massimo tra 1,5 range medi e distanza dal livello più 0,75 range. Costo ipotizzato 0,10% andata e ritorno, massimo 0,20R. Uscita a 1,6R o dopo otto ore. 1R è un livello informativo. Una simulazione alla volta, due ore di pausa dopo la chiusura. Si usa il prezzo di chiusura teorico anche se il messaggio arriva dopo. Esiti sulle barre chiuse successive, stop prioritario se la barra tocca entrambi i livelli.

## Verifica su candele

Eseguire con Node 20+ `node replay.mjs candles.json`. File JSON con righe Coinbase [timestamp secondi, minimo, massimo, apertura, chiusura, volume]. Usare barre concluse. Lo script controlla segno del delta, dati incompleti, ambiguità intrabar e calcola risultati e drawdown. Manca lo storico degli scambi campionati in tempo reale, quindi il replay valuta solo il filtro a candele.

Campione 19 giugno 02:00 – 29 dicembre 09:45 UTC 2026, 18.553 candele. Sette barre mancanti, 194 finestre escluse. 32 segnali, 12 target, 15 stop, 5 scadenze. Risultato lordo +3,91R, netto −0,73R, drawdown massimo 7,79R. Al costo 0,05% il netto sarebbe +1,59R, allo 0,15% −3,05R. Nel 30% finale del periodo 15 segnali per +5,10R. Nessun vantaggio stabile dimostrato.

## Cloudflare

Worker btc-lab-alert, modulo worker-notify.js. Cron UTC `1,6,11,16,21,26,31,36,41,46,51,56 * * * *`. Variabili TELEGRAM_CHAT_ID e TELEGRAM_BOT_TOKEN (segreto), namespace BTC_STATE. La chiave lab2 conserva lo stato e fino a 1000 esiti. Il log v1 resta separato. La route /tg accetta POST autenticati dal webhook. La root non esegue controlli. Il deploy Cloudflare è separato dai commit GitHub.
