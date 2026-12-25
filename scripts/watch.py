"""Find leads related to ongoing stories. A headline cannot establish a court result."""
from pathlib import Path
import json
import re

CASES=json.loads((Path(__file__).resolve().parents[1]/'site/assets/cases.json').read_text())
WATCH=[r for r in CASES if r['watch']]
def candidate(title):
    matches=[r['id'] for r in WATCH if all(re.search(pattern,title) for pattern in r['watch'])]
    return matches[0] if len(matches)==1 else None

def signal(title):
    hint=candidate(title)
    stage=re.search(r'撤銷發回|發回更審|更[一二三四五]審|準備程序|辯論終結|延押|起訴|一審|二審|三審|最高法院|定讞|宣判|上訴|偵辦|羈押|判刑|無罪',title)
    data={}
    if stage:data['reported']=stage.group()
    if hint:data['case']=hint
    return data
