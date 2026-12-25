"""Refresh independent public feeds; keep cached files when a feed is unavailable."""
import time
from urllib.error import URLError, HTTPError
import update as u
import judicial
import courtindex

def main():
    status=u.read('status.json',{})
    for item in ['photos','news','watch','archive','crime','traffic','youth','court','social','tracking']:
        record=status.setdefault(item,{})
        try:
            try:
                u.task(item)
            except (TimeoutError, URLError) as exc:
                if item!='court' or isinstance(exc,HTTPError):
                    raise
                print('Court connection failed. Retrying once in 15 seconds.',flush=True)
                time.sleep(15)
                u.task(item)
            if item=='court':
                courtindex.refresh()
            record.update(ok=judicial.stamp(),error=False)
            print(item,'ok',flush=True)
        except Exception as error:
            record.update(error=True)
            print('::warning::'+item+' unavailable; using previous version ('+type(error).__name__+')',flush=True)
        record.update(day=str(judicial.now().date()),**{'try':time.time()})
        u.save('status.json',status)
if __name__=='__main__': main()
