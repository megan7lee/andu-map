"""Low-volume, user-initiated searches against the public Judicial Yuan form."""
import html, re, time, threading, datetime as dt
from urllib.request import build_opener, HTTPCookieProcessor
from urllib.parse import urlencode, urlsplit, parse_qs

BASE='https://judgment.judicial.gov.tw/FJUD/'
TW=dt.timezone(dt.timedelta(hours=8))
def now(): return dt.datetime.now(TW)
def stamp(): return now().strftime('%Y-%m-%d %H:%M')
def clean(s): return ' '.join(html.unescape(re.sub('<[^>]*>', '', s)).split())
class ServiceError(Exception): pass
lock=threading.Lock()
tokens={}
last=0

def get(op,path,params=None):
    req=op.open(BASE+path, None if params is None else urlencode(params).encode(),timeout=42)
    with req: return req.read(4_000_000).decode('utf-8-sig')

def fields(params):
    form=dict(jud_court=params.get('court',''),jud_sys='M',whosub='1')
    if not re.fullmatch('[A-Z]{3}|',form['jud_court']): raise ValueError('法院代碼有誤')
    for name,key,n in [('kw','jud_kw',128),('title','jud_title',32),('main','jud_jmain',32),('word','jud_case',16),('year','jud_year',3),('num','jud_no',5)]:
        s=params.get(name,'').strip()
        if len(s)>n or (s and name in ('year','num') and not s.isdecimal()):
            raise ValueError('請檢查查詢欄位長度與案號格式')
        if s: form[key]=s
    if form.get('jud_no'): form['jud_no_end']=form['jud_no']
    for name,i in [('start','1'),('end','2')]:
        if params.get(name):
            day=dt.date.fromisoformat(params[name])
            if not 1950<=day.year<=now().year: raise ValueError('請輸入 1950 年至今年的裁判日期')
            form['dy'+i],form['dm'+i],form['dd'+i]=str(day.year-1911),day.strftime('%m'),day.strftime('%d')
    if params.get('end') and params.get('start','')>params['end']: raise ValueError('起日須早於或等於迄日')
    if len(form)==3 and not form['jud_court']:raise ValueError('請輸入案由、關鍵字、法院或日期')
    return form

def start_query(op,form):
    page='Default_AD.aspx'
    s=get(op,page)
    d={k:html.unescape(v) for k,v in re.findall('<input type="hidden" name="([^"]+)" [^>]*?value="([^"]*)"',s)}
    if '__VIEWSTATE' not in d:raise ServiceError('司法院目前未提供查詢表單，請稍後再試。')
    d.update(form)
    d['ctl00$cp_content$btnQry']='送出查詢'
    result=get(op,page,d)
    if re.search('class="badge">0</span>',result) and 'err=Q003' in result:return None
    m=re.search('<iframe src="(qryresultlst.aspx[^"]+)"',result)
    if not m:raise ServiceError('司法院未回傳清單，請縮小條件、檢查搜尋字詞或稍後重試。')
    token=parse_qs(urlsplit(html.unescape(m[1])).query).get('q',[''])[0]
    if not re.fullmatch('[a-fA-F0-9]{32}',token):raise ServiceError('司法院查詢格式已改變。')
    return token

def parse_page(s,page):
    m=re.search(r'共\s*([\d,]+)\s*筆.*?現在第\s*(\d+)\s*/\s*(\d+)\s*頁',s)
    if m:
        total,current,pages=[int(x.replace(',','')) for x in m.groups()]
    elif page==1 and 0<s.count('id="hlTitle"')<=20 and 'id="hlNext"' not in s:
        total,current,pages=s.count('id="hlTitle"'),1,1
    else:raise ServiceError('查詢已逾時或官方沒有回傳頁面。')
    if page!=current:raise ServiceError('頁碼超出官方回傳範圍。')
    items=[]
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>',s,re.S|re.I):
        if 'id="hlTitle"' not in row:continue
        cells=re.findall(r'<td\b[^>]*>(.*?)</td>',row,re.S|re.I)
        if len(cells)<4:raise ServiceError('裁判書欄位已變動。')
        a=re.search(r'<a\b([^>]*)>(.*?)</a>',cells[1],re.S)
        href=re.search('href="(data.aspx[^"]+)"',a[1])
        link=''
        if href:
            jid=parse_qs(urlsplit(html.unescape(href[1])).query).get('id',[''])[0]
            if jid:link=BASE+'data.aspx?'+urlencode(dict(ty='JD',id=jid))
        items.append(dict(name=clean(a[2]),date=clean(cells[2]),title=clean(cells[3]),link=link))
    if not items:raise ServiceError('無法解讀官方列表。')
    return dict(total=total,page=current,pages=pages,items=items,time=stamp())

def search(params):
    global last
    page=int(params.get('page',1))
    if not 1<=page<=1000000:raise ValueError('頁碼不正確')
    form=fields(params)
    sort='DB' if params.get('order')=='old' else 'DS'
    key=tuple(sorted(form.items()))
    if not lock.acquire(timeout=10):raise ServiceError('上一筆查詢尚在處理，請稍候。')
    try:
        time.sleep(max(0,1.2-(time.monotonic()-last)))
        last=time.monotonic()
        for k,(_,expiry) in list(tokens.items()):
            if expiry<last:tokens.pop(k)
        op=build_opener(HTTPCookieProcessor())
        token=tokens.get(key,(None,))[0] if page>1 else None
        for attempt in range(2):
            new=not token
            if new:
                token=start_query(op,form)
                if not token:return dict(total=0,page=1,pages=0,items=[],time=stamp())
                tokens[key]=(token,time.monotonic()+600)
            try:
                return parse_page(get(op,'qryresultlst.aspx?'+urlencode(dict(q=token,sort=sort,page=page,ty='JUDBOOK'))),page)
            except ServiceError:
                if new or attempt:raise
                token=None
    finally:lock.release()

def recent():
    today=now().date()
    params={'start':str(today-dt.timedelta(days=29)),'end':str(today)}
    return dict(search(params),params=params)
