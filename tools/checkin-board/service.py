"""Authenticated, source-isolated receipt collector. No cookies or raw logs accepted."""
import datetime as dt,hashlib,hmac,json,os,re,sqlite3,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from contextlib import contextmanager
UTC=dt.timezone.utc;CST=dt.timezone(dt.timedelta(hours=8))
STATUSES={'success','already','failed','partial','unconfigured','skipped','unknown'}
LABELS={'success':'签到成功','already':'今日已签到','failed':'签到失败','partial':'部分异常','unconfigured':'待配置','skipped':'已暂停或跳过','unknown':'结果未确认'}
REASONS={'business','no_receipt','workflow_failure','workflow_cancelled','missing_credentials','disabled','concurrent','cached','schema','network','inspect'}
CATALOG=json.loads((Path(__file__).parent/'catalog.json').read_text());TASKS={x['id']:x for x in CATALOG}
def stamp(value):
 if not isinstance(value,str):raise ValueError('Invalid timestamp')
 d=dt.datetime.fromisoformat(value.replace('Z','+00:00'))
 if d.tzinfo is None:raise ValueError('Timezone required')
 now=dt.datetime.now(UTC)
 if d>now+dt.timedelta(minutes=5) or d<now-dt.timedelta(days=90):raise ValueError('Timestamp outside retention')
 return d.astimezone(UTC).isoformat(timespec='milliseconds')
def validate(event,source):
 if not isinstance(event,dict) or set(event)-{'task','status','at','id','account','run','reason','metrics'}:raise ValueError('Unexpected fields')
 task=event.get('task');state=event.get('status')
 if task not in TASKS or TASKS[task]['source']!=source or state not in STATUSES:raise ValueError('Source/task/status mismatch')
 at=stamp(event.get('at'));account=event.get('account','default');run=event.get('run','');reason=event.get('reason','business')
 if not isinstance(account,str) or not re.fullmatch(r'(?:default|a[0-9a-f]{8,64}|account-[0-9]{1,4})',account):raise ValueError('Account alias must be anonymous')
 if not isinstance(run,str) or len(run)>100 or not re.fullmatch(r'[A-Za-z0-9_.:-]*',run):raise ValueError('Invalid run id')
 if reason not in REASONS:raise ValueError('Invalid reason')
 metrics=event.get('metrics',{})
 if not isinstance(metrics,dict) or set(metrics)-{'success','already','failed','total'} or any(type(v) is not int or not 0<=v<=100000 for v in metrics.values()):raise ValueError('Invalid metrics')
 if metrics and (set(metrics)!={'success','already','failed','total'} or sum(metrics[k] for k in ['success','already','failed'])!=metrics['total']):raise ValueError('Inconsistent metrics')
 eid=event.get('id') or hashlib.sha256(json.dumps([source,task,at,account,run,state],separators=(',',':')).encode()).hexdigest()
 if not isinstance(eid,str) or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,160}',eid):raise ValueError('Invalid event id')
 return dict(task=task,status=state,at=at,id=source+':'+eid,account=account,run=run,reason=reason,metrics=metrics)
