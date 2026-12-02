# 夸克网盘容量签到

只执行每日免费容量签到，不处理付费奖励、续费、转存、文件读写或其他活动。

## 工作机制

先 GET `drive-member.quark.cn/1/clouddrive/capacity/growth/info`，`data.cap_sign.sign_daily` 为 true 则静默跳过；明确为 false 才 POST 同目录 `sign`，JSON 为 `{"sign_cyclic":true}`。未知状态停止，失败不循环重试。

登录依据是 App 请求 URL 中的 kps/sign/vcode 等参数，不是普通 Cookie。保存完整查询参数与 User-Agent，不能只复制 kps。有效期未知，过期需重新捕获，不能永久自动登录。

## Loon 独立使用

导入 Raw 插件地址：

```
https://raw.githubusercontent.com/danielgzd/MyAutoScript/main/Loon/plugins/quark-sign.lnplugin
```

启用插件、MITM及证书信任，打开夸克 App → 网盘 → 签到页。捕获后保存在本机 QuarkSignSession，每日按手机本地时区08:10执行；成功或失败推送通知，已经签到静默。手机需允许Loon后台运行，定时执行不保证。

BoxJS 可选订阅 `BoxJS/quark-sign.boxjs.json` 的 Raw 地址，用于查看/管理会话，不向他人分享值。抓取会话只保存在手机，不会自动上传到VPS。

## VPS 独立使用

Python3标准库 + systemd。把 quark_sign.py 放入 /opt/quark-sign；将会话保存为 `/etc/quark-sign/session.json`（目录700、文件600），格式为 `url`、`ua` 两项。url 为捕获的完整sign接口地址。凭据文件绝不能放进仓库。

服务推荐 DynamicUser、LoadCredential=session.json:/etc/quark-sign/session.json、ProtectSystem=strict、ProtectHome=true、NoNewPrivileges=true。定时器 `OnCalendar=*-*-* 08:10:00 Asia/Shanghai`，`Persistent=true`、`RandomizedDelaySec=120`，关机错过后补执行。

状态：`systemctl status quark-sign.timer`。结果：`journalctl -u quark-sign.service`。停用：`systemctl disable --now quark-sign.timer`。

两种方式任选其一，避免重复调度。已签到查询会阻止常见重复提交，但不声称并发跨设备的绝对互斥。

## 验证范围

2026-12-02 使用用户提供抓包参数，真实GET查询业务码0、当天已签到；因此未在线重复POST。POST成功40MB来自原抓包。已用模拟测试验证未签到提交、已签到跳过、未知状态停止。后续定时首次领取结果和长期凭据有效性需持续运行确认。

## 本次用户实例部署

最终启用的是 Mac LaunchAgent `xyz.231127.quark-sign`，北京时间每日08:10，登录时也执行一次。安装位置为用户 Library/Application Support/QuarkSign；会话文件权限600、目录700，不在仓库中。2026-12-02实际运行返回 already_signed，退出码0。美国VPS到接口的网络不稳定，相关定时器已停用，避免双重调度。

Mac需在运行时开机并登录；睡眠错过的日历任务通常在唤醒后触发，不能保证关机期间签到。凭据失效需更新会话文件。查看任务：`launchctl print gui/$(id -u)/xyz.231127.quark-sign`；查看结果：用户 Library/Application Support/QuarkSign/result.log。停用用 launchctl bootout 卸载对应 LaunchAgents/xyz.231127.quark-sign.plist。
