"""Run pinned upstream once; never expose its raw credential-bearing logs."""
import os,subprocess,sys
from pathlib import Path
root=Path(os.environ['CMCC_UPSTREAM_DIR']).resolve()
mode=os.environ.get('CMCC_RUN_MODE','inspect')
if mode not in ['inspect','sign']:raise SystemExit('未知模式')
args=[sys.executable,str(root/'cmcc_sign.py')]
if mode=='inspect':args+=['--dry-run','--no-claim']
env=os.environ.copy()
# Force cwd-local caches to ephemeral runner space; never upload them.
r=subprocess.run(args,cwd=root,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
summary='中国移动：'+('只读检查' if mode=='inspect' else '签到及累计奖励')+'流程退出码 '+str(r.returncode)
print(summary)
print('为保护登录票据，不输出上游原始日志；具体业务结果请查看配置的Bark通知。')
if os.environ.get('GITHUB_STEP_SUMMARY'):
 with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write(summary+'\n\n退出码0不等于所有奖励均到账，仍需核对首次运行结果。\n')
raise SystemExit(r.returncode)
