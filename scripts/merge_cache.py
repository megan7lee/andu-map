"""Combine baseline and restored updates so that neither seeds nor past checks regress."""
import json
import subprocess
import feeds
import update as u

def baseline(file):
    return json.loads(subprocess.check_output(['git','show','HEAD:site/data/'+file]))

def main():
    index=u.read('headlines.json')
    seed=baseline('headlines.json')
    index['items']=feeds.merge(seed['items'],index['items'])
    index['checked']=max(index.get('checked',''),seed['checked'])
    if seed['archive']['checked']>index.get('archive',{}).get('checked',''):
        index['archive']=seed['archive']
    u.save('headlines.json',index)
    seed=baseline('verification.json')
    if seed['checked']>u.read('verification.json',{}).get('checked',''):
        u.save('verification.json',seed)
    recent=baseline('recent.json')
    if recent['time']>u.read('recent.json').get('time',''):
        u.save('recent.json',recent)
    topics=u.read('decisions.json')
    for term,results in baseline('decisions.json').items():
        if results['time']>topics.get(term,{}).get('time',''):
            topics[term]=results
    u.save('decisions.json',topics)
    status=u.read('status.json')
    for key,item in baseline('status.json').items():
        if item['try']>status.get(key,{}).get('try',0):
            status[key]=item
    u.save('status.json',status)

if __name__=='__main__':main()
