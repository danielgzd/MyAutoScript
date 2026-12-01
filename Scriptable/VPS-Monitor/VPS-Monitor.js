// Variables used by Scriptable.
// icon-color: blue; icon-glyph: server;
const namespace = encodeURIComponent(Script.name());
const fm = FileManager.local(),
  file = fm.joinPath(fm.libraryDirectory(), 'vps-monitor-single-' + namespace + '.json');
let servers = [];
try {
  if (fm.fileExists(file)) servers = JSON.parse(fm.readString(file));
} catch (_) {}
// 原始脚本仅迁移旧配置的第一台；副本始终独立配置。
if (!fm.fileExists(file) && Script.name() === 'VPS-Monitor') {
  try {
    const legacy = fm.joinPath(fm.libraryDirectory(), 'vps-monitor-servers-v1.json');
    if (fm.fileExists(legacy)) {
      const old = JSON.parse(fm.readString(legacy));
      if (old.length) {
        servers = [old[0]];
        const oldKey = 'vps-monitor-' + old[0].id;
        if (Keychain.contains(oldKey))
          Keychain.set('vps-monitor-' + namespace + '-' + old[0].id, Keychain.get(oldKey));
        fm.writeString(file, JSON.stringify(servers));
      }
    }
  } catch (_) {}
}
const key = (id) => 'vps-monitor-' + namespace + '-' + id;
const save = () => {
  servers = servers.slice(0, 1);
  fm.writeString(file, JSON.stringify(servers));
};
async function menu(title, items) {
  const a = new Alert();
  a.title = title;
  items.forEach((t) => a.addAction(t));
  a.addCancelAction('取消');
  return await a.presentSheet();
}
async function edit(index) {
  const old = servers[index] || { id: UUID.string(), name: '新服务器', url: '' };
  const a = new Alert();
  a.title = '服务器配置';
  a.message = '填写 HTTPS 监控接口，不是 SSH 地址。令牌保存在 Keychain。';
  a.addTextField('名称，例如韩国', old.name);
  a.addTextField('https://域名/v1/status', old.url);
  a.addSecureTextField('访问令牌（留空保留）', '');
  a.addAction('保存');
  a.addCancelAction('取消');
  if ((await a.presentAlert()) !== 0) return;
  const name = a.textFieldValue(0).trim(),
    url = a.textFieldValue(1).trim(),
    token = a.textFieldValue(2).trim();
  if (!name || !/^https:\/\//i.test(url)) {
    const e = new Alert();
    e.title = '名称不能为空，接口必须使用 HTTPS';
    e.addAction('知道了');
    await e.presentAlert();
    return;
  }
  if (token) Keychain.set(key(old.id), token);
  servers[index] = { id: old.id, name, url };
  save();
}
async function query(s) {
  const cache = fm.joinPath(fm.libraryDirectory(), key(s.id) + '.json');
  try {
    if (!Keychain.contains(key(s.id))) throw Error('未配置令牌');
    const req = new Request(s.url);
    req.timeoutInterval = 15;
    req.headers = { Authorization: 'Bearer ' + Keychain.get(key(s.id)) };
    const body = await req.loadString();
    const status = req.response?.statusCode;
    if (status === 401 || status === 403) throw Error('访问令牌验证失败，请重新导入配置');
    if (status !== 200) throw Error('HTTP ' + status + '，请检查接口地址');
    let d;
    try {
      d = JSON.parse(body);
    } catch (_) {
      throw Error('接口返回非 JSON，可能被网络或代理拦截');
    }
    if (
      req.response.statusCode !== 200 ||
      d.version !== 1 ||
      !Number.isFinite(d.timestamp) ||
      !d.cpu ||
      !d.memory ||
      !d.disk ||
      !d.network
    )
      throw Error('接口不兼容');
    fm.writeString(cache, JSON.stringify(d));
    return { s, d, stale: Date.now() / 1000 - d.timestamp > 60 };
  } catch (e) {
    const raw = String(e?.message || '');
    const error = /令牌|HTTP|非 JSON|接口不兼容/.test(raw)
      ? raw
      : /timed? ?out|timeout|超时/i.test(raw)
        ? '网络请求超时，请检查代理线路'
        : /certificate|ssl|tls|证书/i.test(raw)
          ? 'HTTPS 证书连接失败'
          : '无法连接接口，请检查网络或代理';
    try {
      return { s, d: JSON.parse(fm.readString(cache)), stale: true, error };
    } catch (_) {
      return { s, d: null, stale: true, error };
    }
  }
}
function text(p, v, size, color = '#EAF4FF', bold = false) {
  const t = p.addText(String(v));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}
