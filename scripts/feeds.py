"""Taiwan regional statistics and local headline index. No image extraction."""
import csv,datetime as dt,io,subprocess,urllib.parse,urllib.request,re
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree as ET
import judicial,watch
YURL='https://statis.moi.gov.tw/micst/webMain.aspx?sys=220&kind=21&type=1&funid=c0620204&cycle=41&outmode=12&utf=1&compmode=0&outkind=3&fldspc=0,10,&codlst0=111&codspc1=0,2,3,2,6,1,9,1,12,1,15,17,&rdm=jpeNajlp'
def youth_table(s):
    periods={}
    for row in csv.reader(io.StringIO(s.lstrip('\ufeff'))):
        if not row or len(row)<11:continue
        m=re.fullmatch(r'(\d+)年\s*(\d+)月/\s*性別總計/\s*(.+)',row[0].strip())
        if not m:continue
        y,mo,area=m.groups()
        key='%04d-%02d'%(1911+int(y),int(mo))
        if row[1].strip() not in ['-',''] and not row[1].strip().replace(',','').isdigit():raise ValueError('age count')
        periods.setdefault(key,{})[area.strip().replace('台','臺').replace('桃園縣','桃園市')]=int(row[1].strip().replace(',','').replace('-','0') or 0)
    for key,v in periods.items():
        if len(v)<23 or v['機關別總計']!=sum(k for n,k in v.items() if n!='機關別總計'):raise ValueError('inconsistent data '+key)
    if not periods:raise ValueError('no age statistics')
    return periods
def youth():
    today=judicial.now()
    y=today.year-1911
    url=YURL+f'&ym={y-1}01&ymt={y}{today.month:02d}'
    s=subprocess.check_output(['/usr/bin/curl','-fsS','--max-time','75',url]).decode('utf-8-sig')
    return youth_table(s)
TERMS='割喉 OR 酒駕 OR 毒駕 OR 殺人 OR 性侵 OR 竊盜 OR 詐騙 OR 縱火 OR 兒少性剝削 OR 性影像案 OR 強制性交 OR 收賄 OR 圖利'
def headlines(q,cities):
    url='https://news.google.com/rss/search?'+urllib.parse.urlencode({'q':q,'hl':'zh-TW','gl':'TW','ceid':'TW:zh-Hant'})
    with urllib.request.urlopen(url,timeout=22) as response:xml=response.read(2500000)
    if b'<!ENTITY' in xml:raise ValueError('unexpected xml')
    root=ET.fromstring(xml)
    if root.find('channel') is None:raise ValueError('feed unavailable')
    rows=[]
    for item in root.findall('./channel/item'):
        title=(item.findtext('title') or '').strip()
        source=(item.findtext('source') or '').strip()
        link=(item.findtext('link') or '').strip()
        if not link.startswith('https://news.google.com/rss/articles/'):continue
        if title.endswith(' - '+source):title=title[:-len(source)-3]
        lead=watch.candidate(title)
        if not lead and not re.search('割喉|割頸|酒駕|毒駕|殺人|性侵|竊盜|詐騙|縱火|兒少性剝削|性影像案|強制性交|收賄|圖利',title):continue
        name=title.replace('台','臺')
        hits=[city for city in cities if (city in name or (city=='連江縣' and '馬祖' in name) or (city[:2] in name and city[:2] not in ['新竹','嘉義']))]
        region=hits[0] if len(hits)==1 else ''
        if not lead and not region and not any(x in name for x in ['全臺','臺灣','新竹','嘉義','割喉','北捷','高捷','中捷','雙北']):continue
        try:date=parsedate_to_datetime(item.findtext('pubDate')).astimezone(judicial.TW).date().isoformat()
        except (ValueError,TypeError):continue
        rows.append([date,region,title[:170],source[:50],link])
    return rows
def merge(*batches):
    index={}
    for batch in batches:
        for rec in batch:
            index[rec[4].split('?')[0]]=rec
    return sorted(index.values(),reverse=True)
