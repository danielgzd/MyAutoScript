"""Daily sign-in only; credentials are read from Actions Secrets, never printed."""
import contextlib, datetime, importlib.util, io, json, os, re, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
RESULTS=[]
REQUIRED={'cmcc':['CMCC_APP_TOKEN','CMCC_PHONE','CMCC_PROVINCE_CODE','CMCC_CITY_CODE'],'quark':['COOKIE_QUARK']}
def load(path,name):
 spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def configured(provider):return all(os.getenv(k,'').strip() for k in REQUIRED[provider])
def mask_secret(v):
 if v:print('::add-mask::'+v.replace('\r','').replace('\n','%0A'))
def cmcc(inspect=False):
 m=load(ROOT/'vendor/cmcc-auto-checkin/cmcc_sign.py','cmcc_upstream');cfg=m.Config(None);cfg.bark_url='';cfg.serverchan_sendkey=''
 if cfg.validate():raise ValueError('移动配置结构无效')
 if not re.fullmatch(r'\d{2,5}',cfg.province_code) or not re.fullmatch(r'\d{2,6}',cfg.city_code):raise ValueError('省市编码格式无效')
 with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
  s,referer=m.exchange_session(cfg);today=datetime.datetime.now().strftime('%Y%m%d');data=m.query_markstatus(s,referer)
  signed=lambda d:any(str(i.get('date'))==today and str(i.get('status'))=='1' for i in d.get('markstatus',[]))
  if signed(data):return '今日已签到（已核验）'
  if inspect:return '只读检查完成：今日未签到'
  m.do_mark(s,referer,today)
  if not signed(m.query_markstatus(s,referer)):raise ValueError('服务器未确认签到')
 return '签到成功（已核验）'
def parse_quark(raw):
 result=[]
 for row in re.split(r'\n|&&',raw):
  if not row.strip():continue
  fields={}
  for part in row.split(';'):
   if '=' in part:
    k,v=part.split('=',1);fields[k.strip()]=v.strip()
  if not all(fields.get(k) for k in ['kps','sign','vcode']):raise ValueError('夸克配置缺少kps/sign/vcode')
  result.append(fields)
 if not result:raise ValueError('没有夸克账号')
 return result
def quark(inspect=False):
 import requests
 m=load(ROOT/'vendor/Quark_Auot_Check_In/checkIn_Quark.py','quark_upstream')
 class SafeRequests:
  @staticmethod
  def get(*a,**kw):kw['timeout']=20;kw['allow_redirects']=False;return requests.get(*a,**kw)
  @staticmethod
  def post(*a,**kw):kw['timeout']=20;kw['allow_redirects']=False;return requests.post(*a,**kw)
 m.requests=SafeRequests;results=[];failed=False
 for i,fields in enumerate(parse_quark(os.environ['COOKIE_QUARK']),1):
  for k in ['kps','sign','vcode']:mask_secret(fields[k])
  try:
   account=m.Quark(fields);info=account.get_growth_info()
   if not info or not isinstance(info.get('cap_sign'),dict):raise ValueError('凭证无效或状态接口异常')
   if info['cap_sign'].get('sign_daily'):status='今日已签到（已核验）'
   elif inspect:status='只读检查完成：今日未签到'
   else:
    ok,_=account.get_growth_sign()
    if not ok:raise ValueError('提交失败')
    check=account.get_growth_info()
    if not check or not check.get('cap_sign',{}).get('sign_daily'):raise ValueError('服务端未确认')
    status='签到成功（已核验）'
   RESULTS.append({'status':'already' if '已签到' in status else 'success' if '成功' in status else 'skipped','account':'account-'+str(i),'at':datetime.datetime.now(datetime.timezone.utc).isoformat()})
   results.append(f'账号{i}：{status}')
  except Exception:
   RESULTS.append({'status':'unknown','account':'account-'+str(i),'at':datetime.datetime.now(datetime.timezone.utc).isoformat()});failed=True;results.append(f'账号{i}：失败或未确认，请检查凭证及服务状态')
 if failed:raise ValueError('；'.join(results))
 return '；'.join(results)
def save_receipts(provider,mode):
 if mode!='sign' or not os.getenv('SIGN_RESULT_PATH'):return
 safe=[{k:e[k] for k in ['status','account','at'] if k in e} for e in RESULTS]
 Path(os.environ['SIGN_RESULT_PATH']).write_text(json.dumps({'events':safe}))
def main():
 RESULTS.clear()
 provider=sys.argv[1];mode=sys.argv[2] if len(sys.argv)>2 else 'sign'
 if provider not in REQUIRED or mode not in ['validate','inspect','sign']:raise SystemExit('参数无效')
 missing=[k for k in REQUIRED[provider] if not os.getenv(k,'').strip()]
 if missing:
  message='待配置GitHub Secrets：'+', '.join(missing);print(message)
  RESULTS.append({'status':'unconfigured','account':'default','at':datetime.datetime.now(datetime.timezone.utc).isoformat()});save_receipts(provider,mode)
  if os.getenv('GITHUB_STEP_SUMMARY'):Path(os.environ['GITHUB_STEP_SUMMARY']).write_text(message+'\n')
  return 0 if mode=='validate' else 1
 for k in REQUIRED[provider]:mask_secret(os.environ[k])
 if mode=='validate':
  if provider=='quark':parse_quark(os.environ['COOKIE_QUARK'])
  print('配置字段齐全；未联网、未签到');return 0
 try:
  result=globals()[provider](mode=='inspect');message=provider+'：'+result;print(message)
  if not RESULTS:RESULTS.append({'status':'already' if '今日已签到' in result else 'success','account':'default','at':datetime.datetime.now(datetime.timezone.utc).isoformat()})
  if os.getenv('GITHUB_STEP_SUMMARY'):Path(os.environ['GITHUB_STEP_SUMMARY']).write_text(message+'\n')
  return 0
 except Exception:
  if not RESULTS:RESULTS.append({'status':'unknown','account':'default','at':datetime.datetime.now(datetime.timezone.utc).isoformat()})
  print(provider+'：签到失败或未确认；为保护凭证不输出原始响应和网络异常');return 1
 finally:save_receipts(provider,mode)
if __name__=='__main__':raise SystemExit(main())
