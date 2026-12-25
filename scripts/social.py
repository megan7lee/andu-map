"""Publicly indexed leads, with no raw posts, usernames or private-group access."""
import datetime as dt
import json,re,time,os
from email.utils import parsedate_to_datetime
from urllib.parse import urlencode,urlsplit
from urllib.request import urlopen, Request, build_opener, HTTPRedirectHandler
from xml.etree import ElementTree as ET
import judicial,update as u,watch

HOSTS={'facebook.com':'Facebook','threads.com':'Threads'}
TOPICS='殺人 命案 兇殺 殺害 刺死 割喉 槍擊 刺傷 砍人 強盜 搶劫 竊盜 詐騙 詐欺 性侵 強制性交 酒駕 毒駕 撞死 肇逃 過失致死 縱火 傷害 貪污 收賄 毒品 洗錢 擄人 殺人未遂 持刀 砍傷 性騷擾 家暴 恐嚇 擄人勒贖 偷竊 肇事逃逸 虐童 凌虐 隨機攻擊 侵占'.split()
EXCLUDE='抽獎|代購|演唱會|劇透|影評|追劇|小說|上映|去世週年|電影|防詐宣導|投資群組|博彩|加入LINE|加賴|緬甸|柬埔寨|泰國|東京|美國|香港|大阪|韓國|馬來西亞|英國|新加坡'
SIGNAL='警方|報案|警察|分局|偵辦|追查|警局|移送|檢警|通報|逮捕|破獲|查獲|檢方|地檢|法院|地院|判刑|起訴|羈押|定讞|更審|宣判|嫌犯|命案|撞死|砍死|身亡|遇害|受害者|現行犯|警員|員警|逮人|嫌疑人|提告|受理|被捕|送醫|遭刺|失血|當場死亡|依法送辦|重傷|刺死|致死|遭砍|被害人'
# District suffixes disambiguate most locations. A shared name is never
# used to pick a city. Retain national leads when a single city is unclear.
DISTRICT={}
for town in u.towns:
    if len(town[3:])>=3:
        DISTRICT.setdefault(town[3:],set()).add(town[:3])
PLACES=re.compile('|'.join(sorted(DISTRICT,key=len,reverse=True)))
def place(text):
    found={c for c in u.cities if c in text or (c[:2] not in ('新竹','嘉義') and c[:2] in text)}
    districts=PLACES.findall(text)
    if not found:
        for name in districts:
            if len(DISTRICT[name])==1:found.update(DISTRICT[name])
    if len(found)==1:return next(iter(found))
    if found or districts or re.search('臺灣|全臺|新竹|嘉義|北捷|中捷|高捷|馬祖|警政署|地檢署|新臺幣|臺鐵|國道公路警察',text):return ''
    return None

def collect(host,query,period='when:2d'):
    q='site:'+host+' '+(query if isinstance(query,str) else '('+' OR '.join(query)+')')+' '+period
    url='https://news.google.com/rss/search?'+urlencode({'q':q,'hl':'zh-TW','gl':'TW','ceid':'TW:zh-Hant'})
    with urlopen(url,timeout=22) as res:raw=res.read(3500000)
    if b'<!ENTITY' in raw:raise ValueError('unsupported XML')
    raw=re.sub(rb'[\x00-\x08\x0b-\x0c\x0e-\x1f]',b'',raw)
    doc=ET.fromstring(raw)
    if doc.find('channel') is None:raise ValueError('empty index')
    rows=[]
    for item in doc.findall('./channel/item'):
        provider=item.find('source')
        if provider is None:continue
        if urlsplit(provider.attrib.get('url','')).hostname not in (host,'www.'+host):continue
        url=item.findtext('link','')
        if not url.startswith('https://news.google.com/rss/articles/'):continue
        try:day=parsedate_to_datetime(item.findtext('pubDate')).astimezone(judicial.TW).date()
        except (ValueError,TypeError):continue
        row=public_row(item.findtext('title',''),day,HOSTS[host],url)
        if row:rows.append(row)
    return rows

