#!/usr/bin/env python3
"""Quark sign-in; credentials file kept outside source control."""
import json,os,urllib.request
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo

def execute(session,request=None):
    def http(method,url,body=None):
        req=urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),method=method,headers={'User-Agent':session['ua'],'Referer':'https://pan.quark.cn/','Content-Type':'application/json'})
        with urllib.request.urlopen(req,timeout=20) as r:d=json.load(r)
        if d.get('code')!=0:raise ValueError('登录参数失效或接口拒绝，需要更新抓取参数')
        return d
    http=request or http
    info=http('GET',session['url'].replace('/growth/sign?','/growth/info?')+'&sign_cyclic=true')
    status=info.get('data',{}).get('cap_sign',{}).get('sign_daily')
    if status is True:return {'result':'already_signed'}
    if status is not False:raise ValueError('签到状态不明确，未提交签到')
    result=http('POST',session['url'],{'sign_cyclic':True})
    return {'result':'signed','rewardMB':result.get('data',{}).get('sign_daily_reward',0)/1048576}
if __name__=='__main__':
    credentials=Path(os.environ.get('CREDENTIALS_DIRECTORY','/etc/quark-sign'))/'session.json'
    try:result=execute(json.loads(credentials.read_text()))
    except Exception as e:result={'result':'failed','reason':str(e) if isinstance(e,ValueError) else type(e).__name__}
    result['time']=datetime.now(ZoneInfo('Asia/Shanghai')).isoformat()
    print(json.dumps(result,ensure_ascii=False))
    raise SystemExit(1 if result['result']=='failed' else 0)
