# 星枢登录续期更新 · 2026-12-02

## 中国移动

参考协议：[mli84/cmcc-auto-checkin](https://github.com/mli84/cmcc-auto-checkin/blob/main/cmcc_sign.py)。独立实现Loon版本，未复制Python业务代码。

新增appTokenLogin请求/成功响应配对捕获，保存本机请求模板和新JWT。签到查询失败时，尝试GET登录入口提取新sid；优先JWT兑换，失败仅回退一次App票据；获取新活动Cookie后重新查询，确认未签才提交。所有跳转限定https://wx.10086.cn的qwhdsso/qwhdhub路径，不外传票据。保留签到提交锁和提交后复查。

更新Loon远程配置和星枢插件，然后重新进入移动App的签到页完成一次登录跳转。仅有旧QWHD_SESSION_TOKEN不足以自动兑换。BoxJS控制台新增自动续期状态。服务器若拒绝JWT且App票据也失效，会提示重新登录，不保证永久免抓包。没有移植原生autoLogin加密协议。

## 小米社区微信小程序

改为合并成功响应中的Set-Cookie，保存wx_vip_serviceToken与wx_vip_ph的最新配对；后续请求返回新Cookie时也写回。保持只执行微信签到，不切换成App签到，不存账号密码。

参考[purear/Xiaomi-Community-AutoTask](https://github.com/purear/Xiaomi-Community-AutoTask/blob/main/xiaomi.py)使用的是miui_vip账号登录，和当前wx_vip渠道不同。此次没有伪造微信登录，也没有实现已失效凭据的完整重新登录。若服务器不下发轮换Cookie，旧凭据仍会到期，届时需重新打开小程序。要完成自动重新登录，还需要真实小程序登录/续期链路证据。

## 验证

已用模拟验证JWT成功、JWT失败回退App票据、SSO Cookie透传、新活动Cookie和JWT保存、小米响应Cookie配对轮换；语法检查通过。没有读取用户手机本机凭据，尚未验证真实JWT续期、微信重新登录或跨日稳定性。测试通过不等于手机已自动续期。
