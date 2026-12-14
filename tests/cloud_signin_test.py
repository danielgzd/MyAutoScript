import unittest,importlib.util,os,types,datetime,contextlib,io
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('runner',ROOT/'tools/signin/run.py');runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
class Tests(unittest.TestCase):
 def test_quark_parse_multiple(self):
  rows=runner.parse_quark('user=a;kps=one=;sign=s;vcode=1;\nuser=b;kps=two;sign=t;vcode=2;')
  self.assertEqual(len(rows),2);self.assertEqual(rows[0]['kps'],'one=')
 def test_quark_reject_invalid(self):
  for raw in ['', 'user=a;kps=x;sign=y;']:
   with self.assertRaises(ValueError):runner.parse_quark(raw)
 def cm(self,states):
  count={'posts':0};today=datetime.datetime.now().strftime('%Y%m%d')
  cfg=types.SimpleNamespace(province_code='270',city_code='027',validate=lambda:None)
  def query(s,r):return {'markstatus':[{'date':today,'status':str(int(states.pop(0)))}]}
  def post(*a):count['posts']+=1;return {'code':'SUCCESS'}
  m=types.SimpleNamespace(Config=lambda p:cfg,exchange_session=lambda c:('session','ref'),query_markstatus=query,do_mark=post)
  return m,count
 def test_cmcc_already_signed_no_post(self):
  m,count=self.cm([True])
  with patch.object(runner,'load',return_value=m):self.assertIn('已签到',runner.cmcc())
  self.assertEqual(count['posts'],0)
 def test_cmcc_inspect_no_post(self):
  m,count=self.cm([False])
  with patch.object(runner,'load',return_value=m):self.assertIn('未签到',runner.cmcc(True))
  self.assertEqual(count['posts'],0)
 def test_cmcc_verifies_after_post(self):
  m,count=self.cm([False,True])
  with patch.object(runner,'load',return_value=m):self.assertIn('成功',runner.cmcc())
  self.assertEqual(count['posts'],1)
 def test_cmcc_rejects_unverified_success(self):
  m,count=self.cm([False,False])
  with patch.object(runner,'load',return_value=m),self.assertRaises(ValueError):runner.cmcc()
  self.assertEqual(count['posts'],1)
 def test_quark_independent_accounts_and_postcheck(self):
  calls=[]
  class Account:
   def __init__(self,p):self.name=p['user'];self.signed=False
   def get_growth_info(self):return {'cap_sign':{'sign_daily':self.signed}}
   def get_growth_sign(self):calls.append(self.name);self.signed=True;return True,1024
  fake=types.SimpleNamespace(Quark=Account)
  with patch.object(runner,'load',return_value=fake),patch.dict(os.environ,{'COOKIE_QUARK':'user=a;kps=1;sign=2;vcode=3;&&user=b;kps=4;sign=5;vcode=6;'}),contextlib.redirect_stdout(io.StringIO()):
   self.assertIn('账号2',runner.quark())
  self.assertEqual(calls,['a','b'])
 def test_missing_secrets_does_not_run_provider(self):
  with patch.dict(os.environ,{},clear=True),patch.object(runner,'cmcc') as mock,patch('sys.argv',['run.py','cmcc','validate']),contextlib.redirect_stdout(io.StringIO()):
   self.assertEqual(runner.main(),0);mock.assert_not_called()
if __name__=='__main__':unittest.main()
