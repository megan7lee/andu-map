"""Daily refresh. Store aggregate area counts and traffic metadata, never court text."""
from pathlib import Path
import csv,io,json,subprocess,re,datetime as dt,os,threading,time,collections,hashlib,urllib.request
import judicial,feeds
ROOT=Path(__file__).resolve().parents[1]/'site'
DATA=ROOT/'data'
DATA.mkdir(exist_ok=True)
towns=[a['properties']['name'] for a in json.loads((ROOT/'assets/towns.json').read_text())]
cities=sorted(set(t[:3] for t in towns))
names=towns+cities+['位置不明']
indexes={n:i for i,n in enumerate(names)}
types=['毒品','機車竊盜','住宅竊盜','汽車竊盜','強制性交','強盜','搶奪','組織犯罪防制條例']
def read(n,default=None):
    try:return json.loads((DATA/n).read_text(encoding='utf8'))
    except FileNotFoundError:return default
def save(n,d):
    f=DATA/(n+'.tmp')
    f.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    f.replace(DATA/n)
def url(item):
    u=item['resourceDownloadUrl']
    if not re.fullmatch(r'https://opdadm\.moi\.gov\.tw/api/v1/no-auth/resource/api/dataset/[0-9A-Fa-f-]+/resource/[0-9A-Fa-f-]+/download',u):raise ValueError('source changed')
    return u
def manifest(n):
    return json.loads(subprocess.check_output(['/usr/bin/curl','-fsS','--max-time','35','--retry','1','https://data.gov.tw/api/v2/rest/dataset/'+str(n)]))['result']
def download(item):
    with urllib.request.urlopen(url(item),timeout=40) as res:
        return res.read(25000000)
def rows(raw):
    return io.StringIO(raw.decode('utf-8-sig'),newline='')
def aggregate(raw,label):
    stats=collections.Counter()
    for row in csv.reader(rows(raw)):
        if len(row)<5 or not row[1].strip().isdigit():continue
        typ,y,md,c,t=(x.strip().replace('台','臺') for x in row[:5])
        area={'苗栗縣頭份鎮':'苗栗縣頭份市','彰化縣員林鎮':'彰化縣員林市'}.get(c+t,c+t)
        if area not in indexes:area=c if c in cities else '位置不明'
        if typ not in types or y!=label[:3]:raise ValueError('unexpected crime category/year')
        stats[indexes[area],types.index(typ)]+=1
    if not stats:raise ValueError('empty crime CSV')
    return [[a,b,n] for (a,b),n in sorted(stats.items())]
def crime(meta,folder=None):
    old=read('crime.json',{})
    data=old.get('quarters',{})
    keys=old.get('keys',{})
    changed=meta['modifiedDate']!=old.get('modified')
    for item in sorted(meta['distribution'],key=lambda i:i['resourceDescription']):
        label=item['resourceDescription'][:5]
        if not re.fullmatch(r'\d{3}(01|04|07|10)',label):raise ValueError('quarter')
        key=hashlib.sha256((url(item)+str(item.get('resourceAmount'))).encode()).hexdigest()[:16]
        if folder or label not in data or keys.get(label)!=key or (changed and label==max(data)):
            raw=(folder/(label+'.csv')).read_bytes() if folder else download(item)
            data[label]=aggregate(raw,label)
            keys[label]=key
    if len(data)<47 or len(meta['distribution'])<47:raise ValueError('incomplete catalogue')
    save('crime.json',dict(quarters=data,keys=keys,modified=meta['modifiedDate'],names=names,types=types,checked=judicial.stamp()))
def traffic_rows(raw):
    records=[]
    for x in csv.DictReader(rows(raw)):
        if x['當事者順位'].strip()!='1':continue
        day=x['發生日期'].strip()
        if not re.fullmatch('[0-9]{8}',day):raise ValueError('date')
        try:
            lng,lat=float(x['經度']),float(x['緯度'])
            if not (118<lng<123 and 21<lat<27):continue
        except (ValueError,TypeError):continue
        loc=x['發生地點'].strip().replace('台','臺')
        area=next((t for t in towns if loc.startswith(t)),loc[:3] if loc[:3] in cities else '位置不明')
        cause=x['肇因研判子類別名稱-主要'].strip()
        records.append([day,round(lat,5),round(lng,5),area,cause,x['事故類型及型態子類別名稱'].strip(),x['死亡受傷人數'].strip()])
    if not records:raise ValueError('empty A1 data')
    return records
def traffic(raw):
    new=traffic_rows(raw)
    years=set(r[0][:4] for r in new)
    prev=read('traffic.json',{}).get('items',[])
    if len(new)<.8*sum(r[0][:4] in years for r in prev):raise ValueError('partial file')
    save('traffic.json',dict(items=sorted([r for r in prev if r[0][:4] not in years]+new,reverse=True),checked=judicial.stamp()))
def latest():
    result=judicial.recent()
    if not result['total']:raise ValueError('recent data missing')
    save('recent.json',result)
def public_rows(batch):
    vocab='割喉 割頸 酒駕 毒駕 殺人 性侵 竊盜 詐騙 縱火 強盜 槍擊 傷害 傷人 砍人 刺傷 車禍 肇逃 捷運 校園 宣判 一審 二審 三審 逮捕 起訴 判刑 定讞 無罪 上訴 拘提 檢方 地院 立委 立院 調查'.split()
    for day,county,title,source,url in batch:
        tags=' · '.join(x for x in vocab if x in title)
        if tags:yield [day,county,tags,source,url]
def refresh_news():
    old=read('headlines.json',{}).get('items',[])
    batch=feeds.headlines('('+feeds.TERMS+') when:7d',cities)
    if not batch:raise ValueError('no matching reports')
    save('headlines.json',dict(items=feeds.merge(old,public_rows(batch)),checked=judicial.stamp()))
def refresh_youth():
    old=read('youth.json',{}).get('months',{})
    new=feeds.youth()
    if max(new)<max(old,default=''):raise ValueError('outdated statistics')
    old.update(new)
    save('youth.json',dict(months=old,checked=judicial.stamp()))
def task(name):
    if name=='youth':refresh_youth()
    if name=='news':refresh_news()
    if name=='crime':crime(manifest(14200))
    if name=='traffic':traffic(download(manifest(12818)['distribution'][0]))
    if name=='court':latest()
