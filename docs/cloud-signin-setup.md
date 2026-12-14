# 移动与夸克部署

Loon：QxSignUp全国版移动每日签到已接入星枢签到，08:23执行；凭证捕获在独立星枢凭证·中国移动插件，获取后关闭。仅每日签到。BoxJS新增中国移动配置，参数仅保存在Loon本机。

GitHub Actions：中国移动08:35，夸克08:50（北京时间）。未配置Secrets时明确跳过，无网络请求。workflow_dispatch默认validate；inspect只查询，sign才签到。两端移动都会先查询是否已签到，避免重复领取。

仓库Settings → Secrets and variables → Actions需要：
- CMCC_APP_TOKEN：移动捕获参数中的sso.token（不是整份JSON）。
- CMCC_PHONE：移动手机号。
- CMCC_PROVINCE_CODE / CMCC_CITY_CODE：捕获参数中的sso.provinceCode / sso.cityCode，不要套用示例地区。
- COOKIE_QUARK：user=自定义别名; kps=...; sign=...; vcode=...; 多账号换行分隔。不是只填写网页版Cookie。

不要在聊天或公开仓库发送凭证。配置齐全后先手动运行inspect，确认后再sign。失败初始执行后最多重跑三次，达到上限用已有BARK_URL_TIEBA_QIANDAO通知并停止本轮。解释：未配置时工作流可成功结束，但摘要明确写待配置，不代表签到成功。

依赖环境按Python版本、runner镜像、依赖文件哈希缓存；凭证和移动JWT不放Actions缓存。源码固定在本仓库vendor，不在每次运行下载上游。

夸克凭证助手：Loon完整配置包含星枢凭证·夸克网盘（默认关闭），只获取参数，不执行签到。临时启用并打开App网盘签到页，在BoxJS读取COOKIE_QUARK后关闭。GitHub Secrets不会从Loon自动同步，需要本人在GitHub安全页面填写。
