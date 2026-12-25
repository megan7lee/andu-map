"""Read only the court's own docket links. Never join people by name."""
from datetime import date,timedelta
from pathlib import Path
import json,re,time,html,hashlib
from urllib.parse import parse_qs,urlsplit,quote,urlencode
from urllib.request import urlopen
import judicial
import update as u

COURTS=json.loads((u.ROOT/'assets/courts.json').read_text())
CATALOG=json.loads((u.ROOT/'assets/cases.json').read_text())
VALID=re.compile(r'([A-Z]{3})M,(\d{1,3}),([\u3400-\u9fffA-Za-z0-9（）()]{1,24}),(\d{1,8}),(\d{8}),(\d{1,3})')
ROOT='https://judgment.judicial.gov.tw/'
def jid(url):
    code=parse_qs(urlsplit(url).query).get('id',[''])[0]
    if not VALID.fullmatch(code) or code[:3] not in COURTS:return ''
    return code
def key(code):return ','.join(code.split(',')[:4])
def link(code):return ROOT+'FJUD/data.aspx?'+urlencode({'ty':'JD','id':code})
def day(code):
    d=code.split(',')[4]
    return d[:4]+'-'+d[4:6]+'-'+d[6:]
def history(code):
    assert VALID.fullmatch(code)
    fields=code.split(',')
    param='`'.join(fields[:4]+[','.join(fields[1:])])
    with urlopen(ROOT+'controls/GetJudHistory.ashx?jid='+quote(param,safe=''),timeout=14) as resp:
        data=json.loads(resp.read(800000).decode('utf-8-sig'))
    if 'list' not in data or not isinstance(data['list'],list):raise ValueError('history format')
    ids=[];pending=False
    for row in data['list']:
        other=jid(row.get('href') or '')
        if row.get('red')==1 and '最高法院' in row['desc']:pending=True
        if other and '判決' in row['desc']:ids.append(other)
    return {'ids':sorted(set(ids),key=day),'pending':pending,'checked':judicial.stamp()}
def outcome(code):
    # Retain only a short allowlisted procedural outcome. Do not store the judgment text.
    with urlopen(link(code),timeout=15) as response:page=response.read(4500000).decode('utf-8-sig')
    match=re.search('<!--\\s*主文：\\[(.*?)\\]\\s*-->',page,re.S)
    if not match:return ''
    main=re.sub(r'\s+','',html.unescape(match.group(1)))
    if '發回' in main:return '發回更審'
    if re.fullmatch(r'上訴駁回[。.]?',main):return '上訴駁回'
    if '原判決撤銷' in main:return '撤銷原判'
    return ''
def seed(rows):
    for entry in rows:
        code=jid(entry['link'])
        if not code or '刑事判決' not in entry['name'] or not valid(code):continue
        if not entry['title'] or len(entry['title'])>48 or '附帶' in entry['title'] or '附民' in entry['title']:continue
        if '少年' in entry['name'] or re.search('少訴|少上|少重|少連|少交',code):continue
        yield code,entry['title']

COURT_CODES={name.replace(' ',''):code+'M' for code,name in COURTS.items()}
def press_page(num):
    url=f'https://www.judicial.gov.tw/tw/lp-1888-1-{num}-60.html'
    with urlopen(url,timeout=18) as res:page=res.read(1800000).decode('utf-8-sig')
    if 'data-title="張貼日"' not in page:raise ValueError('press index missing')
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>',page,re.S):
        href=re.search('href="(/tw/cp-1888-[a-z0-9-]+.html)"',tr)
        cells=[judicial.clean(s).replace(' ','').replace('台灣','臺灣') for s in re.findall(r'<td[^>]*>(.*?)</td>',tr,re.S)]
        if not href or len(cells)!=4:continue
        _,title,dt,source=cells
        court=COURT_CODES.get(source)
        if not court or '少年' in source or re.search('少年|民事|家事|行政訴訟|智慧財產|附帶民',title):continue
        # Require a precise docket and a criminal-specific word or subject.
        m=re.search(r'(\d{2,3})年度([\u4e00-\u9fff（）()]{1,10})字第(\d+)號',title)
        if not m:continue
        year,word,no=m.groups()
        if not re.search('上訴|上重|上易|簡上|重訴|國審|交訴|侵訴|金訴|刑事|殺人|強盜|被告|毒品|公共危險|貪污|詐欺|性侵|致死|強制性交|酒駕|毒駕',title):continue
        if re.search('聲|羈|抗|交裁|少|附民|保|偵|執',word):continue
        if not re.search('訴|易|台上|更|簡|金|侵|矚',word):continue
        yy,mm,dd=map(int,dt.split('-'))
        k=','.join([court,year,word,no])
        yield k,[date(yy+1911,mm,dd).isoformat(),'https://www.judicial.gov.tw'+href[1]]
def resolve(k):
    court,year,word,num=k.split(',')
    results=judicial.search({'court':court[:3],'year':year,'word':word,'num':num})
    return {code:title for code,title in seed(results['items']) if key(code)==k}

