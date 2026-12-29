import sys,requests,zipfile,io,concurrent.futures as cf,os,csv,time,json,datetime as dt
def download(path):
 name=path.split('/')[-1]+'.zip'
 if not os.path.exists(name):
  for j in range(3):
   try:
    r=requests.get('https://data.binance.vision/data/futures/um/'+path+'.zip',timeout=20)
    if r.ok:
     z=zipfile.ZipFile(io.BytesIO(r.content))
     open(name,'wb').write(r.content);break
   except:pass
  else: print('missing',path,flush=True);return []
 z=zipfile.ZipFile(name)
 return list(csv.reader(io.TextIOWrapper(z.open(z.namelist()[0]))))[1:]
def kl(date):
 p=('monthly' if len(date)==7 else 'daily')+'/klines/BTCUSDT/5m/BTCUSDT-5m-'+date
 return [[int(x[0]),*[float(x[j]) for j in (1,2,3,4,5,9)]] for x in download(p)]
if __name__=='__main__':
 dates=[f'{y}-{m:02}' for y in ([2022,2023] if 'older' in sys.argv else [2024,2025,2026]) for m in range(1,13) if (y,m)<(2026,12)]
 if 'older' not in sys.argv: dates += [f'2026-12-{i:02}' for i in range(1,29)]
 with cf.ThreadPoolExecutor(5) as pool: a=[x for page in pool.map(kl,dates) for x in page]
 assert len(a)==(210240 if 'older' in sys.argv else 314784), 'Incomplete archive'
 print(len(a),len([1 for x,y in zip(a,a[1:]) if y[0]!=x[0]+300000]))
 json.dump(a,open('older.json' if 'older' in sys.argv else 'futures.json','w'))