class Store:
 def __init__(self,path):
  self.path=str(path);self.lock=threading.Lock()
  with self.connect() as db:db.execute('CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, task TEXT, account TEXT, at TEXT, body TEXT)');db.execute('CREATE INDEX IF NOT EXISTS event_time ON events(at)')
 @contextmanager
 def connect(self):
  connection=sqlite3.connect(self.path,timeout=20)
  try:
   with connection:yield connection
  finally:connection.close()
 def add(self,events,source):
  clean=[validate(e,source) for e in events]
  with self.lock,self.connect() as db:
   for e in clean:db.execute('INSERT OR IGNORE INTO events VALUES (?,?,?,?,?)',(e['id'],e['task'],e['account'],e['at'],json.dumps(e,separators=(',',':'))))
   cutoff=(dt.datetime.now(UTC)-dt.timedelta(days=90)).isoformat(timespec='milliseconds');db.execute('DELETE FROM events WHERE at < ?',(cutoff,))
  return len(clean)
 def snapshot(self):
  with self.connect() as db:events=[json.loads(row[0]) for row in db.execute('SELECT body FROM events ORDER BY at,id')]
  now=dt.datetime.now(CST);grouped={}
  for e in events:
   day=dt.datetime.fromisoformat(e['at']).astimezone(CST).date().isoformat();grouped.setdefault((e['task'],day),{})[e['account']]=e
  items=[]
  for task in CATALOG:
   records={}
   for (tid,day),members in grouped.items():
    if tid!=task['id']:continue
    recent=list(members.values());states=[e['status'] for e in recent]
    if all(s in {'success','already'} for s in states):state='already' if all(s=='already' for s in states) else 'success'
    elif any(s in {'failed','partial'} for s in states):state='partial' if len(set(states))>1 else states[0]
    elif len(set(states))==1:state=states[0]
    else:state='unknown'
    at=max(e['at'] for e in recent);when=dt.datetime.fromisoformat(at).astimezone(CST);flag='ok' if state in {'success','already'} else 'bad' if state in {'failed','partial'} else 'unknown'
    note=when.strftime('%H:%M:%S')+' · '+LABELS[state]
    if len(recent)>1:note+=' · '+str(len(recent))+' 个账号'
    metrics=recent[-1].get('metrics',{})
    if metrics:note+=f" · 成功{metrics['success']} / 已签{metrics['already']} / 异常{metrics['failed']}"
    records[day]={'status':flag,'code':state,'at':at,'note':note,'accounts':[{'id':e['account'],'code':e['status'],'at':e['at']} for e in sorted(recent,key=lambda e:e['account'])], 'runs':sorted({e['run'] for e in recent if e['run']})}
   items.append({'id':task['id'],'name':task['name'],'source':task['plan'],'platform':task['source'],'note':'等待真实执行回执；任务配置不代表已签到','records':records})
  return {'schema':1,'timezone':'Asia/Shanghai','at':now.strftime('%Y-%m-%d %H:%M:%S'),'items':items}
class Handler(BaseHTTPRequestHandler):
 server_version='CheckinBoard/1'
 def log_message(self,*args):pass  # no Authorization, URLs or payloads in access logs
 def send_json(self,status,obj,public=False):
  b=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(b)))
  if public:self.send_header('Access-Control-Allow-Origin','*')
  self.end_headers();self.wfile.write(b)
 def do_GET(self):
  if self.path.split('?',1)[0]=='/api/checkin-board':return self.send_json(200,self.server.store.snapshot(),True)
  if self.path=='/health':return self.send_json(200,{'ok':True})
  self.send_json(404,{'ok':False})
 def do_POST(self):
  if self.path!='/api/checkin/events':return self.send_json(404,{'ok':False})
  auth=self.headers.get('Authorization','');source=None
  for name,token in self.server.tokens.items():
   if hmac.compare_digest(auth.encode('utf-8'),('Bearer '+token).encode('utf-8')):source=name
  if source is None:return self.send_json(401,{'ok':False})
  try:
   n=int(self.headers.get('Content-Length','0'))
   if not 0<n<=65536:return self.send_json(413,{'ok':False})
   body=json.loads(self.rfile.read(n));events=body.get('events') if isinstance(body,dict) and set(body)=={'events'} else None
   if not isinstance(events,list) or not 1<=len(events)<=100:raise ValueError('Invalid batch')
   count=self.server.store.add(events,source);self.send_json(200,{'ok':True,'accepted':count})
  except (ValueError,TypeError,KeyError,json.JSONDecodeError):self.send_json(400,{'ok':False,'error':'Invalid sanitized receipt'})
  except Exception:self.send_json(500,{'ok':False})
def main():
 os.umask(0o077);config=json.loads(Path(os.environ.get('CHECKIN_BOARD_CONFIG','/etc/checkin-board/config.json')).read_text());server=ThreadingHTTPServer(('127.0.0.1',int(config.get('port',8792))),Handler);server.tokens=config['tokens'];server.store=Store(config['database']);server.serve_forever()
if __name__=='__main__':main()