def public_row(text,day,platform,url):
    text=text.replace('台','臺')
    if not re.search(SIGNAL,text) or re.search(EXCLUDE,text,re.I):return None
    tags=[word for word in TOPICS if word in text]
    if not tags:return None
    city=place(text)
    if city is None:return None
    if day>judicial.now().date():return None
    return [str(day),city,' · '.join(tags[:4]),platform,url,watch.signal(text)]

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

THREADS_SEARCH='https://graph.threads.com/v1.0/keyword_search'
FB_BASE='https://graph.facebook.com/v27.0/'
# Overview queries and targeted lookups have different recall on public indexes.
GROUPS=['殺人 命案 割喉 縱火 性侵 槍擊 砍人 持刀','酒駕 毒駕 過失致死 撞死 肇逃 肇事逃逸',
        '詐騙 竊盜 強盜 毒品 詐欺 傷害','恐嚇 家暴 擄人 虐童 貪污 性騷擾']
THREADS_TITLES='命案 警方 殺人 砍人 槍擊 酒駕 毒駕 詐騙 性侵 撞死 起訴 地檢署 竊盜 割喉 肇逃 縱火 虐童 判刑'.split()
class Partial(Exception):
    pass

def allowed(platform,url):
    if platform not in HOSTS.values():return False
    if url.startswith('https://news.google.com/rss/articles/'):return True
    try:
        parsed=urlsplit(url)
        if parsed.scheme!='https' or parsed.query or parsed.fragment or parsed.username or parsed.port:return False
    except ValueError:return False
    if platform=='Threads':
        return parsed.hostname in ('threads.com','www.threads.com','www.threads.net','threads.net') and bool(re.fullmatch(r'/@[\w.]+/post/[\w-]+/?',parsed.path))
    return parsed.hostname in ('facebook.com','www.facebook.com') and bool(re.fullmatch(r'/[\w.]+/posts/[\w-]+/?',parsed.path))

def api_rows(platform,token,endpoint,params,stop):
    # Never follow arbitrary redirects or paging URLs containing credentials.
    opener=build_opener(NoRedirect)
    for i in range(5):
        if time.monotonic()>=stop:raise Partial()
        req=Request(endpoint+'?'+urlencode(params),headers={'Authorization':'Bearer '+token})
        with opener.open(req,timeout=16) as resp:result=json.load(resp)
        if not isinstance(result.get('data'),list) or 'error' in result:raise Partial()
        for post in result['data']:
            url=post.get('permalink') or post.get('permalink_url') or ''
            if not url or url.startswith('https://news.google.com/'):continue
            url=url.split('?',1)[0].split('#',1)[0]
            if not allowed(platform,url):continue
            raw=post.get('timestamp') or post.get('created_time')
            if not raw:continue
            try:day=dt.datetime.fromisoformat(raw.replace('Z','+00:00')).astimezone(judicial.TW).date()
            except ValueError:continue
            row=public_row(post.get('text') or post.get('message') or '',day,platform,url)
            if row:yield row
        paging=result.get('paging',{})
        if not paging.get('next'):return
        after=paging.get('cursors',{}).get('after')
        if not after or after==params.get('after') or i==4:raise Partial()
        params['after']=after
        time.sleep(1)

