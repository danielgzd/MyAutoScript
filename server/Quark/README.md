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

按用户要求使用 Loon，不使用 Mac 或 VPS 执行签到。曾创建的 Mac LaunchAgent 已卸载并移出启动目录，美国 VPS 的定时器也已停用。远端 Loon 生成配置已加入夸克插件。

插件：`https://proxy.231127.xyz:8443/scripts/quark/quark-sign.lnplugin`

BoxJS订阅：`https://proxy.231127.xyz:8443/scripts/quark/quark-sign.boxjs.json`

更新原有Loon远程配置，确认插件启用、MITM证书信任。打开夸克App网盘签到页获取参数，再手动执行一次“夸克每日签到”确认。每天08:10按手机本地时区执行；已签时静默，失败或签到领取成功时通知。手机后台调度及未来凭据有效期尚未验证。
