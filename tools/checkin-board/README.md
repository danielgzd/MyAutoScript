# 星枢 · 签到日历

在 Mac 上安装 Python 3 后，双击 `refresh.command`，或在本目录运行 `zsh refresh.command`。每次刷新都会重新生成并打开本机的 `dashboard.html`。只想手动记录时可直接打开 `index.html`。

刷新脚本读取 `~/Library/Logs/WorkBuddyAutoSignin/` 下的 `signin.log` 和 `qoder.log`，按文件修改时间（北京时间）记录最后一条结果，保留已生成页面中的历史记录。其他任务的时间仅供参考，需手动标记结果。看板不会执行签到或上传日志。

手动记录保存在当前浏览器本地，切换浏览器或移动文件后可能无法读取。请勿提交生成的页面。
