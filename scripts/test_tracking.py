"""Offline regression checks for joins, current-status guards and update continuity."""
import copy
import unittest
import tracking as t
import social
from unittest.mock import patch

class Tracking(unittest.TestCase):
    def setUp(self):
        self.a='KSDM,114,重訴,1,20250310,2'
        self.b='KSHM,114,上重訴,1,20260114,5'
        self.c='TPSM,115,台上,673,20260610,1'
        self.db=t.empty()
        self.db['seeds']={self.a:'殺人',self.b:'殺人',self.c:'殺人'}
    def join(self,outcome):
        self.db['checks'][self.a]=dict(ids=[self.a,self.b,self.c],pending=False,
                                        outcome=outcome,checked='2026-12-25 03:10')
        return list(t.groups(self.db))
    def test_exact_links(self):
        self.assertEqual(len(list(t.groups(self.db))),3)
        rows=self.join('發回更審')
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['stage'],'撤銷發回')
        self.assertNotEqual(rows[0]['state'],'final')
        self.assertEqual(rows[0]['id'],'lingya')
        self.assertEqual(len(rows[0]['codes']),3)
    def test_wrong_court(self):
        t.press_add(self.db,'TYDM,114,重訴,1',['2026-01-01','https://www.judicial.gov.tw/'])
        self.assertFalse(self.join('')[0]['press'])
    def test_scope(self):
        self.assertEqual(self.join('上訴駁回')[0]['stage'],'該上訴確定')
        self.db['checks'][self.a]['pending']=True
        self.assertNotEqual(next(t.groups(self.db))['state'],'final')
    def test_updates(self):
        self.join('發回更審')
        old=copy.deepcopy(self.db)
        newer='KSHM,115,上重更一,1,20270601,1'
        self.db['checks'][self.a].update(ids=[self.a,self.b,self.c,newer],checked='2027-12-01 12:00',outcome='')
        g=next(t.groups(t.merge(self.db,old)))
        self.assertEqual(g['stage'],'更審已判決')
        self.assertEqual(g['codes'][-1],newer)
    def test_partial_and_scope(self):
        for text,out in [('上訴駁回。','上訴駁回'),('甲部分上訴駁回。乙部分發回。','發回更審'),('部分上訴駁回。','')]:
            with patch.object(t,'urlopen') as f:
                f.return_value.__enter__.return_value.read.return_value=('<!-- 主文：['+text+'] -->').encode()
                self.assertEqual(t.outcome(self.c),out)
    def test_incremental_rollover(self):
        fresh=t.empty()
        row={'title':'測試','name':'刑事判決','link':t.link(self.a)}
        page=dict(items=[row],pages=7)
        with patch.object(t.u,'read',side_effect=[fresh,{'items':[]},{}]),patch.object(t,'press_page',return_value=[]),patch.object(t.judicial,'search',return_value=page),patch.object(t,'history',return_value=dict(ids=[self.a],checked='2026-12-25 00:00',pending=False)),patch.object(t.time,'sleep'),patch.object(t,'save') as save,patch.object(t.u,'save'):
            t.refresh()
            new=save.call_args[0][0]
        self.assertIn(self.a,new['seeds'])
        self.assertIn(self.a,new['checks'])
        self.assertEqual(new['work']['year'],2003)
        self.assertEqual(new['work']['pages']['2000'],3)
    def test_social(self):
        self.assertFalse(social.allowed('Threads','https://example.org/@x/post/1'))
        self.assertFalse(social.allowed('Facebook','https://www.facebook.com/groups/1'))
        self.assertTrue(social.allowed('Threads','https://www.threads.com/@official/post/1'))
        self.assertTrue(social.allowed('Facebook','https://www.facebook.com/example/posts/100'))
        url='https://www.facebook.com/example/posts/100'
        row=social.public_row('高雄市警方查獲酒駕 測試內容',t.judicial.now().date(),'Facebook',url)
        self.assertEqual(row[2],'酒駕')
        self.assertNotIn('測試內容',str(row))
        self.assertIsNone(social.public_row('電影高雄市警方查獲酒駕',t.judicial.now().date(),'Facebook',url))
    def test_locations(self):
        self.assertEqual(social.place('鳳山區警方'),'高雄市')
        self.assertEqual(social.place('中正區警方'),'')
        self.assertEqual(social.place('新竹地檢署'),'')
        self.assertEqual(social.place('高雄市與臺中市'),'')
        self.assertIsNone(social.place('海外'))
    def test_public_permissions(self):
        with patch.dict(social.os.environ,{'THREADS_ACCESS_TOKEN':'test'},clear=True):
            status={}
            self.assertEqual(list(social.direct('Threads',status)),[])
            self.assertEqual(status['api'],'review')
            social.os.environ['THREADS_PUBLIC_SEARCH_APPROVED']='true'
            jobs=list(social.queries('Threads',100))
            self.assertTrue(all(j[1].startswith('https://graph.threads.com/') and j[2]['search_type']=='RECENT' and j[2]['since']==100 for j in jobs))
            self.assertEqual({j[2]['q'] for j in jobs},set(social.TOPICS))
        with patch.dict(social.os.environ,{'FACEBOOK_PAGE_TOKENS':'{"11":"page"}','FACEBOOK_PUBLIC_CONTENT_TOKEN':'test','FACEBOOK_PUBLIC_PAGE_IDS':'11,22'},clear=True):
            jobs=list(social.queries('Facebook',100))
            self.assertEqual([j[0] for j in jobs],['page','test'])
            self.assertTrue(all(j[1].startswith('https://graph.facebook.com/') and j[1].endswith('/posts') for j in jobs))
    def test_pagination_and_no_token_leak(self):
        from io import BytesIO
        import json
        item={'permalink':'https://www.threads.com/@test/post/X?utm_id=test','text':'鳳山區警方查獲酒駕','timestamp':t.judicial.now().isoformat()}
        pages=[{'data':[], 'paging':{'next':'https://example.com/','cursors':{'after':'two'}}},{'data':[item]}]
        with patch.object(social,'build_opener') as client,patch.object(social.time,'sleep'):
            endpoint=client.return_value.open
            endpoint.side_effect=[BytesIO(json.dumps(p).encode()) for p in pages]
            got=list(social.api_rows('Threads','credential',social.THREADS_SEARCH,{},social.time.monotonic()+20))
            self.assertEqual(got[0][4],'https://www.threads.com/@test/post/X')
            self.assertEqual(got[0][1],'高雄市')
            for call in endpoint.call_args_list:
                url=call.args[0].full_url
                self.assertTrue(url.startswith(social.THREADS_SEARCH))
                self.assertNotIn('credential',url)
            self.assertIn('after=two',url)
    def test_rolling_cache(self):
        import datetime
        now=t.judicial.now().date()
        def index(age):
            return [str(now-datetime.timedelta(days=age)),'','詐騙','Facebook','https://www.facebook.com/test/posts/X'+str(age),{}]
        combined=social.merge({'items':[index(0),index(30)]},{'items':[index(0),index(29)]})
        self.assertEqual(combined['items'],[index(0),index(29)])
        direct=[str(now),'','詐騙','Threads','https://www.threads.com/@test/post/X',{}]
        self.assertFalse(social.merge({'items':[direct]})['items'])
    def test_newer_court_recovery(self):
        old=t.empty()
        old.update(checked='2026-12-25 11:00',errors=7)
        new=t.empty()
        new.update(checked='2026-12-25 12:00',errors=0,work={'year':2002})
        recovered=t.merge(old,new)
        self.assertEqual(recovered['errors'],0)
        self.assertEqual(recovered['work']['year'],2002)
    def test_external_key(self):
        self.assertEqual(t.jid(t.link(self.c)),self.c)
        self.assertFalse(t.jid('https://example.org/?id=invalid'))
if __name__=='__main__':unittest.main()