function percent(n) {
  return Number.isFinite(n) ? n.toFixed(0) + '%' : '—';
}
function bytes(n) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1073741824) return (n / 1073741824).toFixed(1) + 'G';
  if (n >= 1048576) return (n / 1048576).toFixed(1) + 'M';
  return (n / 1024).toFixed(0) + 'K';
}
function bar(p, n, color) {
  const ctx = new DrawContext();
  ctx.size = new Size(300, 8);
  ctx.opaque = false;
  ctx.setFillColor(new Color('#2C3C53'));
  ctx.fillRect(new Rect(0, 0, 300, 8));
  ctx.setFillColor(new Color(color));
  ctx.fillRect(new Rect(0, 0, 3 * Math.min(100, Math.max(0, n || 0)), 8));
  const i = p.addImage(ctx.getImage());
  i.imageSize = new Size(120, 4);
  i.resizable = true;
}
function metric(p, title, n, color) {
  const c = p.addStack();
  c.layoutVertically();
  const r = c.addStack();
  text(r, title, 9, '#8FA7C4');
  r.addSpacer();
  text(r, percent(n), 11, color, true);
  c.addSpacer(4);
  bar(c, n, color);
}
function title(p, r) {
  const row = p.addStack();
  row.centerAlignContent();
  text(row, r.stale ? '●' : '●', 10, r.stale ? '#FFB75F' : '#43E2B2');
  row.addSpacer(5);
  text(row, r.s.name, 13, '#EDF5FF', true);
  row.addSpacer();
  text(row, r.d ? (r.stale ? '缓存/过期' : '已连接') : '连接失败', 9, '#92ABC9');
}
let demoMode = args.widgetParameter === 'demo';
function demoResults() {
  return ['美国 · US', '韩国 · KR', '巴西 · BR'].map((name, i) => ({
    s: { name },
    stale: false,
    d: {
      timestamp: Date.now() / 1000,
      cpu: { percent: [24, 38, 12][i], cores: 2, load: [0.42, 0.35, 0.28] },
      memory: {
        percent: [48, 63, 31][i],
        used: [1.9, 2.5, 1.2][i] * 1073741824,
        total: 4 * 1073741824,
      },
      disk: { percent: [36, 52, 27][i], used: 18 * 1073741824, total: 50 * 1073741824 },
      network: {
        rxBytes: 125 * 1073741824,
        txBytes: 68 * 1073741824,
        rxBytesPerSecond: [820000, 2400000, 128000][i],
        txBytesPerSecond: [320000, 780000, 64000][i],
      },
      hostname: 'demo-vps',
      uptime: (i + 3) * 86400,
    },
  }));
}
function resourceChart(p, d, small, height, width) {
  const ctx = new DrawContext();
  ctx.size = new Size(small ? 240 : 600, small ? 150 : 100);
  ctx.opaque = false;
  if (small) {
    const center = new Point(74, 74),
      radius = 54;
    const known = Number.isFinite(d.cpu.percent),
      ratio = known ? Math.max(0, Math.min(1, d.cpu.percent / 100)) : 0;
    for (let i = 0; i < 100; i++) {
      const angle = (i / 100) * Math.PI * 2 - Math.PI / 2;
      ctx.setFillColor(new Color(i < ratio * 100 ? '#59DDF2' : '#2C3C53'));
      ctx.fillEllipse(
        new Rect(
          center.x + Math.cos(angle) * radius - 4,
          center.y + Math.sin(angle) * radius - 4,
          8,
          8,
        ),
      );
    }
    ctx.setTextColor(new Color('#EAF4FF'));
    ctx.setFont(Font.boldSystemFont(25));
    ctx.setTextAlignedCenter();
    ctx.drawTextInRect(percent(d.cpu.percent), new Rect(20, 54, 108, 34));
    ctx.setFont(Font.systemFont(13));
    ctx.setTextColor(new Color('#8FA7C4'));
    ctx.drawTextInRect('CPU', new Rect(20, 88, 108, 22));
    ctx.setTextAlignedLeft();
    ctx.setFont(Font.boldSystemFont(16));
    ctx.setTextColor(new Color('#B197FF'));
    ctx.drawText('内存 ' + percent(d.memory.percent), new Point(150, 43));
    ctx.setTextColor(new Color('#FFBA71'));
    ctx.drawText('磁盘 ' + percent(d.disk.percent), new Point(150, 83));
  } else {
    const entries = [
      ['CPU', d.cpu.percent, '#59DDF2'],
      ['内存', d.memory.percent, '#B197FF'],
      ['磁盘', d.disk.percent, '#FFBA71'],
    ];
    entries.forEach((v, i) => {
      const y = i * 33;
      ctx.setFont(Font.systemFont(15));
      ctx.setTextColor(new Color('#B6CBE0'));
      ctx.drawText(v[0], new Point(0, y));
      ctx.setFillColor(new Color('#2C3C53'));
      ctx.fillRect(new Rect(60, y + 3, 450, 15));
      ctx.setFillColor(new Color(v[2]));
      ctx.fillRect(new Rect(60, y + 3, (450 * Math.max(0, Math.min(100, v[1] || 0))) / 100, 15));
      ctx.setTextColor(new Color(v[2]));
      ctx.drawText(percent(v[1]), new Point(525, y));
    });
  }
  const image = p.addImage(ctx.getImage());
  image.resizable = true;
  image.imageSize = new Size(
    width || (small ? 130 : 270),
    small ? (width === 150 ? 86 : 76) : height || 45,
  );
}
function infoRow(parent, name, value, color) {
  const row = parent.addStack();
  text(row, name, 12, '#A4BBD3');
  row.addSpacer();
  text(row, value, 13, color || '#F0F6FF', true);
}
function largeTile(parent, name, value, detail, color) {
  const c = parent.addStack();
  c.layoutVertically();
  c.backgroundColor = new Color('#1D324C');
  c.cornerRadius = 12;
  c.setPadding(6, 10, 6, 10);
  text(c, name, 10, '#A4BBD3');
  c.addSpacer(2);
  text(c, value, 20, color, true);
  c.addSpacer(2);
  text(c, detail, 9, '#9AB2CD');
  c.addSpacer();
}
function denseDashboard(d, family) {
  const large = family === 'large',
    W = 900,
    H = large ? 840 : 270;
  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  function txt(t, x, y, size, color, bold) {
    ctx.setTextAlignedLeft();
    ctx.setFont(bold ? Font.boldSystemFont(size) : Font.systemFont(size));
    ctx.setTextColor(new Color(color || '#EAF4FF'));
    ctx.drawTextInRect(String(t), new Rect(x, y, W - x - 12, size * 1.5));
  }
  function rect(x, y, w, h, color) {
    ctx.setFillColor(new Color(color));
    ctx.fillRect(new Rect(x, y, w, h));
  }
  function line(y) {
    rect(0, y, W, 2, '#31526E');
  }
  const colors = ['#54E6FF', '#C1A2FF', '#FFC47A'];
  const rows = [
    ['CPU', d.cpu.percent],
    ['内存', d.memory.percent],
    ['磁盘', d.disk.percent],
  ];
  rows.forEach((v, i) => {
    const x = i * 305;
    rect(x, 0, 285, large ? 175 : 155, '#162F49');
    txt(v[0] + ' / USAGE', x + 16, 12, 27, '#A4BED7');
    txt(percent(v[1]), x + 16, 44, large ? 79 : 68, colors[i], true);
    rect(x + 16, large ? 146 : 128, 250, 8, '#30445D');
    rect(
      x + 16,
      large ? 146 : 128,
      (250 * Math.min(100, Math.max(0, v[1] || 0))) / 100,
      8,
      colors[i],
    );
  });
  if (!large) {
    txt('↓ ' + bytes(d.network.rxBytesPerSecond) + '/s', 5, 170, 45, '#68E7CC', true);
    txt('↑ ' + bytes(d.network.txBytesPerSecond) + '/s', 470, 170, 45, '#76BFFF', true);
    txt(
      '运行 ' + Math.floor(d.uptime / 86400) + ' 天 · ' + (d.cpu.cores || '—') + ' 核',
      5,
      231,
      27,
      '#A4BED7',
    );
    return ctx.getImage();
  }
  line(195);
  txt('PROCESSOR / 处理器', 0, 210, 25, '#64DCFA');
  txt((d.cpu.cores || '—') + ' 核', 660, 205, 36, '#EAF4FF', true);
  txt('负载 1 / 5 / 15 分钟', 0, 254, 27, '#A4BED7');
  txt(
    Array.isArray(d.cpu.load) ? d.cpu.load.map((n) => Number(n).toFixed(2)).join(' / ') : '—',
    420,
    249,
    35,
    '#EAF4FF',
    true,
  );
  line(300);
  const gb = (n) => (Number.isFinite(n) ? (n / 1073741824).toFixed(2) + ' GB' : '—');
  function capacity(y, name, o, color) {
    txt(name, 0, y, 29, color, true);
    txt('已用 ' + gb(o.used), 0, y + 43, 33, '#EAF4FF', true);
    txt('总量 ' + gb(o.total), 450, y + 43, 30, '#B4CAE0');
    txt(
      '可用 ' +
        gb(
          Number.isFinite(o.total) && Number.isFinite(o.used)
            ? Math.max(0, o.total - o.used)
            : null,
        ),
      450,
      y,
      30,
      '#B4CAE0',
    );
  }
  capacity(316, 'MEMORY / 内存', d.memory, colors[1]);
  line(410);
  capacity(425, 'DISK / 根分区', d.disk, colors[2]);
  line(520);
  txt('NETWORK / 网络吞吐', 0, 535, 25, '#64DCFA');
  txt('下载 ↓', 0, 579, 28, '#A4BED7');
  txt('上传 ↑', 470, 579, 28, '#A4BED7');
  txt(bytes(d.network.rxBytesPerSecond) + '/s', 0, 618, 61, '#68E7CC', true);
  txt(bytes(d.network.txBytesPerSecond) + '/s', 470, 618, 61, '#76BFFF', true);
  txt('累计 ' + gb(d.network.rxBytes), 0, 696, 29, '#A4BED7');
  txt('累计 ' + gb(d.network.txBytes), 470, 696, 29, '#A4BED7');
  line(746);
  txt('UPTIME / 连续运行', 0, 762, 23, '#64DCFA');
  const days = Math.floor(d.uptime / 86400),
    hours = Math.floor((d.uptime % 86400) / 3600),
    mins = Math.floor((d.uptime % 3600) / 60);
  txt(days + '天 ' + hours + '小时 ' + mins + '分钟', 0, 795, 32, '#EAF4FF', true);
  return ctx.getImage();
}
// Carbon-inspired composition; original implementation, no upstream assets copied.
function carbonPalette() {
  return Device.isUsingDarkAppearance()
    ? {
        bg: '#0C0D12',
        card: '#181A22',
        ink: '#E9EBF5',
        muted: '#9AA1B2',
        line: '#30323D',
        accent: '#8B95FF',
        blue: '#60A5FA',
        green: '#34D399',
        orange: '#FBB03B',
        purple: '#A78BFA',
      }
    : {
        bg: '#F3F4F8',
        card: '#FFFFFF',
        ink: '#1A1F36',
        muted: '#72778A',
        line: '#E5E7EE',
        accent: '#4F5BEA',
        blue: '#3B82F6',
        green: '#16A34A',
        orange: '#E8870B',
        purple: '#8B5CF6',
      };
}
function carbonCanvas(d, family, p) {
  const small = family === 'small',
    large = family === 'large';
  const W = small ? 140 : 300,
    H = small ? 112 : large ? 286 : 80,
    scale = 3;
  const c = new DrawContext();
  c.size = new Size(W * scale, H * scale);
  c.opaque = false;
  function rect(x, y, w, h, color, r = 0) {
    c.setFillColor(new Color(color));
    if (r) {
      const path = new Path();
      path.addRoundedRect(
        new Rect(x * scale, y * scale, w * scale, h * scale),
        r * scale,
        r * scale,
      );
      c.addPath(path);
      c.fillPath();
    } else c.fillRect(new Rect(x * scale, y * scale, w * scale, h * scale));
  }
  function t(v, x, y, size, color = p.ink, bold = false, width = W - x) {
    c.setTextAlignedLeft();
    c.setTextColor(new Color(color));
    c.setFont(bold ? Font.boldSystemFont(size * scale) : Font.systemFont(size * scale));
    c.drawTextInRect(String(v), new Rect(x * scale, y * scale, width * scale, size * 1.35 * scale));
  }
  function ring(cx, cy, r, n, color) {
    const ratio = Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
    for (let j = 0; j < 100; j++) {
      const a = (j * Math.PI) / 50 - Math.PI / 2;
      c.setFillColor(new Color(j < ratio ? color : p.line));
      c.fillEllipse(
        new Rect(
          (cx + Math.cos(a) * r - 1.7) * scale,
          (cy + Math.sin(a) * r - 1.7) * scale,
          3.4 * scale,
          3.4 * scale,
        ),
      );
    }
    c.setTextAlignedCenter();
    c.setTextColor(new Color(p.ink));
    c.setFont(Font.boldSystemFont((small ? 22 : 23) * scale));
    c.drawTextInRect(
      percent(n),
      new Rect((cx - r) * scale, (cy - 14) * scale, r * 2 * scale, 31 * scale),
    );
  }
  const values = [
    ['CPU', d.cpu.percent, p.blue],
    ['内存', d.memory.percent, p.purple],
    ['磁盘', d.disk.percent, p.orange],
  ];
  if (small) {
    ring(34, 39, 29, d.cpu.percent, p.blue);
    t('CPU', 21, 75, 10, p.muted);
    t('内存', 80, 8, 10, p.muted);
    t(percent(d.memory.percent), 80, 22, 20, p.purple, true);
    t('磁盘', 80, 51, 10, p.muted);
    t(percent(d.disk.percent), 80, 65, 20, p.orange, true);
    t('↓ ' + bytes(d.network.rxBytesPerSecond) + '/s', 0, 98, 10, p.green);
    t('↑ ' + bytes(d.network.txBytesPerSecond) + '/s', 77, 98, 10, p.blue);
  } else {
    rect(0, 0, W, large ? 108 : 80, p.card, 14);
    values.forEach((v, i) => {
      const x = 50 + i * 100;
      ring(x, large ? 43 : 31, large ? 29 : 23, v[1], v[2]);
      t(v[0], x - 25, large ? 80 : 61, 11, p.muted, false, 60);
    });
    if (large) {
      rect(0, 116, W, 76, p.card, 14);
      t('网络吞吐', 12, 124, 11, p.muted);
      t('下载 ↓', 12, 143, 10, p.green);
      t('上传 ↑', 162, 143, 10, p.blue);
      t(bytes(d.network.rxBytesPerSecond) + '/s', 12, 157, 23, p.ink, true, 138);
      t(bytes(d.network.txBytesPerSecond) + '/s', 162, 157, 23, p.ink, true, 138);
      const gb = (n) => (Number.isFinite(n) ? (n / 1073741824).toFixed(1) + 'G' : '—');
      rect(0, 200, W, 86, p.card, 14);
      const load = Array.isArray(d.cpu.load)
        ? d.cpu.load.map((n) => Number(n).toFixed(2)).join(' / ')
        : '—';
      const entries = [
        ['内存 已用 / 总量', gb(d.memory.used) + ' / ' + gb(d.memory.total)],
        ['磁盘 已用 / 总量', gb(d.disk.used) + ' / ' + gb(d.disk.total)],
        ['接收 / 发送累计', gb(d.network.rxBytes) + ' / ' + gb(d.network.txBytes)],
        ['负载 1 / 5 / 15', load],
      ];
      entries.forEach((v, i) => {
        const y = 207 + i * 18;
        t(v[0], 12, y, 10, p.muted);
        t(v[1], 146, y, 11, p.ink, true, 145);
      });
    }
  }
  return { image: c.getImage(), width: W, height: H };
}
async function build(family) {
  const w = new ListWidget(),
    p = carbonPalette();
  w.backgroundColor = new Color(p.bg);
  w.setPadding(12, 14, 10, 14);
  w.url = 'scriptable:///run?scriptName=' + encodeURIComponent(Script.name());
  w.refreshAfterDate = new Date(Date.now() + 5 * 60000);
  const small = family === 'small',
    large = family === 'large';
  if (!servers.length && !demoMode) {
    text(w, 'VPS Monitor', 18, p.ink, true);
    w.addSpacer(10);
    text(w, '运行脚本配置服务器', 12, p.muted);
    return w;
  }
  const r = demoMode ? demoResults()[0] : await query(servers[0]);
  const top = w.addStack();
  top.centerAlignContent();
  text(top, r.s.name, small ? 14 : 17, p.ink, true);
  top.addSpacer();
  text(top, demoMode ? '演示' : r.stale ? '● 过期' : '● 在线', 10, r.stale ? p.orange : p.green);
  w.addSpacer(small ? 5 : 8);
  if (!r.d) {
    text(w, '连接不可用', 18, p.ink, true);
    w.addSpacer(6);
    const e = text(w, r.error || '请检查接口与令牌', 11, p.muted);
    e.lineLimit = 3;
    return w;
  }
  const drawn = carbonCanvas(r.d, family, p);
  const image = w.addImage(drawn.image);
  image.imageSize = new Size(small ? 125 : drawn.width, small ? 100 : drawn.height);
  image.resizable = true;
  if (family === 'medium') {
    w.addSpacer(4);
    const row = w.addStack();
    text(row, '↓ ' + bytes(r.d.network.rxBytesPerSecond) + '/s', 12, p.green, true);
    row.addSpacer();
    text(row, '↑ ' + bytes(r.d.network.txBytesPerSecond) + '/s', 12, p.blue, true);
  }
  w.addSpacer();
  const footer = w.addStack();
  const d = r.d;
  text(
    footer,
    large
      ? (d.cpu.cores || '—') + ' 核 · 运行 ' + Math.floor(d.uptime / 86400) + '天'
      : demoMode
        ? '演示数据'
        : '运行 ' + Math.floor(d.uptime / 86400) + '天',
    9,
    p.muted,
  );
  footer.addSpacer();
  text(footer, demoMode ? '非实测' : new Date(d.timestamp * 1000).toLocaleTimeString(), 9, p.muted);
  return w;
}

