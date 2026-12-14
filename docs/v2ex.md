# V2EX多账号签到与临时凭证捕获

日常签到插件不解密V2EX。Cookie捕获为独立插件 `plugins/v2ex-capture.lnplugin`，完整Loon配置预置但默认关闭。

1. 保持临时捕获插件关闭，在Safari正常登录。
2. 临时启用捕获插件（需要已受信任的Loon MitM证书）。
3. 刷新 https://v2ex.com/mission/daily ，收到凭证更新通知后关闭临时捕获插件。
4. 多账号分别登录和捕获，BoxJS查看已保存账号。签到插件08:40执行、12:40补查。

只捕获奖励页HTML，不读取登录POST或验证码，不修改网页。启用捕获插件仍会对该域名解密，如验证页面异常立即关闭捕获插件；无法保证所有设备及站点风控均兼容。凭证只保存在Loon本机，不上传仓库或服务器。

参考审阅：https://github.com/mskatoni/v2ex-max-helper 。借鉴Cookie作用域校验及非空A2校验原则，独立实现Loon兼容逻辑；未引入阅读、Bot或保活任务。原项目初次Cookie亦需导入，不提供Loon自动登录。
