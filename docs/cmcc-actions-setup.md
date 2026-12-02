# 中国移动 GitHub Actions：待配置清单

当前仅准备工作流，**没有启用定时签到，也没有运行 Actions**。变量 `CMCC_ACTIONS_READY=false` 为第二道锁。文件只有 workflow_dispatch；提交源码不会触发此签到任务。贴吧和星枢现有任务不改动。

## 一、需要添加的 Secrets

仓库 Settings → Secrets and variables → Actions → New repository secret。请勿放进 Variables、源码、Issue、聊天或公开日志。

| Secret | 是否必需 | 获取方式 |
|---|---|---|
| CMCC_APP_TOKEN | 必填 | 中国移动App签到页登录请求 `wx.10086.cn/qwhdsso/appTokenLogin` 的JSON请求体 `token` 完整值，通常包含JSESSIONID、UID等。不是QWHD_SESSION_TOKEN，也不是整个请求体 |
| CMCC_PHONE | 必填 | 本人中国移动11位手机号，与登录模板同一账号 |
| CMCC_PROVINCE_CODE | 必填 | 同一appTokenLogin请求体的provinceCode，保持原字符串，勿套用作者默认地区 |
| CMCC_CITY_CODE | 必填 | 同一请求体的cityCode，保留前导零 |
| CMCC_SESSION_TEMPLATE | 必填 | 原生autoLogin请求的解密JSON模板，包含tel/xk/t/reqBody.cellNum等，用下面工具离线提取 |
| CMCC_BARK_URL | 建议 | 本人Bark设备完整推送地址。单独设置移动通知，不复用贴吧Secret，不公开设备密钥。留空则只有工作流退出状态 |

2026-12-02检查时，上述移动Secret均未配置。已有142/143两个zip里未找到appTokenLogin或原生autoLogin请求，因此无法从这两份文件补齐。

## 二、一次抓齐

1. 开启抓包，过滤 `wx.10086.cn` 与 `client.app.coc.10086.cn`，确认HTTPS解密及证书信任。
2. 中国移动App完全退出后冷启动，正常登录；需要时本人完成短信登录。
3. 进入“签到领流量/话费”页面，找到 `/qwhdsso/appTokenLogin?sid=...` 请求，读取上表的token、省、市。
4. 找到 `/biz-orange/LN/uamonekeylogin/autoLogin` 请求。只打开签到页不一定会触发原生登录；需要从App冷启动/登录链路获取。
5. 导出原始HAR（带请求体），保存在自己设备上。HAR含账号凭据，不提交仓库。不同抓包工具的原始zip不能直接改扩展名当作HAR。
6. 使用下面离线工具从HAR提取模板。模板不可自己拼造xk/cellNum，也不能把活动Cookie填进来。

## 三、本机离线提取，不执行签到

需要Python3、Git。先下载固定的上游版本并安装依赖；这一步没有配置任何定时任务。

```sh
git clone https://github.com/danielgzd/MyAutoScript.git
cd MyAutoScript
git clone https://github.com/mli84/cmcc-auto-checkin.git ../cmcc-upstream
git -C ../cmcc-upstream checkout 436fecf4f400771c1e951e092410cfb3dd710dab
python3 -m venv ../cmcc-tools-venv
../cmcc-tools-venv/bin/pip install -r ../cmcc-upstream/requirements.txt
../cmcc-tools-venv/bin/python tools/cmcc/prepare_session.py \
  --upstream ../cmcc-upstream \
  --har /绝对路径/移动登录.har \
  --output /绝对路径/cmcc-session.private.json
```

输出权限600，文件只包含模板，不打印模板值、不发送请求。将文件完整内容填入 CMCC_SESSION_TEMPLATE；其余Secret按表填写。不要只填外层profile，也不要加入Markdown代码围栏。

若使用GitHub CLI，可直接从文件添加模板：

```sh
gh secret set CMCC_SESSION_TEMPLATE --repo danielgzd/MyAutoScript < /绝对路径/cmcc-session.private.json
```

## 四、全部齐全后才执行

不要提前运行。配置结构检查不能证明登录可用。全部Secret补齐后告诉维护者，由维护者核对并将仓库变量 CMCC_ACTIONS_READY 改为true。

首次手动执行工作流“中国移动签到（待配置）”：mode=inspect、confirm_ready=true。只读检查不签到不领奖，但会建立/更新登录会话。

只有首次查询和通知验证通过后，才选择 mode=sign。当前sign仅普通签到和累计奖励，不开启游戏、评价、积分兑换、秒杀、付费或卡券核销。后续再添加每日定时触发，并关闭Loon里同号的重复定时任务。没有两个地方同时跑。

上游固定版本在每次任务中单独检出，运行依赖不经过Loon。日志不上传上游原始输出；凭据、JWT缓存、profile只留在一次性runner中，不提交Git、不上传Artifact、不缓存。跨运行会话依赖原生模板重新签发，不假装临时JWT会自动永久保存。

## 五、维护与边界

- 登录模板中的t上游报告约30天有效，App重登可能使其提前作废；此期限不是保证，到期后重抓并更新Secret。
- Actions调度可能延迟，适合每日签到，不适合准点抢券。
- 云端出口可能导致TLS/地区/登录校验失败，需首次inspect实测。
- 小米App参考项目仍有登录验证问题，未配置其Actions；小米微信小程序继续由星枢管理。
- 上游源码及来源：https://github.com/mli84/cmcc-auto-checkin 。工作流固定commit，后续升级需复核，不自动追随main。
