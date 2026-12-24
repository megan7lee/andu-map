import sys,json,time
from pathlib import Path

import judicial
def refresh():
    out=Path(__file__).resolve().parents[1]/'site/data/decisions.json'
    sources=json.loads(out.read_text()) if out.exists() else {}
    for term,field in [('割喉','kw'),('殺人','title'),('妨害性自主','title'),('酒後駕車','kw'),('毒駕','kw'),('詐欺','title'),('過失致死','title')]:
        try:
            r=judicial.search({field:term})
            if r['items']:
                sources[term]=dict(time=r['time'],items=r['items'])
                print(term,len(r['items']),flush=True)
        except Exception as e:print(term,type(e).__name__,flush=True)
        time.sleep(2)
    out.write_text(json.dumps(sources,ensure_ascii=False,separators=(',',':')))
if __name__=='__main__':refresh()