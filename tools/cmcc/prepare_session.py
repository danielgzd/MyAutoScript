"""Offline HAR importer; no login or sign-in requests. Use upstream CLI module."""
import argparse, sys, json, os
from pathlib import Path
p = argparse.ArgumentParser()
p.add_argument('--har', required=True)
p.add_argument('--upstream', required=True)
p.add_argument('--output', required=True)
a = p.parse_args()
out = Path(a.output).expanduser()
if out.exists():
    raise SystemExit('输出已存在，停止避免覆盖')
sys.path.insert(0, str(Path(a.upstream).resolve()))
import cmcc_session
profile = cmcc_session.load_profile_from_har(a.har)
t = profile['template']
fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 384)
with os.fdopen(fd, 'w') as f:
    json.dump(t, f, ensure_ascii=False, indent=2)
print('登录模板已写入受限权限文件；未发起登录或签到请求。请勿提交文件或将内容发送到聊天。')
