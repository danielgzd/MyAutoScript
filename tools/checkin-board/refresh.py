import json, datetime as dt
from pathlib import Path
import re

root = Path(__file__).resolve().parent
tz = dt.timezone(dt.timedelta(hours=8))
now = dt.datetime.now(tz)
logs = Path.home() / 'Library/Logs/WorkBuddyAutoSignin'
items = []
page = root / 'dashboard.html'
old = {}
if page.exists():
    seed = re.search(r'<script id="seed" type="application/json">(.*?)</script>', page.read_text())
    if seed:
        old = {t['id']: t.get('records', {}) for t in json.loads(seed[1])['items']}

def add(uid, name, source, note, file=None):
    records = old.get(uid, {})
    if file and (logs / file).is_file():
        path = logs / file
        stamp = dt.datetime.fromtimestamp(path.stat().st_mtime, tz)
        try:
            code = json.loads(path.read_text().strip().splitlines()[-1])['result']
            status, msg = {
                'CLAIMED': ('ok','领取成功'), 'ALREADY': ('ok','已签到'),
                'NETWORK': ('bad','网络不可达'), 'INACTIVE': ('unknown','活动未开放'),
                'AUTH_REJECTED': ('bad','登录已过期' if uid=='q' else '认证被拒绝 · HTTP 401')
            }.get(code, ('unknown','未识别的结果'))
            records[str(stamp.date())] = dict(status=status, note=stamp.strftime('%H:%M · ')+msg)
        except (ValueError, IndexError, KeyError, TypeError):
            pass
    items.append(dict(id=uid, name=name, source=source, note=note, records=records))

add('w','WorkBuddy','Mac · 00:05','暂无本机回执','signin.log')
add('q','Qoder CN','Mac · 10 / 11 / 15 / 19 / 23 时 05 分','暂无本机回执','qoder.log')
add('tb','百度贴吧','GitHub Actions · 08:00','请查看 GitHub Actions 或手动记录')
for uid, name, times in [('th','途虎养车','07:17'),('b','瓶子 / 瓶心','08:05 · 09:05 · 12:05'),('mi','小米社区','08:20'),('v','V2EX','08:40 · 12:40')]:
    add(uid,name,'Loon · '+times,'仅核实定时配置，等待手机回执')
seed = json.dumps(dict(items=items,at=now.strftime('%Y-%m-%d %H:%M')),ensure_ascii=False).replace('<',r'\u003c')
html = (root/'index.html').read_text().replace('{"items":[],"at":""}',seed)
page.write_text(html)
page.chmod(0o600)
