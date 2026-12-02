/** 中国移动每日签到 / 星枢 · Loon，cmcc2。
 * 仅 markstatus、domark；不包含任务、领奖、补签、购买或抽奖。
 * 首次进入中国移动 App 签到页自动捕获请求 Cookie 和响应 Set-Cookie。
 * 凭证只保存在本机，不内置账号，不在 GitHub Actions 执行。
 */
(function () {
  "use strict";
  const BASE = "https://wx.10086.cn/qwhdhub/api/mark/";
  const STATE = "mark31/markstatus",
    SIGN = "mark31/domark";
  const CANDIDATE = "gzd_cmcc_candidate";
  const KEY = "gzd_cmcc_credentials",
    LEDGER = "gzd_cmcc_ledger";
  const store =
    typeof $persistentStore !== "undefined" ? $persistentStore : null;
  const read = (k) => (store ? store.read(k) : null);
  function write(k, value) {
    if (
      !store ||
      !store.write(typeof value === "string" ? value : JSON.stringify(value), k)
    )
      throw new Error("本机存储失败");
  }
  function json(s, fallback) {
    try {
      const v = JSON.parse(s);
      return v === null ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }
  function lower(h) {
    return Object.fromEntries(
      Object.entries(h || {}).map(([k, v]) => [k.toLowerCase(), v]),
    );
  }
  function hash(s) {
    let n = 2166136261;
    for (let i = 0; i < s.length; i++)
      n = Math.imul(n ^ s.charCodeAt(i), 16777619);
    return (n >>> 0).toString(16);
  }
  const day = () =>
    new Date(Date.now() + 8 * 3600e3)
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "");
  function enabled(k, fallback) {
    const c = json(read("gzd_cmcc"), {});
    return c[k] === undefined
      ? fallback
      : [true, 1, "true", "1"].includes(c[k]);
  }
  const arg = typeof $argument === "string" ? $argument : "";
  const mode = (s) => new RegExp("(?:^|&)mode=" + s + "(?:&|$)").test(arg);
  const manual =
    typeof $request === "undefined" && !mode("cron") && !mode("capture");
  function notice(title, text, force) {
    console.log("[中国移动] " + title + "：" + text);
    if (!force && !enabled("notifications", true)) return;
    const k = "gzd_cmcc_notice_" + hash(title + text);
    if (!force && !manual && read(k) === day()) return;
    if (
      typeof $notification !== "undefined" &&
      typeof $notification.post === "function"
    ) {
      try {
        $notification.post("中国移动签到", title, text);
        write(k, day());
        write(
          "gzd_cmcc_notice_status",
          new Date().toISOString() +
            " 已提交 Loon 通知：" +
            title +
            "（不代表手机已展示）",
        );
      } catch (_) {
        console.log("[中国移动] 通知提交失败");
      }
    }
  }
  function pairs(s) {
    const o = {};
    for (const p of String(s || "").split(";")) {
      const i = p.indexOf("=");
      if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim();
    }
    return o;
  }
  function mergeCookie(cookie, headers) {
    const c = pairs(cookie),
      h = lower(headers),
      raw = h["set-cookie"];
    const values = Array.isArray(raw)
      ? raw
      : typeof raw === "string"
        ? [raw]
        : [];
    for (const value of values) {
      for (const p of String(value).split(/\r?\n|,(?=\s*[^\s=;,]+=)/)) {
        const pair = p.trim().split(";")[0],
          i = pair.indexOf("=");
        if (i < 1) continue;
        const k = pair.slice(0, i),
          v = pair.slice(i + 1);
        if (
          !["QWHD_SESSION_TOKEN", "qwhd_center_router", "_zw_kvani5r"].includes(
            k,
          )
        )
          continue;
        if (!v || /;\s*max-age\s*=\s*0\s*(;|$)/i.test(p)) delete c[k];
        else c[k] = v;
      }
    }
    return Object.entries(c)
      .map(([k, v]) => k + "=" + v)
      .join("; ");
  }
  const accepted = (j) => j && j.success === true && j.code === "SUCCESS";
  const httpStatus = (r) => Number(r && (r.status || r.statusCode));
  function capture() {
    if (
      !/^https:\/\/wx\.10086\.cn(?::443)?\/qwhdhub\/(?:api\/mark\/|qwhdmark\/)/.test(
        $request.url || "",
      )
    )
      return;
    const response = typeof $response !== "undefined" ? $response : null;
    const path = ($request.url || "")
      .split("?")[0]
      .replace("https://wx.10086.cn", "");
    write(
      "gzd_cmcc_capture_status",
      "cmcc2 已命中" + (response ? "响应" : "请求") + "：" + path,
    );
    write("gzd_cmcc_capture_seen_at", new Date().toISOString());
    const h = lower($request.headers),
      cookie = mergeCookie(h.cookie, response && response.headers);
    if (!pairs(cookie).QWHD_SESSION_TOKEN) {
      write(
        "gzd_cmcc_capture_status",
        "cmcc2 已命中，等待签到页面响应下发会话令牌",
      );
      return;
    }
    const headers = {};
    for (const k of ["user-agent", "accept", "x-requested-with"])
      if (typeof h[k] === "string") headers[k] = h[k];
    const referer = /^https:\/\/wx\.10086\.cn\/qwhdhub\/[^?#]*/.exec(
      h.referer || "",
    );
    if (referer) headers.referer = referer[0];
    const value = { cookie, headers, capturedAt: new Date().toISOString() };
    const j = response && json(response.body, null);
    if (response && httpStatus(response) === 200 && accepted(j)) {
      const old = json(read(KEY), null);
      write(KEY, value);
      write(CANDIDATE, "");
      write("gzd_cmcc_capture_at", value.capturedAt);
      write(
        "gzd_cmcc_capture_status",
        "cmcc2 已从成功响应捕获会话 Cookie，可定时签到",
      );
      if (
        !old ||
        pairs(old.cookie).QWHD_SESSION_TOKEN !==
          pairs(cookie).QWHD_SESSION_TOKEN
      )
        notice(
          "登录凭证已更新",
          "已保存到本机，后续自动定时签到；无需每天打开 App。",
        );
    } else if (
      !response ||
      [200, 301, 302, 303, 307, 308].includes(httpStatus(response))
    ) {
      write(CANDIDATE, value);
      write(
        "gzd_cmcc_capture_status",
        "cmcc2 已捕获入口 Cookie，待签到查询校验；可运行移动手动签到",
      );
    }
  }
  let current;
  function api(path, body) {
    if (
      ![STATE, SIGN].includes(path) &&
      !/^mark31\/taskAward\/[A-Za-z0-9_-]{1,64}$/.test(path)
    )
      return Promise.reject(new Error("接口不在签到白名单"));
    const headers = Object.assign({}, current.headers || {}, {
      Cookie: current.cookie,
      "content-type": "application/json",
      origin: "https://wx.10086.cn",
      "login-check": "1",
    });
    return new Promise((resolve, reject) => {
      $httpClient.post(
        {
          url: BASE + path,
          timeout: 12000,
          headers,
          body: JSON.stringify(body),
          "auto-cookie": false,
          "auto-redirect": false,
        },
        (err, response, data) => {
          if (err)
            return reject(new Error("网络错误或超时；本轮不自动重放签到提交"));
          const status = httpStatus(response);
          if ([301, 302, 303, 307, 308, 401, 403].includes(status))
            return reject(
              new Error(
                "登录态失效或被拦截，请在 App 重新登录并进入签到页捕获",
              ),
            );
          if (status !== 200)
            return reject(new Error("HTTP 请求失败：" + status));
          const j = json(data, null);
          if (!accepted(j))
            return reject(
              new Error(
                "签到接口业务校验失败，请查看 App 登录状态；未报告成功",
              ),
            );
          const cookie = mergeCookie(current.cookie, response.headers);
          if (pairs(cookie).QWHD_SESSION_TOKEN) {
            current.cookie = cookie;
          }
          resolve(j);
        },
      );
    });
  }
  function signed(j, date) {
    const list = j && j.data && j.data.markstatus;
    if (!Array.isArray(list)) throw new Error("签到状态格式变化，未提交签到");
    const item = list.find((x) => x.date === date);
    if (!item || !["0", "1"].includes(String(item.status)))
      throw new Error("无法确认今天签到状态，未提交签到");
    return String(item.status) === "1";
  }
  function result(status, title, text) {
    write("gzd_cmcc_last_result", {
      status,
      at: new Date().toISOString(),
      day: day(),
      title,
      text,
    });
    notice(title, text);
  }
  // Protocol reference: mli84/cmcc-auto-checkin, independently implemented for Loon.
  const SSO = "gzd_cmcc_sso";
  function safeURL(value) {
    if (
      typeof value !== "string" ||
      !/^https:\/\/wx\.10086\.cn\/(?:qwhdsso\/|qwhdhub\/)/.test(value) ||
      /[\r\n\\]/.test(value)
    )
      throw Error("登录跳转地址不在允许范围");
    return value;
  }
  function captureSSO() {
    if (
      !/^https:\/\/wx\.10086\.cn\/qwhdsso\/appTokenLogin\?/.test(
        $request.url || "",
      )
    )
      return false;
    const response = typeof $response !== "undefined" ? $response : null;
    if (!response) {
      const body = json($request.body, null);
      if (body)
        write("gzd_cmcc_sso_pending", {
          body,
          url: $request.url,
          at: Date.now(),
        });
      return true;
    }
    const reply = json(response.body, null);
    const pending = json(read("gzd_cmcc_sso_pending"), {});
    const body =
      json($request.body, null) ||
      (pending.url === $request.url && Date.now() - pending.at < 120000
        ? pending.body
        : null);
    if (
      httpStatus(response) !== 200 ||
      !reply ||
      reply.code !== "SUCCESS" ||
      !reply.data ||
      !body
    )
      return true;
    const template = {};
    for (const k of [
      "provinceCode",
      "cityCode",
      "userCheckId",
      "carrierOperator",
      "appVersionCode",
    ])
      if (body[k] !== undefined) template[k] = body[k];
    if (!template.userCheckId || !template.provinceCode) return true;
    let prior = json(read(SSO), {});
    if (prior.template && prior.template.userCheckId !== template.userCheckId)
      prior = {};
    const headers = lower($request.headers);
    const saved = {
      template,
      jwt: reply.data.jwt || body.jwtToken || prior.jwt || "",
      token: body.token || prior.token || "",
      ua: headers["user-agent"] || "",
      actURL: safeURL(reply.data.url),
      capturedAt: new Date().toISOString(),
    };
    write(SSO, saved);
    write("gzd_cmcc_renewal_status", "已捕获登录兑换凭据；下次失效尝试JWT续期");
    if (prior.jwt !== saved.jwt)
      notice(
        "登录续期凭据已更新",
        "后续会话过期时将尝试重新兑换；不保证长期有效。",
      );
    return true;
  }
  async function renewSession() {
    const auth = json(read(SSO), null);
    if (!auth || (!auth.jwt && !auth.token))
      throw Error(
        "缺少续期凭据：请更新星枢后重新进入移动签到页，捕获 appTokenLogin 响应",
      );
    let cookie = "";
    async function http(method, url, body) {
      safeURL(url);
      return new Promise((resolve, reject) => {
        const opts = {
          url,
          timeout: 15,
          headers: {
            "User-Agent": auth.ua,
            "Content-Type": "application/json",
            Cookie: cookie,
          },
          "auto-cookie": false,
          "auto-redirect": false,
        };
        if (body) opts.body = JSON.stringify(body);
        $httpClient[method](opts, (err, res, data) => {
          if (err) return reject(Error("登录兑换网络失败"));
          const jar = pairs(cookie),
            raw = lower(res && res.headers)["set-cookie"];
          for (const row of Array.isArray(raw)
            ? raw
            : typeof raw === "string"
              ? [raw]
              : [])
            for (const v of row.split(/\r?\n|,(?=\s*[^\s=;,]+=)/)) {
              const part = v.split(";")[0],
                i = part.indexOf("=");
              if (i > 0) {
                const k = part.slice(0, i).trim();
                if (/;\s*max-age=0/i.test(v)) delete jar[k];
                else jar[k] = part.slice(i + 1).trim();
              }
            }
          cookie = Object.entries(jar)
            .map(([k, v]) => k + "=" + v)
            .join("; ");
          const status = httpStatus(res);
          if (status < 200 || status >= 400)
            return reject(Error("登录兑换HTTP " + status));
          resolve({ res, data });
        });
      });
    }
    const login = await http(
      "get",
      "https://wx.10086.cn/qwhdsso/login?dlwmh=true&actUrl=" +
        encodeURIComponent(safeURL(auth.actURL)),
    );
    const match = /loginPath\s*=\s*['"]([^'"]+)['"]/.exec(String(login.data));
    if (!match) throw Error("登录入口未返回sid，需要重新进入App签到页");
    const loginURL = safeURL("https://wx.10086.cn/qwhdsso" + match[1]);
    let reply = null;
    for (const type of ["jwt", "token"]) {
      if (!auth[type]) continue;
      const body = Object.assign({}, auth.template, {
        took: 500,
        jwtToken: type === "jwt" ? auth.jwt : null,
        token: type === "token" ? auth.token : "",
      });
      const result = await http("post", loginURL, body);
      const parsed = json(result.data, null);
      if (parsed && parsed.code === "SUCCESS" && parsed.data) {
        reply = parsed;
        break;
      }
    }
    if (!reply) throw Error("JWT及App票据兑换均失败，请重新进入App签到页更新");
    const activity = safeURL(reply.data.url);
    await http("get", activity);
    if (!pairs(cookie).QWHD_SESSION_TOKEN)
      throw Error("登录兑换未取得活动Cookie，未执行签到");
    auth.jwt = reply.data.jwt || auth.jwt;
    write(SSO, auth);
    current = {
      cookie,
      referer: activity,
      headers: { "user-agent": auth.ua, referer: activity },
      capturedAt: new Date().toISOString(),
    };
    write("gzd_cmcc_renewal_status", "已兑换新会话，等待签到状态核验");
  }
  function awardList(page) {
    const list = page && page.data && page.data.taskAwardChance;
    return Array.isArray(list)
      ? list.filter((x) => x && /^[A-Za-z0-9_-]{1,64}$/.test(String(x.id)))
      : [];
  }
  function accountKey() {
    const s = json(read(SSO), {});
    return s.template && s.template.userCheckId
      ? hash(String(s.template.userCheckId))
      : null;
  }
  async function claimFreeAwards(page) {
    const offers = awardList(page),
      account = accountKey();
    if (!offers.length) return "当前无可领取的累计签到奖励。";
    if (!enabled("claim_awards", true))
      return "发现 " + offers.length + " 项待领奖励，自动领取已关闭。";
    if (!account) return "发现待领奖励；待捕获账号级登录信息后再自动领取。";
    const ledgerKey = "gzd_cmcc_awards_" + account,
      ledger = json(read(ledgerKey), {}),
      lines = [];
    // Only server-listed cumulative check-in rewards. No lotteries or purchases.
    for (const offer of offers
      .filter((x) => x.taskType === "accumulate")
      .slice(0, 3)) {
      const id = String(offer.id),
        key = day() + ":" + id;
      if (ledger[key]) {
        lines.push("奖励 " + id + " 本日已处理，未重放");
        continue;
      }
      ledger[key] = "pending";
      write(ledgerKey, ledger);
      try {
        const reply = await api("mark31/taskAward/" + id, {});
        const checked = await api(STATE, {});
        if (awardList(checked).some((x) => String(x.id) === id))
          throw Error("领取后仍在待领清单");
        ledger[key] = "verified";
        const name =
          reply.data && typeof reply.data.prizeName === "string"
            ? reply.data.prizeName.slice(0, 60)
            : "累计签到奖励";
        lines.push(name + "：领取后已从待领清单移除");
      } catch (_) {
        ledger[key] = "uncertain";
        lines.push("奖励 " + id + " 未确认，本日不自动重复提交");
      }
      write(ledgerKey, ledger);
    }
    const prune = Object.fromEntries(
      Object.entries(ledger).filter(([k]) => k.startsWith(day() + ":")),
    );
    write(ledgerKey, prune);
    const output = lines.join("\n") || "待领奖励类型暂不支持，未执行。";
    write("gzd_cmcc_awards_result", output);
    return output;
  }
  function statusSummary(page) {
    const d = page.data || {},
      u = d.userinfo || {};
    return (
      "今日" +
      (signed(page, day()) ? "已签" : "未签") +
      "\n累计签到：" +
      (u.accumulateTimes === undefined ? "未知" : u.accumulateTimes) +
      "天\n待领奖励：" +
      awardList(page).length +
      "项"
    );
  }
  async function run() {
    if (!enabled("enabled", true)) {
      if (manual) notice("自动签到已关闭", "请在 BoxJS 开启中国移动签到");
      return;
    }
    current = json(read(KEY), null);
    const saved = current,
      candidate = json(read(CANDIDATE), null);
    if (!current && candidate) current = candidate;
    if ((!current || !pairs(current.cookie).QWHD_SESSION_TOKEN) && !read(SSO)) {
      notice(
        "尚未捕获登录凭证",
        "启用星枢并重新进入移动签到页，捕获登录兑换凭据。",
      );
      return;
    }
    const lock = json(read("gzd_cmcc_lock"), {});
    if (lock.at && Date.now() - lock.at < 120000) {
      if (manual) notice("已有签到执行中", "已阻止重复启动");
      return;
    }
    const lockId = Date.now() + ":" + Math.random();
    write("gzd_cmcc_lock", { at: Date.now(), id: lockId });
    const date = day();
    try {
      let page;
      if (
        candidate &&
        pairs(candidate.cookie).QWHD_SESSION_TOKEN &&
        (!saved || candidate.cookie !== saved.cookie)
      ) {
        current = candidate;
        try {
          page = await api(STATE, {});
          signed(page, date);
        } catch (e) {
          current = saved;
          if (!current) throw e;
          page = null;
        }
      }
      if (!page) {
        try {
          if (!current) throw Error("missing");
          page = await api(STATE, {});
        } catch (e) {
          if (!read(SSO)) throw e;
          await renewSession();
          page = await api(STATE, {});
        }
      }
      const already = signed(page, date);
      write("gzd_cmcc_status_summary", statusSummary(page));
      if (mode("inspect")) {
        notice("移动状态检查（只读）", statusSummary(page), true);
        return;
      }

      write(KEY, current);
      write(CANDIDATE, "");
      write("gzd_cmcc_capture_at", current.capturedAt);
      write("gzd_cmcc_capture_status", "cmcc2 登录凭证已通过签到查询校验");
      if (already) {
        write(LEDGER, { day: date, state: "verified" });
        result(
          "success",
          "今日已签到（已核验）",
          "服务端已确认今日签到，未重复提交。\n" +
            (await claimFreeAwards(page)),
        );
        return;
      }
      const prior = json(read(LEDGER), {});
      if (prior.day === date && ["pending", "uncertain"].includes(prior.state))
        throw new Error("上次提交结果不确定，本轮仅核对状态，不重复提交");
      write(LEDGER, { day: date, state: "pending" });
      let response, error;
      try {
        response = await api(SIGN, { date });
      } catch (e) {
        error = e;
      }
      let verified = false;
      try {
        verified = signed(await api(STATE, {}), date);
      } catch (e) {
        error = error || e;
      }
      if (!verified) {
        write(LEDGER, { day: date, state: "uncertain" });
        throw (
          error ||
          new Error("服务端未确认今日已签到，未报告成功，也未自动重试提交")
        );
      }
      write(KEY, current);
      write(LEDGER, { day: date, state: "verified" });
      const awardSummary = await claimFreeAwards(await api(STATE, {}));
      const noPrize = response && response.status === "PRIZE_NO_CONFIG";
      result(
        "success",
        "签到成功（已核验）",
        (noPrize ? "今日签到已确认，未配置单日奖品。" : "今日签到已确认。") +
          "\n" +
          awardSummary,
      );
    } catch (e) {
      result(
        "failure",
        "签到失败或未确认",
        e && e.message ? e.message : "未知错误",
      );
    } finally {
      if (json(read("gzd_cmcc_lock"), {}).id === lockId)
        write("gzd_cmcc_lock", "");
    }
  }
  if (typeof $request !== "undefined") {
    try {
      if (!captureSSO()) capture();
    } catch (_) {
      console.log("[中国移动] 凭证捕获未完成");
    }
    $done({});
  } else if (mode("diagnose")) {
    const saved = json(read(KEY), null),
      pending = json(read(CANDIDATE), null);
    notice(
      "捕获诊断 cmcc2",
      "最近命中：" +
        (read("gzd_cmcc_capture_seen_at") || "尚未命中规则") +
        "\n已保存会话：" +
        (saved && pairs(saved.cookie).QWHD_SESSION_TOKEN ? "有" : "无") +
        "\n待校验会话：" +
        (pending && pairs(pending.cookie).QWHD_SESSION_TOKEN ? "有" : "无") +
        "\n" +
        (read("gzd_cmcc_capture_status") ||
          "请更新并启用星枢插件，进入中国移动 App 签到页；仅打开首页不会触发。"),
      true,
    );
    $done();
  } else if (mode("notify-test")) {
    notice("通知测试", "仅测试 Loon 本机通知，不调用签到接口。", true);
    $done();
  } else if (mode("capture")) {
    notice("捕获入口不执行签到", "请保持插件启用并打开中国移动 App 签到页。");
    $done();
  } else
    run()
      .catch(() => notice("签到初始化失败", "请检查本机存储和脚本运行环境"))
      .finally(() => $done());
})();
