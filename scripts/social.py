"""Publicly indexed leads, with no raw posts, usernames or private-group access."""
import datetime as dt
import json,re,time,os
from email.utils import parsedate_to_datetime
from urllib.parse import urlencode,urlsplit
from urllib.request import urlopen, Request, build_opener, HTTPRedirectHandler
from xml.etree import ElementTree as ET
import judicial,update as u,watch

HOSTS={'facebook.com':'Facebook','threads.com':'Threads'}
TOPICS='殺人 命案 兇殺 殺害 刺死 割喉 槍擊 刺傷 砍人 強盜 搶劫 竊盜 詐騙 詐欺 性侵 強制性交 酒駕 毒駕 撞死 肇逃 過失致死 縱火 傷害 貪污 收賄 毒品 洗錢 擄人'.split()
EXCLUDE='抽獎|代購|演唱會|劇透|影評|追劇|小說|上映|去世週年|電影|防詐宣導|投資群組|博彩|加入LINE|加賴|緬甸|柬埔寨|泰國|東京|美國|香港|大阪|韓國|馬來西亞|英國|新加坡'
SIGNAL='警方|報案|警察|分局|偵辦|追查|警局|移送|檢警|通報|逮捕|破獲|查獲|檢方|地檢|法院|地院|判刑|起訴|羈押|定讞|更審|宣判|嫌犯|命案|撞死|砍死|身亡|遇害'
def collect(host,query,period='when:2d'):
    q='site:'+host+' ('+' OR '.join(query)+') '+period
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
    hits=[c for c in u.cities if c in text or (c[:2] not in ('新竹','嘉義') and c[:2] in text)]
    if not hits and not re.search('臺灣|全臺|新竹|嘉義|北捷|中捷|高捷|馬祖|警政署|臺北地檢|新臺幣',text):return None
    if day>judicial.now().date():return None
    return [str(day),hits[0] if len(hits)==1 else '',' · '.join(tags[:4]),platform,url,watch.signal(text)]

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def api_rows(platform,token,endpoint,params):
    # Send credentials only to the fixed API origin. Never log a URL, token or post.
    opener=build_opener(NoRedirect)
    for _ in range(3):
        req=Request(endpoint+'?'+urlencode(params),headers={'Authorization':'Bearer '+token})
        with opener.open(req,timeout=16) as resp:result=json.load(resp)
        for post in result.get('data',[]):
            url=post.get('permalink') or post.get('permalink_url') or ''
            if not allowed(platform,url):continue
            raw=post.get('timestamp') or post.get('created_time')
            if not raw:continue
            day=dt.datetime.fromisoformat(raw.replace('Z','+00:00')).astimezone(judicial.TW).date()
            row=public_row(post.get('text') or post.get('message') or '',day,platform,url)
            if row:yield row
        paging=result.get('paging',{})
        after=paging.get('cursors',{}).get('after')
        if not paging.get('next') or not after:break
        params['after']=after
        time.sleep(2)

def allowed(platform,url):
    if platform not in HOSTS.values():return False
    if url.startswith('https://news.google.com/rss/articles/'):return True
    parsed=urlsplit(url)
    if parsed.scheme!='https' or parsed.query or parsed.username or parsed.port:return False
    if platform=='Threads':
        return parsed.hostname in ('threads.com','www.threads.com','www.threads.net','threads.net') and '/post/' in parsed.path
    return parsed.hostname in ('facebook.com','www.facebook.com') and '/posts/' in parsed.path

def direct(platform):
    since=int((judicial.now()-dt.timedelta(days=2)).timestamp())
    if platform=='Threads':
        token=os.environ.get('THREADS_ACCESS_TOKEN')
        if not token:return
        for tag in ['殺人','酒駕','毒駕','詐騙','命案','竊盜','性侵']:
            yield from api_rows(platform,token,'https://graph.threads.net/v1.0/keyword_search',
                dict(q=tag,search_type='RECENT',fields='text,timestamp,permalink',since=since,limit=50))
            time.sleep(2)
    elif os.environ.get('FACEBOOK_PAGE_TOKENS'):
        for page,token in json.loads(os.environ['FACEBOOK_PAGE_TOKENS']).items():
            if not re.fullmatch(r'[0-9]+',page):raise ValueError('page id')
            yield from api_rows(platform,token,'https://graph.facebook.com/v24.0/'+page+'/posts',
                dict(fields='message,created_time,permalink_url',since=since,limit=50))
            time.sleep(2)

def refresh(first=False):
    previous=u.read('social.json',{'items':[],'sources':{}})
    by_url={x[4].split('?')[0]:x for x in previous['items']}
    error=False
    for host,label in HOSTS.items():
        partial=False
        for terms in (['殺人','命案','割喉','縱火','性侵','槍擊','砍人'],['酒駕','毒駕','過失致死','撞死','肇逃'],['詐騙','竊盜','強盜','毒品','詐欺','傷害']):
            try:
                for item in collect(host,terms,'when:7d' if first else 'when:2d'):
                    by_url[item[4].split('?')[0]]=item
            except Exception as exc:
                print(label,type(exc).__name__,flush=True)
                error=partial=True
                if getattr(exc,'code',0) in (429,403):break
            time.sleep(2)
        if host=='threads.com' and not partial:
            for topic in ('殺人','命案','酒駕','毒駕','詐騙','撞死'):
                try:
                    for item in collect(host,['"'+topic+'"'],'when:30d'):
                        by_url[item[4].split('?')[0]]=item
                except Exception as exc:
                    print(label,type(exc).__name__,flush=True)
                    error=partial=True
                    break
                time.sleep(2)
        try:
            for item in direct(label):by_url[item[4]]=item
        except Exception as exc:
            print(label,'API unavailable',type(exc).__name__,flush=True)
            error=partial=True
        status=previous['sources'].setdefault(label,{})
        status['error']=partial
        if not partial:status['checked']=judicial.stamp()
    cutoff=str(judicial.now().date()-dt.timedelta(days=30))
    previous['items']=sorted([x for x in by_url.values() if x[0]>=cutoff],key=lambda x:(x[0],x[3],x[4]),reverse=True)
    u.save('social.json',previous)
    if error:raise ValueError('partial social feed')
