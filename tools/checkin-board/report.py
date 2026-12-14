"""Send sanitized task receipts. Reporting errors never change business results."""
import datetime as dt,hashlib,json,os,sys,urllib.request
from pathlib import Path
DEFAULT='https://proxy.231127.xyz:8443/api/checkin/events'
def send(events,token=None,url=None):
 token=token or os.getenv('CHECKIN_REPORT_TOKEN','');url=url or os.getenv('CHECKIN_REPORT_URL',DEFAULT)
 if not token:raise ValueError('Report authentication is not configured')
 if url!=DEFAULT:raise ValueError('Unexpected report endpoint')
 request=urllib.request.Request(url,data=json.dumps({'events':events}).encode(),headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},method='POST')
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args,**kwargs):return None
 with urllib.request.build_opener(NoRedirect()).open(request,timeout=10) as response:data=json.load(response)
 if data.get('ok') is not True:raise ValueError('Receipt not acknowledged')
 return data
def github_events():
 task=os.environ['CHECKIN_TASK'];mode=os.getenv('SIGN_MODE','sign')
 if mode in ['validate','inspect'] or os.getenv('CHECKIN_ENVIRONMENT_ONLY')=='true':return []
 path=Path(os.environ.get('SIGN_RESULT_PATH','/nonexistent'));run=os.environ.get('GITHUB_RUN_ID','')+':'+os.environ.get('GITHUB_RUN_ATTEMPT','1');now=dt.datetime.now(dt.timezone.utc).isoformat();events=[]
 if path.is_file():
  result=json.loads(path.read_text())
  if task=='github.tieba':
   metrics={k:int(result[k]) for k in ['success','already_signed','failed','total']};metrics['already']=metrics.pop('already_signed');state='partial' if metrics['failed'] else 'success' if metrics['success'] else 'already'
   events=[{'status':state,'at':result['completed_at'],'metrics':metrics}]
  else:events=result.get('events',[])
 else:
  ready=os.getenv('CHECKIN_CONFIG_READY','false')=='true';events=[{'status':'unknown' if ready else 'unconfigured','at':now,'reason':'no_receipt' if ready else 'missing_credentials'}]
 for i,event in enumerate(events):
  event.update(task=task,run=run,id=task+':'+run+':'+str(i));event.setdefault('at',now);event.setdefault('account','default')
 return events
def main():
 try:
  events=github_events()
  if not events:print('本次为配置或只读检查，不生成签到成功回执');return 0
  if os.getenv('CHECKIN_RECEIPT_PATH'):Path(os.environ['CHECKIN_RECEIPT_PATH']).write_text(json.dumps({'events':events}))
  send(events);print('签到结果回执已送达看板');return 0
 except Exception:
  print('看板回执未确认；原有签到结果保持不变')
  if os.getenv('GITHUB_STEP_SUMMARY'):
   with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write('\n看板回执未确认，请查看看板同步任务。\n')
  return 1
if __name__=='__main__':raise SystemExit(main())