# Manually verified court references for editorial case files, never party-name matching.
ANCHORS={
 'KSDM,114,重訴,1':'lingya', 'PCDM,114,國審交重訴,1':'tucheng',
 'TCDM,114,金訴,4454':'fengyuan','PCDM,114,訴,397':'privacy',
 'SLDM,113,侵訴,14':'case-9','TPDM,113,矚易,1':'case-10',
}
EXTRA={
 'PCDM,114,國審交重訴,1':['2026-02-11','https://www.judicial.gov.tw/tw/cp-2369-1495296-0e363-5.html'],
 'TCDM,114,金訴,4454':['2026-05-20','https://www.judicial.gov.tw/tw/cp-1888-1548708-b1a88-1.html'],
 'SLDM,113,侵訴,14':['2025-05-13','https://www.judicial.gov.tw/tw/cp-1888-1322239-24afc-1.html'],
}
def empty():
    return dict(seeds={},checks={},press={},work={},queried={})
def valid(code):
    return (VALID.fullmatch(code) and code[:3] in COURTS and code[:3]!='KSY'
            and not re.search('少|附|再審|非常|聲|抗|裁|執|國賠',code.split(',')[2]))
def digest(k):return 'doc-'+hashlib.sha256(k.encode()).hexdigest()[:16]
def stage(code):
    court,y,word,no,dt,seq=code.split(',')
    if court=='TPSM':return '最高法院'
    if '更' in word:return '更審'
    if '上' in word:return '二審'
    if court[2]=='D':return '一審'
    return '法院'
def caption(code):
    c,y,w,n,*_=code.split(',')
    return COURTS[c[:3]].replace(' ','')+' '+y+' 年度'+w+'字第 '+n+' 號'
def press_add(db,k,row):
    items=db['press'].setdefault(k,[])
    if row not in items:items.append(row)
def groups(db):
    # Union only by exact criminal docket or by explicit FJUD history membership.
    seeds={c:v for c,v in db['seeds'].items() if valid(c) and '附帶' not in v and '附民' not in v}
    parent={}
    def root(x):
        parent.setdefault(x,x)
        while parent[x]!=x:
            parent[x]=parent[parent[x]]
            x=parent[x]
        return x
    docs=set(seeds)
    for code in seeds:root(key(code))
    for code,h in db['checks'].items():
        if not valid(code) or not any(key(code)==key(x) for x in h['ids']):continue
        for other in h['ids']:
            if not valid(other):continue
            docs.add(other)
            a,b=root(key(code)),root(key(other))
            if a!=b:parent[b]=a
    clusters={}
    for code in docs:clusters.setdefault(root(key(code)),[]).append(code)
    for codes in clusters.values():
        codes.sort(key=lambda c:(day(c),c.startswith('TPSM'),c))
        if not any(c in seeds for c in codes):continue
        keys=sorted({key(code) for code in codes})
        links={ANCHORS[k] for k in keys if k in ANCHORS}
        if len(links)>1:raise ValueError('conflicting exact anchors')
        name=next((seeds[c] for c in reversed(codes) if c in seeds))
        names=[digest(k) for k in keys]
        ident=next(iter(links),digest(key(codes[0])))
        latest=codes[-1]
        checks=[db['checks'][c] for c in codes if c in db['checks']]
        check=max(checks,key=lambda h:h['checked'],default={})
        observed=[h for h in checks if h['ids'] and max(h['ids'],key=day)==latest and h.get('outcome')]
        result=max(observed,key=lambda h:h['checked'],default={}).get('outcome','')
        pending=check.get('pending',False)
        final=(latest.startswith('TPSM,') and ',台上,' in latest and result=='上訴駁回'
               and not pending and len({key(c) for c in codes if day(c)==day(latest)})==1)
        status='final' if final else 'open' if pending else 'check'
        step='該上訴確定' if final else '最高法院審理中' if pending else '撤銷發回' if result=='發回更審' else stage(latest)+'已判決'
        press=sorted([r for k in keys for r in db['press'].get(k,[])])
        yield dict(id=ident,aliases=[n for n in names if n!=ident],title=name,
            codes=codes,stage=step,state=status,press=press,outcome=result,checked=check.get('checked',''))
def snapshot(db):
    items=sorted(groups(db),key=lambda x:x['id'])
    return dict(items=items,checked=db.get('checked',''),errors=db.get('errors',0),
                pressChecked=db.get('pressChecked',''),coverage=sorted(set(day(c)[:4] for c in db['seeds'])))
def save(db):
    u.save('registry.json',db)
    u.save('chains.json',snapshot(db))
