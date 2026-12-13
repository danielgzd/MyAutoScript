# V2EX 多账号签到（Loon / BoxJS）

执行地址：https://proxy.231127.xyz:8443/scripts/loon/loon-v2ex-checkin.js?v=20261212-v2ex1

已合并进星枢综合订阅：`plugins/signin.lnplugin`、`boxjs/signin.boxjs.json`。更新原服务器上的 Loon 插件及 BoxJS 订阅即可。独立入口为 `plugins/v2ex.lnplugin`、`boxjs/v2ex.boxjs.json`，不要与综合插件重复启用。

## 登录与自动捕获

1. 开启 Loon 插件、MitM，并信任证书。新增的解密域名仅为 `v2ex.com` 和 `www.v2ex.com`。
2. 在浏览器正常登录账号，并进入 https://v2ex.com/mission/daily 。验证码或二步验证由用户在浏览器完成。脚本不读取密码、不模拟登录表单。
3. 脚本仅从成功 HTML 页面的顶部用户导航识别用户名，将请求 Cookie 与响应 Set-Cookie 配对保存；匿名页面、静态资源和失败响应不会覆盖已有账号。
4. 多账号可使用独立浏览器或浏览器配置分别保持登录。重复捕获同一用户名更新该账号，捕获其他用户名新增账号。主动退出登录可能使服务端登录态失效，保存 Cookie 不能保证永久有效。仅使用 API Token 的客户端不等同于网站 Cookie，首次应使用网页登录。

BoxJS 显示已捕获用户名、捕获状态与每账号结果，不需要手填 Cookie。凭证仅存 Loon 本机；勿分享存储导出。暂停账号填用户名，多个用逗号分隔；移除账号同样填用户名后运行一次手动签到，处理后字段清空。移除仅删除本机凭证，不删除网站账号。

## 每日任务

设备本地时间每天08:40签到、12:40补查；需Loon保持启用。每账号分别访问 `/mission/daily`，取得新鲜签到 once，通过 `/mission/daily/redeem?once=...` 领取后复查已领取状态。登录 once 与签到 once 不混用。只领取每日奖励，不发帖、回复或点赞。

每个账号使用独立 Cookie，禁用HTTP客户端共享Cookie罐。每次读取页面均核对用户名，出现账号不符时停止该账号。一账号登录失效或网络失败不影响其他账号。已核验成功账号当天的自动任务跳过；提交结果不确定且令牌未更新时不重放。通知汇总每个账号结果。遇站点验证页面或Cookie失效时，需要在浏览器正常访问或重新登录，脚本不绕过验证。

## 代码来源与验证边界

这是本仓库独立编写的Loon实现，协议参考V2EX每日奖励页面和 [Daily-Bonus参考实现](https://github.com/jckling/Daily-Bonus/blob/master/checkin/v2ex.py)。实际匿名登录页观察到动态表单字段名及once，因此没有采用固定用户名/密码字段模拟登录。

本机运行 `node tests/v2ex.test.js` 验证多账号隔离、捕获去重、错误响应、账号不匹配、暂停/移除、重定向和不确定结果等。部署可验证脚本托管与订阅结构；没有用户真实账号的手机端捕获及实签结果，不能声称已实签成功。

移动和夸克已从综合Loon及BoxJS移除；独立插件也不再定义任务。其历史源码和设备上的旧凭证不自动删除。现有小米、瓶子、途虎、联通配置保留。V2EX不接入GitHub Actions。
