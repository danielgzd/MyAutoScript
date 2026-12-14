"""Recover receipt artifacts, then publish sanitized snapshots with optimistic git updates."""
import base64,datetime as dt,io,json,os,time,urllib.error,urllib.request,urllib.parse,zipfile
from pathlib import Path
from report import send
BASE='https://proxy.231127.xyz:8443';NAMES={'Auto Sign Tasks':'github.tieba','中国移动签到':'github.cmcc','夸克网盘签到':'github.quark'}
START='<!-- checkin-board:start -->';END='<!-- checkin-board:end -->'
def api(path,method='GET',data=None,raw=False):
 url='https://api.github.com'+path if path.startswith('/') else path
 req=urllib.request.Request(url,data=json.dumps(data).encode() if data is not None else None,method=method,headers={'Authorization':'Bearer '+os.environ['GH_TOKEN'],'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'})
 class SafeRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,req,fp,code,msg,headers,newurl):
   target=super().redirect_request(req,fp,code,msg,headers,newurl)
   if target is not None and urllib.parse.urlsplit(newurl).netloc!='api.github.com':target.remove_header('Authorization')
   return target
 with urllib.request.build_opener(SafeRedirect()).open(req,timeout=30) as r:body=r.read()
 return body if raw else json.loads(body) if body else None
def recover(repository):
 event={}
 if os.getenv('GITHUB_EVENT_PATH'):event=json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text())
 runs=[event['workflow_run']] if 'workflow_run' in event else api('/repos/'+repository+'/actions/runs?per_page=30')['workflow_runs']
 for run in runs:
  if run.get('name') not in NAMES or run.get('head_branch')!='main' or run.get('status')!='completed' or run.get('event') not in ['schedule','workflow_dispatch']:continue
  if run.get('repository',{}).get('full_name',repository)!=repository:continue
  rid=str(int(run['id']));attempt=str(int(run.get('run_attempt',1)));task=NAMES[run['name']];recovered=False
  artifacts=api('/repos/'+repository+'/actions/runs/'+rid+'/artifacts')['artifacts']
  for a in artifacts:
   if a.get('expired') or a['name']!='checkin-receipts-'+rid+'-'+attempt:continue
   if int(a.get('size_in_bytes',0))>262144:raise ValueError('Oversized recovery artifact')
   payload=api('/repos/'+repository+'/actions/artifacts/'+str(int(a['id']))+'/zip',raw=True)
   with zipfile.ZipFile(io.BytesIO(payload)) as z:
    info=z.getinfo('checkin-receipts.json')
    if info.file_size>65536:raise ValueError('Oversized recovered event data')
    body=json.loads(z.read(info))
   events=body.get('events',[])
   if not isinstance(events,list) or not 1<=len(events)<=100 or any(e.get('task')!=task or e.get('run')!=rid+':'+attempt for e in events):raise ValueError('Recovery source mismatch')
   # The collector validates the complete field whitelist and isolates the source token.
   send(events);recovered=True
  if not recovered and run.get('conclusion') in ['failure','cancelled','timed_out']:
   at=run.get('updated_at') or run.get('created_at');send([{'task':task,'status':'unknown','at':at,'run':rid+':'+attempt,'reason':'workflow_failure','account':'default','id':'workflow:'+rid+':'+attempt}])
def get_snapshot():
 with urllib.request.urlopen(BASE+'/api/checkin-board',timeout=20) as r:d=json.load(r)
 if d.get('schema')!=1 or not isinstance(d.get('items'),list):raise ValueError('Invalid public snapshot')
 latest=max((v['at'] for t in d['items'] for v in t.get('records',{}).values()),default='')
 d['at']=dt.datetime.fromisoformat(latest).astimezone(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M:%S') if latest else ''
 return d
def render(text,snapshot):
 today=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat();labels={'success':'签到成功','already':'今日已签到','failed':'失败','partial':'部分异常','unconfigured':'待配置','skipped':'已暂停 / 跳过','unknown':'结果未确认'}
 lines=[START,'## 星枢 · 签到结果','',f'[打开实时签到日历]({BASE}/checkins/) · 北京时间 · 仅展示脱敏回执','', '| 来源与计划 | 任务 | 今日结果 | 最近完成时间 |','|---|---|---|---|']
 for t in snapshot['items']:
  record=t.get('records',{}).get(today,{});code=record.get('code');at=record.get('at');when=dt.datetime.fromisoformat(at).astimezone(dt.timezone(dt.timedelta(hours=8))).strftime('%H:%M:%S') if at else '—';label=labels.get(code,'待回执')
  if len(record.get('accounts',[]))>1:label+='（'+str(len(record['accounts']))+'个账号）'
  lines.append('| '+t['source']+' | '+t['name']+' | '+label+' | '+when+' |')
 lines+=['','上报失败不等于签到失败；配置检查不算签到成功。实时页面每分钟刷新，仓库快照在Actions完成后及每30分钟更新。',END];block='\n'.join(lines)
 if START in text and END in text:
  a=text.index(START);b=text.index(END)+len(END);return text[:a]+block+text[b:]
 return text.rstrip()+'\n\n'+block+'\n'
def publish(repository,snapshot):
 root='/repos/'+repository;content=json.dumps(snapshot,ensure_ascii=False,indent=2,sort_keys=True)+'\n'
 for attempt in range(3):
  head=api(root+'/git/ref/heads/main')['object']['sha'];parent=api(root+'/git/commits/'+head);readme=api(root+'/contents/README.md?ref='+head);original=base64.b64decode(readme['content']).decode();updated=render(original,snapshot)
  try:prior=base64.b64decode(api(root+'/contents/data/checkins.json?ref='+head)['content']).decode()
  except urllib.error.HTTPError as e:
   if e.code!=404:raise
   prior=''
  if prior==content and original==updated:print('看板快照没有新结果，未生成重复提交');return
  tree=api(root+'/git/trees','POST',{'base_tree':parent['tree']['sha'],'tree':[{'path':'data/checkins.json','mode':'100644','type':'blob','content':content},{'path':'README.md','mode':'100644','type':'blob','content':updated}]});commit=api(root+'/git/commits','POST',{'message':'docs: synchronize sanitized check-in receipts','tree':tree['sha'],'parents':[head]})
  try:api(root+'/git/refs/heads/main','PATCH',{'sha':commit['sha'],'force':False});print('README和脱敏JSON快照已同步');return
  except urllib.error.HTTPError as e:
   if e.code not in [409,422] or attempt==2:raise
   time.sleep(1)
def main():
 try:
  repo=os.getenv('GITHUB_REPOSITORY','danielgzd/MyAutoScript');recover(repo);publish(repo,get_snapshot());return 0
 except Exception:print('看板同步未完成；未输出凭证或原始任务日志，下轮会重试');return 1
if __name__=='__main__':raise SystemExit(main())
