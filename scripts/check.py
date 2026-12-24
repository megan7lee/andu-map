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
print('Site data and paths OK')