// One-time private configuration handoff. Tokens are moved into device Keychain.
async function importPrivateSetup() {
  const cloud = FileManager.iCloud();
  const setup = cloud.joinPath(cloud.documentsDirectory(), Script.name() + '.setup.json');
  if (!cloud.fileExists(setup)) return false;
  await cloud.downloadFileFromiCloud(setup);
  const data = JSON.parse(cloud.readString(setup));
  if (
    !data.name ||
    !/^https:\/\//.test(data.url) ||
    typeof data.token !== 'string' ||
    data.token.length < 32
  )
    throw new Error('导入配置无效');
  const id = servers[0]?.id || UUID.string();
  Keychain.set(key(id), data.token);
  servers = [{ id, name: data.name, url: data.url }];
  save();
  cloud.remove(setup);
  return true;
}
if (!config.runsInWidget && (await importPrivateSetup())) {
  await (await build('large')).presentLarge();
}
if (config.runsInWidget) {
  Script.setWidget(await build(config.widgetFamily || 'medium'));
} else {
  while (true) {
    const n = await menu(Script.name(), [
      '配置本脚本的服务器',
      '预览小号',
      '预览中号',
      '预览大号',
      '演示三种尺寸',
      '检测连接',
    ]);
    if (n < 0) break;
    if (n === 0) await edit(0);
    else if (n === 1) await (await build('small')).presentSmall();
    else if (n === 2) await (await build('medium')).presentMedium();
    else if (n === 3) await (await build('large')).presentLarge();
    else if (n === 5) {
      const alert = new Alert();
      alert.title = '连接检测';
      if (!servers[0]) alert.message = '请先配置服务器';
      else {
        const result = await query(servers[0]);
        alert.message =
          result.error ||
          '连接成功，采集时间：' + new Date(result.d.timestamp * 1000).toLocaleString();
      }
      alert.addAction('完成');
      await alert.presentAlert();
    } else {
      demoMode = true;
      await (await build('small')).presentSmall();
      await (await build('medium')).presentMedium();
      await (await build('large')).presentLarge();
      demoMode = false;
    }
  }
}
Script.complete();
