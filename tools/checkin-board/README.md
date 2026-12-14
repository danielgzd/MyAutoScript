# 星枢 · 签到日历

实时页面：https://proxy.231127.xyz:8443/checkins/

同一看板展示 Mac mini、Loon 和 GitHub Actions 的真实任务回执。Loon及GitHub任务结束后立即上报；Mac 每60秒读取新增业务日志并上报。页面每分钟刷新，也可手动刷新。README和 `data/checkins.json` 在Actions结束后同步；Mac观察器检测到新回执时也会触发同步，另有每30分钟定时补偿。

## 结果的含义

- 成功 / 今日已签到：脚本已取得业务确认，不能仅根据HTTP200或工作流绿色判定。
- 部分异常：多个账号或贴吧计数中既有完成也有异常。
- 待配置、已暂停、结果未确认：分别显示，不充当成功。
- 待回执：该任务当天尚无真实记录，不根据计划时间伪造结果。
- 通知测试、凭证捕获、配置验证及只读检查不会生成签到成功回执。

## 接入与权限

`service.py` 和 `catalog.json` 部署在韩国服务器，仅监听127.0.0.1:8792。Nginx提供公开脱敏读取 `/api/checkin-board`、页面 `/checkins/` 和需要Bearer验证的写入口 `/api/checkin/events`。Mac、Loon、GitHub凭证分别隔离，只允许写入各自任务。真实上报令牌在服务器受限配置、本机受限配置和GitHub Secrets；公开仓库不含令牌。克隆本仓库不能上报到个人看板。

上报白名单：任务ID、匿名账号、完成时间、枚举状态、幂等事件ID、运行ID和脱敏计数。禁止Cookie、登录Token、手机号、用户名和原始日志。服务保留90天回执；页面显示最近7天。多账号单独保存，聚合卡片可展开查看每个匿名账号状态。

Loon日常签到插件自带上报参数，需更新服务器完整配置/星枢签到插件后生效。BoxJS新增“签到结果回执”可查看本机状态。上报失败保留本机待发送队列，下次签到任务结束时补报；上报失败不会改变签到结果或发起额外签到。可运行“签到看板回执诊断”查看配置、最近回执和待补报数。

GitHub使用 `CHECKIN_REPORT_TOKEN` Secret。实际运行结果写入脱敏JSON，上报失败保留14天artifact，`checkin-board.yml`按任务来源验证后补报。工作流提前失败、没有业务结果时只记录“结果未确认”，不会伪造签到成功。单纯运行验证模式不产生业务结果。

Mac独立 `mac_reporter.py` 只观察日志，不执行签到、不读取签到登录凭证。可通过本机已登录的gh触发仓库同步；GitHub授权留在本机，不复制到服务器。以日志中的明确完成时间和业务result字段为准，跳过纯通知日志，不使用文件mtime推断执行时间。上报成功后更新本机游标，失败下轮重试。旧Qoder任务未检测到日志时保留“待回执”，不声称当前任务仍在运行。

## 本机使用

双击 `refresh.command` 或运行 `python3 refresh.py` 生成受限权限的 `dashboard.html`。在线回执不可用时保留已有页面，并从已知本机路径读取合法业务日志。浏览器手动记录仍优先，原有记录不删除。

## 维护

- 任务清单：`catalog.json`
- 协议与服务：`service.py`
- Loon嵌入组件：`loon-reporter.js`，修改后需同步生成到五个业务脚本
- GitHub发送与补报：`report.py`、`sync.py`
- Mac日志观察：`mac_reporter.py`
- 测试：`tests/checkin_board_test.py`、`tests/loon-report.test.js`

上报或页面异常时保留现有业务计划，先检查 `checkin-board.service` 和本机待补报状态。迁移服务器前备份 `/etc/checkin-board/config.json` 和 `/var/lib/checkin-board/events.sqlite3`；这些文件禁止提交GitHub。