def merge(current,base):
    for c,v in base['seeds'].items():current['seeds'].setdefault(c,v)
    for c,v in base['checks'].items():
        if v['checked']>current['checks'].get(c,{}).get('checked',''):current['checks'][c]=v
    for k,items in base['press'].items():
        for row in items:press_add(current,k,row)
    for k,v in base['queried'].items():current['queried'].setdefault(k,v)
    if base.get('checked','')>current.get('checked',''):
        current['checked']=base['checked']
        current['errors']=base.get('errors',0)
        current['work'].update(base['work'])
        current['pressChecked']=max(base.get('pressChecked',''),current.get('pressChecked',''))
    for k,v in base['work'].items():current['work'].setdefault(k,v)
    return current

def update_history(db,code):
    h=history(code)
    if h['ids']:
        latest=max(h['ids'],key=day)
        if latest.startswith('TPSM,') and ',台上,' in latest:
            time.sleep(0.65)
            h['outcome']=outcome(latest)
    db['checks'][code]=h

def refresh(budget=950):
    db=u.read('registry.json',empty())
    state=db['work']
    today=judicial.now().date()
    started=time.monotonic()
    failures=0
    tasks=0
    def attempt(fn):
        nonlocal failures,tasks
        try:
            ans=fn()
            tasks+=1
            return ans
        except Exception as exc:
            failures+=1
            print('::warning::Tracking feed '+type(exc).__name__,flush=True)
            if getattr(exc,'code',0) in (429,403):
                save(db)
                raise
            return None
        finally:time.sleep(1.15)
    # Always fold the independent daily court searches into this index.
    for p in [u.read('recent.json'),*u.read('decisions.json').values()]:
        db['seeds'].update(seed(p['items']))
    for page in [1,state.get('press',2)]:
        items=attempt(lambda:list(press_page(page)))
        if items is None:continue
        for k,row in items:press_add(db,k,row)
        if page==1:db['pressChecked']=judicial.stamp()
        else:state['press']=page+1 if page<185 else 2
    # Today's general criminal dockets + daily rolling search for older judgments.
    recent=attempt(lambda:judicial.search({'start':str(today-timedelta(days=6)),'end':str(today),'page':2}))
    if recent:db['seeds'].update(seed(recent['items']))
    # All criminal categories and all courts; do not stop at the first page.
    for _ in range(6):
        if failures>=4:break
        year=state.get('year',2000)
        args=dict(start=str(year)+'-01-01',end=str(year)+'-12-31',page=state.get('page',1))
        if year<2000:args['court']='TPS'
        page=attempt(lambda:judicial.search(args))
        if page is None:
            # Save the failed position and move on to the next cohort tomorrow.
            state.setdefault('pages',{})[str(year)]=args['page']
            state['year']=year+1 if year<today.year else 1950
            state['page']=state['pages'].get(str(state['year']),1)
            state['block']=0
            break
        db['seeds'].update(seed(page['items']))
        state['page']=args['page']+1
        if state.get('block',0)>=1 or state['page']>page['pages']:
            state.setdefault('pages',{})[str(year)]=state['page'] if state['page']<=page['pages'] else 1
            state['year']=year+1 if year<today.year else 1950
            state['page']=state['pages'].get(str(state['year']),1)
            state['block']=0
        else:state['block']=1
    known={key(c) for c in db['seeds']}
    todo=[k for k in db['press'] if k not in known and db['queried'].get(k,'')<str(today-timedelta(days=8))]
    todo.sort(key=lambda k:(db['queried'].get(k,''),-int(max(x[0] for x in db['press'][k]).replace('-',''))))
    for k in todo[:14]:
        if failures>=5:break
        result=attempt(lambda:resolve(k))
        if result is not None:
            db['queried'][k]=str(today)
            db['seeds'].update(result)
    # Recheck ongoing editorial cases first, then cycle through all unresolved dockets.
    editorial={r['id']:r for r in CATALOG}
    def priority(g):
        return (g['id'] not in editorial, not bool(g['press']), g['checked'], -int(day(g['codes'][-1]).replace('-','')))
    queue=sorted([g for g in groups(db) if g['state']!='final'
                  and editorial.get(g['id'],{}).get('state')!='final'
                  and g['checked'][:10]!=str(today)],key=priority)
    # Reserve a share for cases with no press coverage so they do not starve.
    spotlight=[g for g in queue if g['id'] in editorial]
    related=[g for g in queue if g['press'] and g['id'] not in editorial]
    others=[g for g in queue if not g['press'] and g['id'] not in editorial]
    queue=spotlight
    for n in range(max(len(related),(len(others)+2)//3)):
        queue.extend(related[n:n+1]+others[n*3:n*3+3])
    for n,g in enumerate(queue):
        if time.monotonic()-started>budget or failures>=7:break
        code=g['codes'][-1]
        attempt(lambda:update_history(db,code))
        if n%50==0:u.save('registry.json',db)
    if tasks:db['checked']=judicial.stamp()
    db['errors']=failures
    save(db)
    print('History refresh',tasks,'requests ok,',failures,'failed,',len(db['seeds']),'seeds',flush=True)
    if failures or not tasks:raise ValueError('partial history refresh')
