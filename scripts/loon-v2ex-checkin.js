/* Generated into each Loon producer. Never contains authentication material. */
var gzdReport = (function () {
 const task = 'loon.v2ex', originalDone = typeof $done === 'function' ? $done : function(){}, arg = typeof $argument === 'string' ? $argument : '';
 const active = typeof $request === 'undefined' && !/(?:^|&)mode=(?:capture(?:-only)?|notify-test|diagnose|inspect)(?:&|$)/.test(arg);
 const read = k => { try { return typeof $persistentStore !== 'undefined' ? $persistentStore.read(k) : ''; } catch (_) { return ''; } };
 const write = (k,v) => { try { if (typeof $persistentStore !== 'undefined') $persistentStore.write(typeof v==='string'?v:JSON.stringify(v),k); } catch (_) {} };
 const match = /(?:^|&)board_token=([A-Za-z0-9_-]{40,128})(?:&|$)/.exec(arg);
 const token = match ? match[1] : read('gzd_board_token');
 if (match) write('gzd_board_token',token);
 const outbox = 'gzd_board_outbox_'+task.replace(/\./g,'_');
 const queue = {}, run = Date.now().toString(36)+':'+Math.random().toString(36).slice(2,10); let ended=false;
 const allowed = ['success','already','failed','partial','unconfigured','skipped','unknown'];
 function alias(value) { if(!value)return 'default';let a=2166136261,b=5381;for(let i=0;i<value.length;i++){a=Math.imul(a^value.charCodeAt(i),16777619);b=Math.imul(b,33)^value.charCodeAt(i);}return 'a'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0'); }
 function event(status,account,reason) { if(!active || !allowed.includes(status))return;const id=alias(account||'');queue[id]={task,status,at:new Date().toISOString(),account:id,run,reason:reason||'business',id:task+':'+run+':'+id}; }
 function done(value) {
  if(ended)return;ended=true;
  if(!active || !/^[A-Za-z0-9_-]{40,128}$/.test(token||'') || typeof $httpClient==='undefined'){originalDone(value);return;}
  if(!Object.keys(queue).length)event('unknown','','no_receipt');
  let previous=[];try{previous=JSON.parse(read(outbox)||'[]');}catch(_){}
  if(!Array.isArray(previous))previous=[];
  const pending=previous.concat(Object.values(queue)), batch=pending.slice(0,100), ids=new Set(batch.map(e=>e.id));
  write(outbox,pending);let finished=false;
  const finish=()=>{if(finished)return;finished=true;originalDone(value);};
  const timer = typeof setTimeout === 'function' ? setTimeout(finish,6000) : null;
  try {$httpClient.post({url:'https://proxy.231127.xyz:8443/api/checkin/events',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({events:batch}),timeout:5000,'auto-cookie':false,'auto-redirect':false},(error,res,body)=>{
   let accepted=false;try{accepted=!error&&Number(res.statusCode||res.status)===200&&JSON.parse(body).ok===true;}catch(_){}
   if(accepted){let live=[];try{live=JSON.parse(read(outbox)||'[]');}catch(_){}write(outbox,Array.isArray(live)?live.filter(e=>!ids.has(e.id)):[]);write('gzd_board_last_report',new Date().toISOString()+' · 回执已送达');console.log('[星枢回执] 已送达');}
   else {write('gzd_board_last_report',new Date().toISOString()+' · 上报未确认，已保留待重试');console.log('[星枢回执] 上报未确认；不改变签到结果');}
   if(timer && typeof clearTimeout==='function')clearTimeout(timer);finish();
  });}catch(_){if(timer && typeof clearTimeout==='function')clearTimeout(timer);write('gzd_board_last_report','上报未确认，已保留待重试');finish();}
 }
 return {event,done};
})();

/** 星枢 V2EX 多账号签到。仅领取每日登录奖励。凭证仅保存在 Loon 本机。 */
(function () {
  'use strict';
  // Legacy cached capture rules must pass through without inspecting login traffic.
  if (typeof $request !== 'undefined' && (typeof $argument !== 'string' || $argument !== 'mode=capture-only')) { gzdReport.done({}); return; }
  const VERSION = 'v2ex6', KEY = 'gzd_v2ex_accounts', STATE = 'gzd_v2ex_state';
  const store = typeof $persistentStore !== 'undefined' ? $persistentStore : null;
  const read = k => store ? store.read(k) : null;
  function write(k, v) { if (!store || !store.write(typeof v === 'string' ? v : JSON.stringify(v), k)) throw new Error('本机存储失败'); }
  function parse(s, fallback) { try { const v = JSON.parse(s); return v === null ? fallback : v; } catch (_) { return fallback; } }
  function config(k, fallback) { const c = parse(read('gzd_v2ex'), {}); return c[k] === undefined ? fallback : c[k]; }
  function enabled(k, fallback) { return [true, 1, 'true', '1'].includes(config(k, fallback)); }
  function lower(h) { return Object.fromEntries(Object.entries(h || {}).map(([k, v]) => [k.toLowerCase(), v])); }
  function hash(s) { let n = 2166136261; for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619); return (n >>> 0).toString(16); }
  const day = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const arg = typeof $argument === 'string' ? $argument : '';
  const mode = s => new RegExp('(?:^|&)mode=' + s + '(?:&|$)').test(arg);
  const manual = typeof $request === 'undefined' && !mode('cron') && !mode('capture');
  const accountId = name => name.toLowerCase();
  const names = key => String(config(key, '')).split(/[,，;；\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
  function origin(url) { const m = /^https:\/\/(www\.)?v2ex\.com(?::443)?(?:\/|$)/i.exec(url || ''); return m ? 'https://' + (m[1] ? 'www.' : '') + 'v2ex.com' : ''; }
  function notify(title, text, force) {
    console.log('[V2EX] ' + title + '：' + text);
    if (!force && !enabled('notifications', true)) return;
    const k = 'gzd_v2ex_notice_' + hash(title + text);
    if (!force && !manual && read(k) === day()) return;
    if (typeof $notification !== 'undefined' && typeof $notification.post === 'function') {
      try { $notification.post('V2EX 多账号签到', title, text); write(k, day()); } catch (_) { console.log('[V2EX] 通知提交失败'); }
    }
  }
  function identityInfo(html) {
    const text = String(html || '');
    const top = /<(?:div|header|nav)\b[^>]*\bid\s*=\s*["']Top["'][^>]*>([\s\S]*?)(?:<(?:div|main)\b[^>]*\bid\s*=\s*["'](?:Wrapper|Main)["']|$)/i.exec(text);
    const semantic = /<(?:header|nav)\b[^>]*>([\s\S]*?)<\/(?:header|nav)>/i.exec(text);
    const header = top ? top[1] : semantic ? semantic[1] : '';
    const candidates = [];
    let signedNavigation = /href\s*=\s*["'](?:https:\/\/(?:www\.)?v2ex\.com)?\/(?:settings|balance|signout)(?:[/?#"'])/i.test(header);
    const links = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi; let match;
    while ((match = links.exec(header))) {
      const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(match[1]); if (!href) continue;
      const member = /^(?:(?:https:)?\/\/(?:www\.)?v2ex\.com)?\/member\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(href[1]); if (!member) continue;
      let name; try { name = decodeURIComponent(member[1]); } catch (_) { continue; }
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(name)) continue;
      const topLink = /\bclass\s*=\s*["'][^"']*\btop\b[^"']*["']/i.test(match[1]);
      if (topLink) signedNavigation = true;
      if (!candidates.some(x => x.toLowerCase() === name.toLowerCase())) candidates.push(name);
    }
    const loginNavigation = /href\s*=\s*["']\/signin(?:[?#][^"']*)?["']/i.test(header);
    // Some mobile layouts place the signed-in account only in the first Rightbar card.
    if (!candidates.length && !loginNavigation) {
      const right = /<div\b[^>]*\bid\s*=\s*["']Rightbar["'][^>]*>([\s\S]*?)(?:<(?:div|main)\b[^>]*\bid\s*=\s*["']Main["']|$)/i.exec(text);
      if (right) {
        const boxes = [...right[1].matchAll(/<div\b[^>]*\bclass\s*=\s*["'][^"']*\bbox\b[^"']*["'][^>]*>/gi)];
        const card = boxes.length ? right[1].slice(boxes[0].index, boxes.length > 1 ? boxes[1].index : right[1].length) : '';
        if (/href\s*=\s*["']\/balance(?:[?#"'])/i.test(card) && /href\s*=\s*["']\/(?:settings|mission\/daily)(?:[?#"'])/i.test(card)) {
          const own = identityInfo('<header>' + card + '</header>');
          if (own.name) return { ...own, source: 'own-account-card' };
        }
      }
    }
    return { name: signedNavigation && !loginNavigation && candidates.length === 1 ? candidates[0] : '', headerFound: !!header, memberLinkCount: candidates.length, signedNavigation, loginNavigation };
  }
  function username(html) { return identityInfo(html).name; }
  function cookiePairs(s) {
    const c = {};
    for (const p of String(s || '').split(';')) { const i = p.indexOf('='); if (i > 0) c[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }
    return c;
  }
  function mergeCookies(cookie, headers) {
    const c = cookiePairs(cookie), h = lower(headers), raw = h['set-cookie'];
    for (const value of Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []) {
      for (const part of String(value).split(/\r?\n|,(?=\s*[^\s=;,]+=)/)) {
        // Flat per-account storage cannot represent unrelated domains or scoped paths.
        const attrs = part.split(';').slice(1);
        if (attrs.some(a => { const i = a.indexOf('='); if (i < 0) return false; const k = a.slice(0, i).trim().toLowerCase(), v = a.slice(i + 1).trim().toLowerCase(); return (k === 'path' && v !== '/') || (k === 'domain' && !['v2ex.com', 'www.v2ex.com'].includes(v.replace(/^\./, ''))); })) continue;
        const first = part.trim().split(';')[0], i = first.indexOf('='); if (i < 1) continue;
        const k = first.slice(0, i), v = first.slice(i + 1);
        if (!/^[A-Za-z0-9_.-]+$/.test(k)) continue;
        if (!v || /;\s*max-age\s*=\s*0\s*(;|$)/i.test(part)) delete c[k]; else c[k] = v;
      }
    }
    return Object.entries(c).map(([k, v]) => k + '=' + v).join('; ');
  }
  function accounts() { const list = parse(read(KEY), []); return Array.isArray(list) ? list.filter(x => x && /^[A-Za-z0-9_-]{1,64}$/.test(x.username || '') && origin(x.origin + '/') === x.origin && typeof x.cookie === 'string' && x.cookie) : []; }
  function summary(list) {
    const disabled = names('disabled_accounts');
    write('gzd_v2ex_account_summary', list.length ? list.map(x => x.username + (disabled.includes(accountId(x.username)) ? '（暂停）' : '（启用）') + ' · 最近捕获 ' + x.capturedAt).join('\n') : '尚未捕获账号');
  }
  function capture() {
    const base = origin($request.url); if (!base || !/^https:\/\/(?:www\.)?v2ex\.com(?::443)?\/(?:[?#]|$|(?:mission\/daily\/?|balance\/?|settings\/?)(?:[?#]|$))/i.test($request.url)) return;
    const path = String($request.url || '').slice(base.length).split(/[?#]/)[0];
    const document = /^\/(?:$|mission\/daily(?:\/redeem)?$|signin$|settings$|balance$)/.test(path);
    const hasCookie = !!lower($request.headers).cookie;
    if (typeof $response === 'undefined') {
      if (document) {
        write('gzd_v2ex_request_seen_at', new Date().toISOString());
        write('gzd_v2ex_capture_status', VERSION + ' 已命中网页请求；' + (hasCookie ? '请求含 Cookie，等待页面响应' : '请求尚无 Cookie，等待正常登录'));
      }
      return;
    }
    const status = Number($response.statusCode || $response.status);
    const html = typeof $response.body === 'string' ? $response.body : '';
    const contentType = String(lower($response.headers)['content-type'] || '');
    if (!document && !/text\/html/i.test(contentType) && !/<(?:html|!doctype)/i.test(html)) return;
    write('gzd_v2ex_response_seen_at', new Date().toISOString());
    write('gzd_v2ex_capture_diagnostic', { version: VERSION, host: base.replace('https://', ''), path, status, hasCookie, bodyLength: html.length, usernameRecognized: !!username(html), identity: (() => { const d = identityInfo(html); delete d.name; return d; })() });
    if (status !== 200) {
      write('gzd_v2ex_capture_status', VERSION + ' 已命中响应 HTTP ' + status + (status === 304 ? '，请刷新每日奖励页以读取完整页面' : '；等待正常登录后的完整页面'));
      notify('捕获未保存 ' + VERSION, '已命中页面但响应为 HTTP ' + status + '。请重新加载页面；已有账号未覆盖。', true);
      return;
    }
    write('gzd_v2ex_capture_status', VERSION + ' 已命中 HTML，等待已登录页面');
    const name = username(html);
    if (!name) { write('gzd_v2ex_capture_status', '导航栏未能唯一识别登录账号；已有账号未覆盖'); notify('捕获未保存 ' + VERSION, '导航栏未能唯一识别账号；结构诊断：' + JSON.stringify((() => { const d = identityInfo(html); delete d.name; return d; })()) + '；已有账号未覆盖。', true); return; }
    const h = lower($request.headers), cookie = mergeCookies(h.cookie, $response.headers);
    if (!cookie || !cookiePairs(cookie).A2 || cookie.length > 24000) { write('gzd_v2ex_capture_status', '已登录页面未取得有效 Cookie，请检查捕获规则'); notify('捕获未保存 ' + VERSION, '已识别用户名，但未取得有效 A2 登录字段；已有账号未覆盖。', true); return; }
    const list = accounts(), id = accountId(name), i = list.findIndex(x => accountId(x.username) === id), old = i < 0 ? null : list[i];
    const value = { username: name, origin: base, cookie, ua: typeof h['user-agent'] === 'string' ? h['user-agent'] : '', capturedAt: new Date().toISOString() };
    if (i < 0) list.push(value); else list[i] = value;
    write(KEY, list); summary(list); write('gzd_v2ex_capture_status', '已自动捕获 ' + name + '；共 ' + list.length + ' 个账号');
    notify('账号凭证已更新', name + '，共 ' + list.length + ' 个账号；Cookie 仅保存在本机；现在可关闭 星枢凭证 · V2EX 插件。', true);
  }
  function stateOf(html, account) {
    const actual = username(html);
    if (!actual) throw new Error(/登录|sign in|signin/i.test(html) ? '登录态已失效，请重新登录此账号捕获' : '未识别到账号，可能遇到验证页面；请在浏览器正常访问后再试');
    if (accountId(actual) !== accountId(account.username)) throw new Error('返回用户名与保存账号不一致，已阻止签到');
    const signed = /每日登录奖励已领取|已成功领取每日登录奖励\s*\d*\s*铜币|你已经领取过今天的登录奖励|daily\s+login\s+(?:bonus|reward)\s+(?:(?:has\s+been|is|already)\s+)?claimed/i.test(html);
    const once = /\/mission\/daily\/redeem\?once=(\d+)/.exec(html);
    if (!signed && !once) throw new Error('每日奖励页格式变化，未提交签到');
    return { signed, once: once ? once[1] : null };
  }
  let deadline;
  async function request(account, path, redirects) {
    if (!/^\/mission\/daily(?:\/redeem\?once=\d+)?$/.test(path)) throw new Error('接口不在每日签到白名单');
    if (Date.now() + 2500 > deadline) throw new Error('本轮执行时间不足，等待下次定时任务');
    const response = await new Promise((resolve, reject) => {
      const headers = { Cookie: account.cookie, accept: 'text/html,application/xhtml+xml', referer: account.origin + '/mission/daily' };
      if (account.ua) headers['user-agent'] = account.ua;
      $httpClient.get({ url: account.origin + path, headers, timeout: Math.min(12000, deadline - Date.now() - 1000), 'auto-cookie': false, 'auto-redirect': false }, (err, r, body) => {
        if (err) return reject(new Error('网络错误或超时；本轮未重放领取请求'));
        if (!r) return reject(new Error('未收到有效响应'));
        resolve({ status: Number(r.status || r.statusCode), headers: r.headers || {}, html: typeof body === 'string' ? body : '' });
      });
    });
    account.cookie = mergeCookies(account.cookie, response.headers);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const to = String(lower(response.headers).location || '');
      if (redirects >= 2) throw new Error('重定向过多，未继续');
      if (/^\/signin(?:[?]|$)/.test(to) || /\/signin(?:[?]|$)/.test(to)) throw new Error('登录态已失效，请重新登录此账号捕获');
      const targetBase = origin(to);
      const relative = targetBase ? to.slice(targetBase.length) : to;
      if (targetBase && targetBase !== account.origin) throw new Error('站点跳转到其他主机，请在目标主机重新捕获此账号');
      if (relative !== '/mission/daily') throw new Error('非预期跳转，未继续请求');
      return request(account, relative, redirects + 1);
    }
    if (response.status !== 200) throw new Error('HTTP ' + response.status + '；请在浏览器确认登录及站点验证状态');
    return response.html;
  }
  async function checkOne(account, ledger) {
    const id = accountId(account.username), date = day(), before = stateOf(await request(account, '/mission/daily', 0), account);
    if (before.signed) { ledger[id] = { day: date, status: 'verified', at: new Date().toISOString() }; return '今日已签到（已核验）'; }
    const prior = ledger[id];
    if (prior && prior.day === date && prior.status === 'uncertain' && prior.once === before.once) throw new Error('上次结果未确认且令牌未更新，本轮不重复提交');
    ledger[id] = { day: date, status: 'uncertain', once: before.once, at: new Date().toISOString() }; write(STATE, ledger);
    let redeem, error;
    try { redeem = await request(account, '/mission/daily/redeem?once=' + before.once, 0); } catch (e) { error = e; }
    let verified = false;
    try { verified = stateOf(await request(account, '/mission/daily', 0), account).signed; } catch (e) { error = error || e; }
    if (!verified && redeem) { try { verified = stateOf(redeem, account).signed; } catch (_) {} }
    if (!verified) throw error || new Error('服务端尚未确认签到成功，已保留待确认状态');
    ledger[id] = { day: date, status: 'verified', at: new Date().toISOString() }; return '签到成功（已核验）';
  }
  async function run() {
    const lock = parse(read('gzd_v2ex_lock'), {});
    if (lock.time && Date.now() - lock.time < 300000) { gzdReport.event('skipped','','concurrent'); if (manual) notify('已有任务执行中', '本轮未重复启动'); return; }
    let list = accounts(), ledger = parse(read(STATE), {});
    const remove = names('delete_accounts');
    if (remove.length) {
      list = list.filter(x => !remove.includes(accountId(x.username))); for (const id of remove) delete ledger[id];
      write(KEY, list); write(STATE, ledger); const c = parse(read('gzd_v2ex'), {}); c.delete_accounts = ''; write('gzd_v2ex', c);
    }
    summary(list);
    if (!enabled('enabled', true)) { gzdReport.event('skipped','','disabled'); if (manual) notify('自动签到已关闭', '请在 BoxJS 开启 V2EX 自动签到'); return; }
    if (!list.length) { gzdReport.event('unconfigured','','missing_credentials'); notify('尚未获取账号', '先正常登录，再开启V2EX临时凭证捕获插件，刷新每日奖励页；捕获后关闭临时插件。'); return; }
    const id = Date.now() + ':' + Math.random(); write('gzd_v2ex_lock', { id, time: Date.now() }); deadline = Date.now() + 240000;
    const results = [], disabled = names('disabled_accounts'); let failure = false;
    try {
      for (const account of list) {
        const key = accountId(account.username);
        if (disabled.includes(key)) { gzdReport.event('skipped',key,'disabled'); results.push(account.username + '：已暂停'); continue; }
        if (!manual && ledger[key] && ledger[key].day === day() && ledger[key].status === 'verified') { gzdReport.event('already',key,'cached'); results.push(account.username + '：今日已有成功记录'); continue; }
        try { const outcome=await checkOne(account, ledger); gzdReport.event(/今日已签到/.test(outcome)?'already':'success',key); results.push(account.username + '：' + outcome); }
        catch (e) { gzdReport.event(/未确认|超时|网络/.test(e&&e.message||'')?'unknown':'failed',key); failure = true; results.push(account.username + '：' + (e && e.message || '执行失败')); }
        // Merge just this account, preserving accounts concurrently captured by another script.
        const live = accounts(), i = live.findIndex(x => accountId(x.username) === key);
        if (i >= 0 && live[i].capturedAt === account.capturedAt) { live[i] = account; write(KEY, live); }
        write(STATE, ledger);
      }
      write('gzd_v2ex_last_result', { at: new Date().toISOString(), day: day(), status: failure ? 'partial_or_failure' : 'success', results });
      notify(failure ? '部分账号失败或未确认' : '账号签到检查完成', results.join('\n'));
    } finally { if (parse(read('gzd_v2ex_lock'), {}).id === id) write('gzd_v2ex_lock', ''); }
  }
  if (typeof $request !== 'undefined') { try { capture(); } catch (_) { console.log('[V2EX] 捕获未完成，未修改网页'); notify('捕获未保存 ' + VERSION, '捕获处理异常，请检查Loon本机存储；网页已原样放行。', true); } gzdReport.done({}); }
  else if (mode('diagnose')) {
    const list = accounts(); summary(list);
    notify('登录兼容模式 ' + VERSION, '已保存账号：' + list.length + '\n最近请求：' + (read('gzd_v2ex_request_seen_at') || '未命中') + '\n最近响应：' + (read('gzd_v2ex_response_seen_at') || '未命中') + '\n捕获状态：' + (read('gzd_v2ex_capture_status') || '无记录，请开启星枢凭证 · V2EX并刷新页面') + '\n先正常登录，再临时开启V2EX临时凭证捕获插件，刷新每日奖励页；捕获后关闭临时插件。已有账号仍可定时签到。', true); gzdReport.done();
  }
  else if (mode('notify-test')) { notify('通知测试', '仅测试 Loon 通知，不执行签到。', true); gzdReport.done(); }
  else if (mode('capture')) { notify('自动捕获入口', '正常登录后临时开启V2EX临时凭证捕获插件，刷新每日奖励页，捕获后关闭。'); gzdReport.done(); }
  else run().catch(() => {gzdReport.event('failed'); return notify('初始化失败', '请检查 Loon 本机存储及脚本运行状态');}).finally(() => gzdReport.done());
})();
