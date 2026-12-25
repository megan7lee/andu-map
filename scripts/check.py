from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]/'site'
def read(path):return json.loads((root/path).read_text())
assert len(read('assets/towns.json'))==368
assert len(read('data/crime.json')['quarters'])>=47
assert len(read('data/traffic.json')['items'])>=6400
assert len(read('data/youth.json')['months'])>=190
assert len(read('data/headlines.json')['items'])>0
for row in read('data/headlines.json')['items']:
    assert row[4].startswith('https://news.google.com/rss/articles/')
for page in [read('data/recent.json'),*read('data/decisions.json').values()]:
    for r in page['items']:
        assert not r['link'] or r['link'].startswith('https://judgment.judicial.gov.tw/FJUD/data.aspx?')
for path in root.rglob('*'):
    if path.is_file():
        assert not path.is_symlink() and path.suffix not in ('.py','.sh','.command')
        if path.suffix in ['.html','.js','.json']:
            body=path.read_text()
            assert not any(s in body for s in ['/Users/','127.0.0.1','news-images.tvbs','photoCases','/news.html','ghp_','github_pat_','/search\'']),path
            if path.suffix=='.html':
                assert not re.search(r'(href|src)="/',body),path
                for ref in re.findall(r'(?:href|src)="(assets/[^"]+)"',body):assert (root/ref).exists()
stories=read('assets/stories.json')
ids={a['id'] for a in stories}
assert stories and len(ids)==len(stories)
for story in stories:
    assert re.fullmatch('case-[0-9]+',story['id'])
    assert story['url'].startswith(('https://www.cna.com.tw/news/','https://news.pts.org.tw/article/'))
    assert story['photo'].startswith(('https://thumb.wikimedia.org/wikipedia/commons/','https://upload.wikimedia.org/wikipedia/commons/'))
    assert story['commons'].startswith('https://commons.wikimedia.org/wiki/File:')
    assert story['licenseUrl'].startswith('https://')
    assert story['credit'] and story['license'] and re.fullmatch('[a-f0-9]{40}',story['sha1'])
proof=read('data/verification.json')
assert proof['checked'] and isinstance(proof['versions'],dict)
seen=set()
for row in read('data/headlines.json')['items']:
    key=row[4].split('?')[0]
    assert key not in seen
    seen.add(key)
from datetime import date
from urllib.parse import urlsplit
cases=read('assets/cases.json')
case_ids={c['id'] for c in cases}
assert len(case_ids)==len(cases) and cases
for story in stories:
    case=next(c for c in cases if c['id']==story.get('caseId',story['id']))
    assert case.get('photo')==story['id'] and story['name'] in case['title']
    assert case['events'] and any(event[3]==story['url'] for event in case['events'])
for c in cases:
    assert re.fullmatch('[a-z][a-z0-9-]+',c['id'])
    assert c['state'] in ['final','open','check']
    assert not c['photo'] or c['photo'] in ids
    dates=[date.fromisoformat(e[0]) for e in c['events']]
    assert dates==sorted(dates) and str(dates[-1])==c['date']
    for _,_,_,url in c['events']:
        u=urlsplit(url)
        assert u.scheme=='https' and u.hostname in {'www.cna.com.tw','news.pts.org.tw','www.taisounds.com','judgment.judicial.gov.tw','www.judicial.gov.tw'}
for r in read('data/headlines.json')['items']:
    if len(r)>5:assert r[5].keys()<={'reported','case'} and (not r[5].get('case') or r[5]['case'] in case_ids)
import tracking,social
db=read('data/registry.json')
snap=read('data/chains.json')
assert snap==tracking.snapshot(db)
assert snap['items'] and all(tracking.VALID.fullmatch(code) for code in db['seeds'])
seen=set()
for g in snap['items']:
    assert g['id'] not in seen and (g['id'] in case_ids or re.fullmatch('doc-[0-9a-f]{16}',g['id']))
    seen.add(g['id'])
    assert g['codes'] and all(tracking.valid(c) for c in g['codes'])
    assert all(url.startswith('https://www.judicial.gov.tw/tw/cp-') for _,url in g['press'])
    if g['state']=='final':
        assert g['outcome']=='上訴駁回' and g['codes'][-1].startswith('TPSM,')
for row in read('data/social.json')['items']:
    assert social.allowed(row[3],row[4])
    if row[3]=='Threads':assert row[4].startswith('https://news.google.com/rss/articles/')
    assert len(row)==6 and row[5].keys()<={'case','reported'}
    assert row[2] and all(t in social.TOPICS for t in row[2].split(' · '))
print('Site data and paths OK')