def queries(platform,since):
    if platform=='Threads':
        token=os.environ.get('THREADS_ACCESS_TOKEN')
        # Before review, keyword search can return only the owner's posts.
        if not token or os.environ.get('THREADS_PUBLIC_SEARCH_APPROVED')!='true':return
        for topic in TOPICS:
            yield token,THREADS_SEARCH,dict(q=topic,search_type='RECENT',search_mode='KEYWORD',
                fields='text,timestamp,permalink',since=since,limit=100)
    else:
        # Page-specific credentials, or a reviewed Page Public Content Access
        # token explicitly scoped by the operator to selected public Page IDs.
        pages=json.loads(os.environ.get('FACEBOOK_PAGE_TOKENS') or '{}')
        if not isinstance(pages,dict):raise ValueError('expected Page map')
        token=os.environ.get('FACEBOOK_PUBLIC_CONTENT_TOKEN')
        if token:
            for page in os.environ.get('FACEBOOK_PUBLIC_PAGE_IDS','').split(','):
                pages.setdefault(page.strip(),token)
        for page,token in pages.items():
            if not re.fullmatch(r'[0-9]+',page) or not isinstance(token,str) or not token:raise ValueError('invalid Page')
            yield token,FB_BASE+page+'/posts',dict(fields='message,created_time,permalink_url',since=since,limit=100)

def direct(platform,status):
    status['api']='off'
    if platform=='Threads' and os.environ.get('THREADS_ACCESS_TOKEN'):status['api']='review'
    stop=time.monotonic()+240
    since=int((judicial.now()-dt.timedelta(days=2)).timestamp())
    errors=completed=0
    try:
        for token,endpoint,params in queries(platform,since):
            if time.monotonic()>=stop:
                errors+=1
                break
            try:
                yield from api_rows(platform,token,endpoint,params,stop)
                completed+=1
            except Exception as exc:
                errors+=1
                if getattr(exc,'code',0)==429 or (platform=='Threads' and not isinstance(exc,Partial) and errors>=2):break
            time.sleep(1)
    except Exception:
        errors+=1
    if errors:status['api']='partial' if completed else 'unavailable'
    elif completed:status['api']='ok'
    if completed:status['apiChecked']=judicial.stamp()

def index_jobs(host,first):
    for terms in GROUPS:yield terms.split(),'when:7d' if first else 'when:2d'
    if host=='threads.com':
        for word in THREADS_TITLES:yield 'intitle:'+word,'when:30d' if first else 'when:7d'
        for word in ('殺人','命案','酒駕','毒駕','詐騙','撞死'):yield ['"'+word+'"'],'when:30d'

def merge(*sources):
    cutoff=str(judicial.now().date()-dt.timedelta(days=29))
    by_url={}
    status={}
    for source in sources:
        for label,info in source.get('sources',{}).items():
            if info.get('attempt',info.get('checked',''))>=status.get(label,{}).get('attempt',status.get(label,{}).get('checked','')):
                status[label]=info.copy()
        for row in source.get('items',[]):
            if row[3]=='Threads' and not row[4].startswith('https://news.google.com/rss/articles/'):continue
            if cutoff<=row[0]<=str(judicial.now().date()) and allowed(row[3],row[4]):
                by_url[row[4].split('?')[0]]=row
    items=sorted(by_url.values(),key=lambda x:(x[0],x[3],x[4]),reverse=True)
    return dict(items=items,sources=status)

def refresh(first=False):
    previous=u.read('social.json',{'items':[],'sources':{}})
    error=False
    for host,label in HOSTS.items():
        status=previous['sources'].setdefault(label,{})
        failures=0
        stop=time.monotonic()+160
        for terms,period in index_jobs(host,first):
            if time.monotonic()>=stop:
                failures+=1
                break
            try:
                previous['items'].extend(collect(host,terms,period))
            except Exception as exc:
                print(label,'index',type(exc).__name__,getattr(exc,'code',''),flush=True)
                failures+=1
                if failures>=3 or getattr(exc,'code',0) in (429,403):break
            time.sleep(2)
        status.update(error=bool(failures),attempt=judicial.stamp())
        if not failures:status['checked']=status['attempt']
        # This public consumer site is outside the business-use scope of
        # threads_keyword_search. Keep its API test client out of publication.
        if label=='Facebook':
            previous['items'].extend(direct(label,status))
        else:
            status['api']='off'
        if failures or status['api'] in ('partial','unavailable'):error=True
    u.save('social.json',merge(previous))
    if error:raise Partial('one or more social feeds incomplete')
