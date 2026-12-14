"""Observe Mac sign-in logs; never execute sign-ins, read credentials or upload logs."""
import datetime as dt,hashlib,json,os,sys,urllib.request,plistlib,subprocess
from pathlib import Path
from report import send
UTC=dt.timezone.utc;CST=dt.timezone(dt.timedelta(hours=8))
MAP={'CLAIMED':'success','ALREADY':'already','NETWORK':'failed','INACTIVE':'skipped','AUTH_REJECTED':'failed','NO_AUTH':'unconfigured','UNEXPECTED_ENDPOINT':'failed','TIMEOUT':'failed','ERROR':'failed','FORBIDDEN':'failed','DEFERRED':'unknown'}
def read_events(path,task):
 path=Path(path)
 if not path.is_file():return []
 if any(s in str(path.resolve()) for s in ['/Library/Mobile Documents/','/Library/CloudStorage/']):return []
 with path.open('rb') as f:
  f.seek(max(0,path.stat().st_size-1024*1024));text=f.read().decode('utf-8',errors='replace')
 events=[]
 for line in text.splitlines():
  try:
   entry=json.loads(line[line.index('{'):]);code=entry.get('result')
   if not isinstance(code,str):continue
   raw=entry.get('time') or entry.get('completed_at')
   if not raw:continue  # file mtime is not an execution timestamp
   at=dt.datetime.fromisoformat(raw.replace('Z','+00:00'))
   if at.tzinfo is None:continue
   if at<dt.datetime.now(UTC)-dt.timedelta(days=14):continue
   at=at.astimezone(UTC).isoformat();state=MAP.get(code,'unknown');eid=hashlib.sha256((task+at+state).encode()).hexdigest()
   events.append({'task':task,'status':state,'at':at,'id':eid,'account':'default','reason':'missing_credentials' if code=='NO_AUTH' else 'business'})
  except (ValueError,KeyError,TypeError):continue
 return events

def check_disk():
 if sys.platform!='darwin':return
 expected=os.environ.get('CHECKIN_EDISK_UUID','CEB48A5E-2903-4AAD-8E6A-5281C89D1DD8')
 p=subprocess.run(['diskutil','info','-plist','/Volumes/EDisk'],capture_output=True)
 if p.returncode or plistlib.loads(p.stdout).get('VolumeUUID')!=expected:raise RuntimeError('External storage unavailable')
def dispatch_changes(config):
 if not config.get('dispatch_updates'):return
 # Existing local gh authorization stays in the Mac keychain/config; never copied to VPS.
 marker=Path(config['state']).with_name('repository-sync.json')
 try:
  with urllib.request.urlopen('https://proxy.231127.xyz:8443/api/checkin-board',timeout=10) as response:feed=json.load(response)
  fingerprint=hashlib.sha256(json.dumps(feed['items'],sort_keys=True,separators=(',',':')).encode()).hexdigest()
  if marker.exists() and json.loads(marker.read_text()).get('fingerprint')==fingerprint:return
  child_env=os.environ.copy();child_env['GH_PROMPT_DISABLED']='1'
  done=subprocess.run(['/opt/homebrew/bin/gh','workflow','run','checkin-board.yml','--repo','danielgzd/MyAutoScript'],env=child_env,capture_output=True,timeout=20)
  if done.returncode:raise RuntimeError('dispatch')
  tmp=marker.with_suffix('.tmp');tmp.write_text(json.dumps({'fingerprint':fingerprint,'at':dt.datetime.now(UTC).isoformat()}));tmp.chmod(0o600);tmp.replace(marker);print('检测到新回执，已请求仓库同步；未执行签到')
 except Exception:print('仓库即时同步未确认，保留已有记录并等待后续补偿')

def main():
 check_disk()
 os.umask(0o077);config_path=Path(os.environ.get('CHECKIN_MAC_CONFIG',str(Path.home()/'.config/checkin-board/mac.json')));config=json.loads(config_path.read_text());state_path=Path(config['state']);seen=set()
 if state_path.exists():
  try:seen=set(json.loads(state_path.read_text()).get('sent',[]))
  except (ValueError,TypeError):pass
 events=[]
 for source in config['logs']:events+=read_events(source['path'],source['task'])
 events=[e for e in events if e['id'] not in seen]
 for start in range(0,len(events),100):
  batch=events[start:start+100]
  try:send(batch,token=config['token'])
  except Exception:print('Mac回执暂未送达，下轮重试；未执行签到');return 1
  seen.update(e['id'] for e in batch)
  state_path.parent.mkdir(parents=True,exist_ok=True);tmp=state_path.with_suffix('.tmp');tmp.write_text(json.dumps({'sent':sorted(seen)[-5000:]}));tmp.chmod(0o600);tmp.replace(state_path)
 dispatch_changes(config)
 print('Mac签到回执新增 '+str(len(events))+' 条；日志原文未上传');return 0
if __name__=='__main__':raise SystemExit(main())
