"""Refresh local dashboard from live receipts and safe local observations."""
import datetime as dt,json,os,re,urllib.request
from pathlib import Path
from mac_reporter import read_events,check_disk
check_disk()
root=Path(__file__).resolve().parent;os.umask(0o077);tz=dt.timezone(dt.timedelta(hours=8));now=dt.datetime.now(tz)
try:
 with urllib.request.urlopen('https://proxy.231127.xyz:8443/api/checkin-board',timeout=12) as response:seed=json.load(response)
except Exception:
 seed={'items':[],'at':''};page=root/'dashboard.html'
 if page.exists():
  m=re.search(r'<script id="seed" type="application/json">(.*?)</script>',page.read_text())
  if m:seed=json.loads(m[1])
 if not seed['items']:
  seed['items']=[dict(id=t['id'],name=t['name'],source=t['plan'],note='等待真实执行回执',records={}) for t in json.loads((root/'catalog.json').read_text())]
for task,paths in [('mac.workbuddy',[Path.home()/'Library/Application Support/workbuddy-auto-signin/logs/signin.log',Path.home()/'Library/Logs/WorkBuddyAutoSignin/signin.log']),('mac.qoder',[Path.home()/'Library/Logs/WorkBuddyAutoSignin/qoder.log'])]:
 item=next((i for i in seed['items'] if i['id']==task),None)
 if not item:continue
 for path in paths:
  for e in read_events(path,task):
   when=dt.datetime.fromisoformat(e['at']).astimezone(tz);day=when.date().isoformat();prior=item['records'].get(day,{})
   if prior.get('at','')>e['at']:continue
   status='ok' if e['status'] in ['success','already'] else 'bad' if e['status']=='failed' else 'unknown'
   item['records'][day]={'at':e['at'],'status':status,'code':e['status'],'note':when.strftime('%H:%M:%S')+' · 本机真实日志回执'}
seed['at']=now.strftime('%Y-%m-%d %H:%M:%S');encoded=json.dumps(seed,ensure_ascii=False).replace('<',r'\u003c');html=(root/'index.html').read_text().replace('{"items":[],"at":""}',encoded);page=root/'dashboard.html';page.write_text(html);page.chmod(0o600);print('签到日历已刷新：'+str(page))
