"""Refresh independent public feeds; keep cached files when a feed is unavailable."""
import time
import update as u
import judicial
import courtindex

def main():
    status=u.read('status.json',{})
    for item in ['photos','news','watch','archive','crime','traffic','youth','court']:
        record=status.setdefault(item,{})
        try:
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
