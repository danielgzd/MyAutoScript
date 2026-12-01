# 中国移动每日签到（Loon）

中国移动 App 签到页的每日签到，集成于「星枢 · 自动化插件」和「星枢 · 自动化控制台」。GitHub仅保存源码，不通过GitHub Actions运行。

- 源码：`scripts/loon-cmcc-checkin.js`
- 单项插件：`plugins/cmcc.lnplugin`
- 单项BoxJS：`boxjs/cmcc.boxjs.json`
- 综合订阅：`plugins/signin.lnplugin`、`boxjs/signin.boxjs.json`
- 验证：`node tests/cmcc.test.js`

更新原有服务器上的综合Loon插件和BoxJS订阅即可，无需新增重复订阅。需启用Loon MitM并信任证书，域名为`wx.10086.cn`。首次在中国移动App登录后打开签到页面，脚本自动捕获请求Cookie及成功响应的Set-Cookie，保存到Loon本机；不要发送、导出或发布凭证。凭证失效时重新登录并进入签到页。

定时每天08:35执行，09:35和12:35补查，按设备本地时区；北京时间需要设备时区为Asia/Shanghai。Loon需保持启用并能够联网。另有“移动手动签到”“移动通知测试”入口。通知API调用成功不代表手机已展示通知。

BoxJS可开关自动签到和通知，查看最近捕获时间、捕获状态、签到结果。为避免误覆盖，不提供可编辑Cookie输入框。凭证不回传服务器，服务器只托管脚本与订阅。

## 抓包整理：2026-12-01

| 用途 | 方法与接口 | 请求体 |
| --- | --- | --- |
| 登录资料/凭证捕获 | POST `https://wx.10086.cn/qwhdhub/api/mark/user/info` | App生成，脚本仅被动捕获 |
| 查询签到状态 | POST `https://wx.10086.cn/qwhdhub/api/mark/mark31/markstatus` | `{}` |
| 今日签到 | POST `https://wx.10086.cn/qwhdhub/api/mark/mark31/domark` | `{"date":"YYYYMMDD"}`，按北京时间当天生成 |

请求头包括Cookie、`login-check: 1`、JSON Content-Type以及App User-Agent。抓包请求Cookie仅有防护Cookie，而成功响应Set-Cookie提供`QWHD_SESSION_TOKEN`及路由Cookie，因此只复制请求Cookie不足以独立签到。脚本合并两者，并保留后续响应刷新后的会话Cookie。不保存登录URL中的票据或手机号。

响应业务成功为`code="SUCCESS"`且`success=true`。以`data.markstatus`中今天的`status="1"`核验签到；`"0"`为未签到。抓包domark返回`status="PRIZE_NO_CONFIG"`、提示“未配置对应奖品”，但后续签到状态从0变1，因此奖品提示不能直接当作签到失败。

只执行签到和状态查询，不执行任务、领奖、抽奖、补签、充值或购买。提交前先查状态，已签到不重复提交。提交超时后仍查询结果；未确认则记录为不确定，当天后续只查状态，不盲目重放签到。

## 验证范围

已从真实抓包整理接口，并使用其会话做只读查询，确认2026-12-01已签到；没有重复提交真实签到。源码在模拟Loon环境通过Cookie合并、登录错误、未知状态、超时核验和防重复等离线测试。手机端首次捕获和iOS定时唤醒仍需更新插件后确认。

## cmcc2 捕获排错

扩大到签到活动入口和mark API的请求、响应双阶段；支持数组、逗号及换行形式的Set-Cookie。HTML/跳转入口及请求阶段获取的会话先作为候选保存，通过只读签到状态查询后才替换有效凭证。候选失效时回退原凭证。新增“移动捕获诊断”和BoxJS“最近捕获规则命中时间”，均不显示Cookie。

如果捕获状态一直为空，说明尚未命中规则；更新并启用Loon插件、确认MitM启用和证书受信任，再打开中国移动App的签到活动页。仅打开首页不保证发起该活动请求。其他响应脚本先匹配也可能阻止捕获，Loon每个请求仅选取首个匹配的响应脚本。

## 韩国服务器托管

Loon插件和BoxJS执行地址统一为 `https://proxy.231127.xyz:8443/scripts/loon/loon-cmcc-checkin.js?v=20261201-cmcc2`。此地址公开只读托管不含凭证的源码，不携带私人订阅Token；Cookie仍只保存在Loon本机。GitHub用于版本维护，不作为移动脚本的直接执行下载地址。
