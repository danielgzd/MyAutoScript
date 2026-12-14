import datetime as dt,importlib.util,json,os,sys,tempfile,threading,unittest,urllib.request,urllib.error
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];BOARD=ROOT/'tools/checkin-board';sys.path.insert(0,str(BOARD))
import service,mac_reporter,report
NOW=lambda:dt.datetime.now(dt.timezone.utc).isoformat()
def event(task='loon.v2ex',status='success',**kw):return dict(task=task,status=status,at=NOW(),**kw)
class Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(dir=ROOT/'tests');self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name);self.store=service.Store(self.root/'test.sqlite3')
 def test_cross_source_write_rejected(self):
  with self.assertRaises(ValueError):self.store.add([event(task='github.cmcc')],'loon')
 def test_sensitive_fields_and_real_accounts_rejected(self):
  for extra in [{'cookie':'secret'},{'account':'RealUsername'},{'phone':'15100000000'}]:
   with self.subTest(extra=extra),self.assertRaises(ValueError):self.store.add([event(**extra)],'loon')
 def test_batch_atomicity(self):
  with self.assertRaises(ValueError):self.store.add([event(),event(task='github.cmcc')],'loon')
  self.assertFalse(next(t for t in self.store.snapshot()['items'] if t['id']=='loon.v2ex')['records'])
 def test_idempotence_and_two_accounts(self):
  a=event(account='a12345678',id='first');self.store.add([a,a,event(status='failed',account='a87654321',id='second')],'loon');task=next(t for t in self.store.snapshot()['items'] if t['id']=='loon.v2ex');record=list(task['records'].values())[0];self.assertEqual(record['code'],'partial');self.assertEqual(len(record['accounts']),2)
  with self.store.connect() as db:self.assertEqual(db.execute('SELECT COUNT(*) FROM events').fetchone()[0],2)
 def test_delayed_old_receipt_does_not_overwrite_new(self):
  new=event(status='success',id='new');old=event(status='failed',id='old');old['at']=(dt.datetime.now(dt.timezone.utc)-dt.timedelta(hours=1)).isoformat();self.store.add([new,old],'loon');task=next(t for t in self.store.snapshot()['items'] if t['id']=='loon.v2ex');self.assertEqual(list(task['records'].values())[-1]['code'],'success')
 def test_missing_receipt_is_not_success(self):
  task=next(t for t in self.store.snapshot()['items'] if t['id']=='github.quark');self.assertEqual(task['records'],{})
 def test_unconfigured_is_not_success(self):
  self.store.add([event(task='github.cmcc',status='unconfigured')],'github');task=next(t for t in self.store.snapshot()['items'] if t['id']=='github.cmcc');record=list(task['records'].values())[0];self.assertEqual(record['status'],'unknown');self.assertEqual(record['code'],'unconfigured')
 def test_invalid_time_and_metrics(self):
  for extra in [{'at':'2026-01-01'},{'at':(dt.datetime.now(dt.timezone.utc)+dt.timedelta(days=1)).isoformat()},{'metrics':{'success':1,'already':1,'failed':1,'total':2}}]:
   e=event();e.update(extra)
   with self.subTest(extra=extra),self.assertRaises(ValueError):service.validate(e,'loon')
 def test_mac_reads_business_result_and_explicit_time_only(self):
  p=self.root/'mac.log';p.write_text(json.dumps({'result':'ALREADY','time':NOW()})+'\n'+json.dumps({'notification':'sent'})+'\n'+json.dumps({'result':'CLAIMED'})+'\n');events=mac_reporter.read_events(p,'mac.workbuddy');self.assertEqual(len(events),1);self.assertEqual(events[0]['status'],'already');self.assertNotIn('notification',json.dumps(events))
 def test_http_authentication_and_public_snapshot(self):
  server=service.ThreadingHTTPServer(('127.0.0.1',0),service.Handler);server.store=self.store;server.tokens={'loon':'fixture-loon-token'};thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();self.addCleanup(server.server_close);self.addCleanup(server.shutdown);base='http://127.0.0.1:'+str(server.server_address[1]);payload=json.dumps({'events':[event()]}).encode()
  req=urllib.request.Request(base+'/api/checkin/events',data=payload,headers={'Content-Type':'application/json'},method='POST')
  with self.assertRaises(urllib.error.HTTPError) as e:urllib.request.urlopen(req)
  self.assertEqual(e.exception.code,401);e.exception.close()
  req.add_header('Authorization','Bearer fixture-loon-token');self.assertTrue(json.load(urllib.request.urlopen(req))['ok']);snapshot=json.load(urllib.request.urlopen(base+'/api/checkin-board'));self.assertEqual(snapshot['schema'],1);self.assertNotIn('fixture-loon-token',json.dumps(snapshot))
 def test_validation_mode_does_not_emit_success(self):
  with patch.dict(os.environ,{'CHECKIN_TASK':'github.cmcc','SIGN_MODE':'validate'},clear=True):self.assertEqual(report.github_events(),[])
 def test_tieba_partial_uses_counts_not_workflow_exit_code(self):
  p=self.root/'tieba.json';p.write_text(json.dumps({'success':2,'already_signed':3,'failed':1,'total':6,'completed_at':NOW()}))
  with patch.dict(os.environ,{'CHECKIN_TASK':'github.tieba','SIGN_RESULT_PATH':str(p),'GITHUB_RUN_ID':'123','GITHUB_RUN_ATTEMPT':'1'},clear=True):events=report.github_events()
  self.assertEqual(events[0]['status'],'partial');self.assertEqual(events[0]['metrics']['failed'],1)
 def test_mac_dispatch_deduplicates_receipts_not_fetch_timestamps(self):
  class Response:
   def __init__(self,payload):self.payload=payload
   def __enter__(self):return self
   def __exit__(self,*args):pass
   def read(self):return json.dumps(self.payload).encode()
  config={'dispatch_updates':True,'state':str(self.root/'sent.json')};items=[{'id':'loon.v2ex','records':{'today':{'code':'success'}}}]
  replies=[Response({'items':items,'at':'first'}),Response({'items':items,'at':'second'})]
  import contextlib,io
  with patch.object(mac_reporter.urllib.request,'urlopen',side_effect=replies),patch.object(mac_reporter.subprocess,'run',return_value=type('Result',(),{'returncode':0})()) as run,contextlib.redirect_stdout(io.StringIO()):
   mac_reporter.dispatch_changes(config);mac_reporter.dispatch_changes(config)
  self.assertEqual(run.call_count,1)
  self.assertEqual(run.call_args.args[0][1:3],['workflow','run'])
if __name__=='__main__':unittest.main()
