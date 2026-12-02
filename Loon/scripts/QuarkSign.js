// Quark daily capacity check-in. No request URLs or credentials are logged.
(function () {
  var KEY = "QuarkSignSession";
  var mode = typeof $argument === "string" ? $argument : "";
  function notice(body) {
    $persistentStore.write(body, "QuarkSignLastResult");
    $notification.post("星枢 · 夸克签到", "", body);
  }
  function call(method, url, session, body) {
    return new Promise(function (resolve, reject) {
      var opts = {
        url: url,
        headers: {
          "User-Agent": session.ua,
          Referer: "https://pan.quark.cn/",
          "Content-Type": "application/json",
        },
        timeout: 15,
      };
      if (body) opts.body = JSON.stringify(body);
      $httpClient[method](opts, function (err, response, data) {
        if (err) return reject(Error("网络连接失败"));
        if (response.status !== 200)
          return reject(Error("HTTP " + response.status));
        try {
          var d = JSON.parse(data);
          if (d.code !== 0)
            return reject(
              Error("登录参数失效或接口拒绝，请打开夸克网盘签到页更新"),
            );
          resolve(d);
        } catch (_) {
          reject(Error("接口响应异常"));
        }
      });
    });
  }
  async function main() {
    if (mode.indexOf("notify-test") >= 0) {
      notice("Loon 通知测试成功");
      return;
    }
    if (typeof $request !== "undefined") {
      var url = $request.url;
      if (
        !/^https:\/\/drive-member\.quark\.cn\/1\/clouddrive\/capacity\/growth\/(info|sign)\?/.test(
          url,
        )
      )
        return;
      if (!/[?&]kps=/.test(url) || !/[?&]sign=/.test(url)) return;
      var headers = $request.headers || {},
        ua = "";
      Object.keys(headers).forEach(function (k) {
        if (k.toLowerCase() === "user-agent") ua = headers[k];
      });
      var previous;
      try {
        previous = JSON.parse($persistentStore.read(KEY) || "null");
      } catch (_) {}
      var session = {
        url: url.replace("/growth/info?", "/growth/sign?"),
        ua: ua,
      };
      if (previous && previous.url === session.url && previous.ua === ua)
        return;
      if (!$persistentStore.write(JSON.stringify(session), KEY))
        throw Error("保存登录参数失败");
      notice("登录参数已更新，每日 08:10 自动查询并签到。");
      return;
    }
    if (
      $persistentStore.read("QuarkSignEnabled") === "false" &&
      mode.indexOf("manual") < 0
    )
      return;
    var raw = $persistentStore.read(KEY);
    if (!raw) {
      notice("请先打开夸克 App → 网盘 → 签到页，捕获登录参数。");
      return;
    }
    var session = JSON.parse(raw),
      infoURL =
        session.url.replace("/growth/sign?", "/growth/info?") +
        "&sign_cyclic=true";
    var info = await call("get", infoURL, session);
    if (
      info.data &&
      info.data.cap_sign &&
      info.data.cap_sign.sign_daily === true
    ) {
      if (mode.indexOf("manual") >= 0) notice("今天已经签到，无需重复领取。");
      return;
    }
    if (
      !info.data ||
      !info.data.cap_sign ||
      info.data.cap_sign.sign_daily !== false
    )
      throw Error("签到状态不明确，已停止，未提交签到");
    var signed = await call("post", session.url, session, {
      sign_cyclic: true,
    });
    notice(
      "签到成功，获得 " +
        (
          ((signed.data && signed.data.sign_daily_reward) || 0) / 1048576
        ).toFixed(0) +
        " MB 容量。",
    );
  }
  main()
    .catch(function (e) {
      notice(e.message || "执行失败");
    })
    .finally(function () {
      $done({});
    });
})();
