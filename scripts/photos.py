"""Recheck the specific Commons versions in reviewed public-interest articles."""
import json
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import update as u
import judicial

def curated():
    return json.loads((u.ROOT/'assets/stories.json').read_text())

def lookup(stories):
    params = dict(action='query',titles='|'.join(r['file'] for r in stories),
                  prop='imageinfo|categories',iiprop='url|extmetadata|sha1',
                  iiurlwidth=640,cllimit=500,format='json',formatversion=2)
    req = Request('https://commons.wikimedia.org/w/api.php?'+urlencode(params),
                  headers={'User-Agent':'AnDu-map/1.1 (https://github.com/megan7lee/andu-map) license-check'})
    with urlopen(req,timeout=45) as res:
        return json.load(res)

def approved(row, page):
    info = (page.get('imageinfo') or [{}])[0]
    meta = info.get('extmetadata',{})
    def field(name):
        return re.sub('<[^>]*>','',meta.get(name,{}).get('value','')).strip()
    required = {'Attribution':'Category:GWOIA', 'Public domain':'Category:PD VOA',
                'CC BY-SA 4.0':'Category:CC-BY-SA-4.0','CC BY 3.0':'Category:CC-BY-3.0'}
    return (page.get('title') == row['file']
            and info.get('sha1') == row['sha1']
            and info.get('thumburl','').split('?')[0] == row['photo']
            and info.get('descriptionurl') == row['commons']
            and field('Artist') == row['credit']
            and field('LicenseShortName') == row['licenseType']
            and required.get(row['licenseType']) in [c['title'] for c in page.get('categories',[])]
            and not field('Restrictions'))

def verify(stories, data):
    if 'error' in data or 'continue' in data or not data.get('batchcomplete'):
        raise ValueError('incomplete Commons metadata')
    pages = {page['title']:page for page in data['query']['pages']}
    versions = {r['id']:r['sha1'] for r in stories if approved(r,pages.get(r['file'],{}))}
    return dict(checked=judicial.stamp(), versions=versions)

def refresh():
    stories = curated()
    result = verify(stories,lookup(stories))
    u.save('verification.json',result)
    if len(result['versions']) != len(stories):
        print('::warning::Photo metadata changed. Unverified images are hidden pending review.')

if __name__ == '__main__':
    refresh()
