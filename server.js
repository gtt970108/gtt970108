'use strict';
/*
 * 知几 · 新闻自动出题服务（零依赖，Node 18+）
 * - 定时抓取 RSS 新闻（只保存标题、来源、链接，不保存正文）
 * - 敏感词预过滤 → 调用大模型（OpenAI 兼容接口，默认 DeepSeek）判断能否出题并生成题目
 * - 管理员审核上线、结算
 * - 提供网站页面与 JSON 接口
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const CFG_FILE = path.join(ROOT, 'config.json');
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'news.json');
const PUBLIC = path.join(ROOT, 'public');

const GN = (q) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=zh-CN&gl=CN&ceid=CN:zh-Hans';
const GT = (t) => 'https://news.google.com/rss/headlines/section/topic/' + t + '?hl=zh-CN&gl=CN&ceid=CN:zh-Hans';

const DEFAULT_CFG = {
  port: 3000,
  host: '127.0.0.1',
  adminToken: '',
  fetchIntervalMin: 10,        // 每隔多少分钟抓一次
  maxAnalyzePerCycle: 12,      // 每轮最多交给 AI 分析几条（控制费用）
  maxItemsPerFeed: 8,          // 每个源每轮最多取几条新条目
  autoApproveLow: false,       // 低风险题是否自动上线
  llm: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: '' },
  feeds: [
    { name: '科技新闻', cat: '科技', url: GT('TECHNOLOGY') },
    { name: '体育新闻', cat: '体育', url: GT('SPORTS') },
    { name: '财经新闻', cat: '经济', url: GT('BUSINESS') },
    { name: '娱乐新闻', cat: '娱乐', url: GT('ENTERTAINMENT') },
    { name: '加密货币', cat: '加密货币', url: GN('比特币 OR 以太坊') },
    { name: '电竞', cat: '电竞', url: GN('电竞 比赛') }
  ],
  // 命中即过滤，不交给 AI（省钱，也是强制规则）
  blacklist: ['死亡', '身亡', '遇难', '伤亡', '受伤', '去世', '逝世', '丧生', '灾难', '地震', '洪水', '火灾', '爆炸', '袭击',
    '枪击', '恐怖', '战争', '战事', '空袭', '导弹', '军事', '谋杀', '凶杀', '杀人', '犯罪', '逮捕', '强奸', '性侵', '自杀',
    '自残', '吸毒', '儿童', '未成年', '学生', '疾病', '病毒', '疫情', '癌', '选举', '大选', '总统', '总理', '主席', '政府',
    '政党', '抗议', '示威', '恋情', '出轨', '离婚', '隐私']
};

function loadCfg() {
  let user = {};
  try { user = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); } catch (e) { /* 使用默认值 */ }
  const c = Object.assign({}, DEFAULT_CFG, user);
  c.llm = Object.assign({}, DEFAULT_CFG.llm, user.llm || {});
  // DeepSeek 需要关闭思考模式；其他服务商（如 Gemini）不认识这个参数，不能带
  if (!('extraBody' in (user.llm || {})) && /deepseek/.test(c.llm.baseUrl)) c.llm.extraBody = { thinking: { type: 'disabled' } };
  if (!c.adminToken) {
    c.adminToken = crypto.randomBytes(16).toString('hex');
    console.warn('[提示] config.json 未设置 adminToken，本次启动临时口令：' + c.adminToken);
  }
  return c;
}
function saveCfgPatch(patch) {
  let user = {};
  try { user = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); } catch (e) { /* 新建 */ }
  Object.assign(user, patch);
  fs.writeFileSync(CFG_FILE, JSON.stringify(user, null, 2));
}
let cfg = loadCfg();

/* ---------------- 数据 ---------------- */
let db = { news: [], seen: [] };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch (e) { /* 首次运行 */ }
const seen = new Set(db.seen);
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      db.seen = [...seen].slice(-5000);
      db.news = db.news.slice(0, 400);
      const tmp = DATA_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DATA_FILE);
    } catch (e) { console.error('[保存失败]', e.message); }
  }, 800);
}
const uid = () => crypto.randomBytes(5).toString('hex');
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const normTitle = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase().slice(0, 40);

/* ---------------- RSS ---------------- */
function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .trim();
}
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i')); return m ? decode(m[1]) : ''; };
function parseRss(xml) {
  const items = [];
  const re = /<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const it = m[0];
    let link = tag(it, 'link');
    if (!link) { const lm = it.match(/<link[^>]*href="([^"]+)"/i); if (lm) link = lm[1]; }
    const src = tag(it, 'source');
    let title = tag(it, 'title');
    if (src && title.endsWith(' - ' + src)) title = title.slice(0, -(src.length + 3));
    const date = Date.parse(tag(it, 'pubDate') || tag(it, 'published') || tag(it, 'updated')) || Date.now();
    if (title && link) items.push({ title: title.slice(0, 200), link: link.slice(0, 1000), src, t: date });
  }
  return items;
}
async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (zhiji-news-bot)' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

/* ---------------- 过滤与 AI 出题 ---------------- */
function hitBlacklist(text) { return cfg.blacklist.find((w) => text.includes(w)); }

const SYSTEM_PROMPT = `你是预测市场的出题编辑。根据一条新闻，判断能否出一道“未来可验证”的预测题，只输出 JSON，不要输出其他文字。
出题要求：
1. 必须是将来才揭晓、有明确判定标准的事件。结果已经发生、纯评论、无法公开核实的，不出题。
2. 揭晓时间在 1 小时到 90 天之内。
3. 禁止涉及：死亡、伤亡、灾难、暴力、犯罪、战争、军事、疾病、自杀、未成年人、个人隐私与感情、选举与政治人物。
4. 不出能被单个当事人随意决定结果的题。
5. 结果不确定、波动大恰恰适合出题。价格类可以出“某日某时价格是否高于某个价位”；比赛可以出“谁会赢”；发布会、数据公布、票房、榜单都可以。只要截止后能用公开数据核实即可。
6. 新闻本身已经是结果时，可以改为预测它的下一步（例如下一场比赛、下个月的数据）。
7. 结算规则写清楚：以哪个公开来源、哪个时间点为准，什么情况算“是”或某个选项。
8. 简体中文。二元题题目 40 字以内、以“吗？”结尾；多选题以“？”结尾，选项 2–6 个且互斥、覆盖全部情况（必要时加“其他”）。
输出格式：
{"suitable":true或false,"reason":"不适合时写原因","title":"题目","type":"binary或multi","outcomes":["是","否"]或多选项,"probs":[与选项对应的初始概率，和为1],"close_at":"截止时间，ISO8601 带时区","rules":"结算规则","source":"结算来源","risk":"低、中或高"}`;

async function askLLM(n) {
  const body = Object.assign({}, cfg.llm.extraBody || {}, {
    model: cfg.llm.model,
    temperature: 0.3,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `当前时间：${new Date().toISOString()}\n分类：${n.cat}\n新闻标题：${n.title}\n新闻来源：${n.src || '未知'}\n发布时间：${new Date(n.t).toISOString()}` }
    ]
  });
  const r = await fetch(cfg.llm.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.llm.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000)
  });
  if (!r.ok) throw new Error('AI 接口返回 ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  const txt = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  const s = String(txt || '').replace(/^```(?:json)?|```$/g, '').trim();
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
}

function validate(n, a) {
  if (!a || a.suitable !== true) return { reject: 'AI 判断不适合出题：' + String((a && a.reason) || '无明确的未来可验证结果').slice(0, 80) };
  const title = String(a.title || '').trim().slice(0, 80);
  const rules = String(a.rules || '').trim().slice(0, 400);
  const source = String(a.source || '').trim().slice(0, 80);
  if (title.length < 6 || !rules || !source) return { reject: 'AI 返回的题目不完整' };
  const bad = hitBlacklist(title + rules);
  if (bad) return { reject: '题目命中禁止词：' + bad };
  const closeAt = Date.parse(a.close_at);
  const now = Date.now();
  if (!(closeAt > now + 3600e3 && closeAt < now + 90 * 864e5)) return { reject: '截止时间不在 1 小时到 90 天之内' };
  const risk = ['低', '中', '高'].includes(a.risk) ? a.risk : '中';
  if (risk === '高') return { reject: 'AI 评估风险高' };
  const clamp = (x) => Math.min(0.97, Math.max(0.03, Number(x) || 0));
  if (a.type === 'multi') {
    const outs = [...new Set((a.outcomes || []).map((o) => String(o).trim().slice(0, 20)).filter(Boolean))];
    if (outs.length < 2 || outs.length > 6) return { reject: '多选题选项数量不合规' };
    let p = outs.map((_, i) => clamp((a.probs || [])[i] || 1 / outs.length));
    const sum = p.reduce((x, y) => x + y, 0);
    p = p.map((x) => Math.round((x / sum) * 100) / 100);
    return { draft: { title, outcomes: outs, p, closeAt, rules, source, settle: 'manual', risk } };
  }
  const p = Math.round(clamp((a.probs || [])[0] || 0.5) * 100) / 100;
  return { draft: { title, p, closeAt, rules, source, settle: 'manual', risk } };
}

async function analyze(n) {
  const bad = hitBlacklist(n.title);
  if (bad) { n.status = 'rejected'; n.reject = '命中禁止词：' + bad; return; }
  if (!cfg.llm.apiKey) { n.status = 'rejected'; n.reject = '未配置 AI 接口 Key，无法自动出题'; n.retry = true; return; }
  n.tries = (n.tries || 0) + 1;
  try {
    const v = validate(n, await askLLM(n));
    if (v.reject) { n.status = 'rejected'; n.reject = v.reject; return; }
    n.draft = v.draft;
    n.status = 'drafted';
    if (cfg.autoApproveLow && v.draft.risk === '低') { n.status = 'live'; n.approvedAt = Date.now(); }
  } catch (e) {
    n.status = 'rejected';
    n.reject = 'AI 处理失败：' + String(e.message).slice(0, 80);
    n.retry = n.tries < 3;
    console.error('[AI]', e.message);
  }
}

/* ---------------- 抓取循环 ---------------- */
let running = false, lastRun = 0, nextRun = 0;
async function cycle() {
  if (running) return;
  running = true; lastRun = Date.now();
  try {
    const fresh = [];
    for (const f of cfg.feeds) {
      try {
        const items = parseRss(await fetchText(f.url)).sort((a, b) => b.t - a.t).slice(0, 30);
        let k = 0;
        for (const it of items) {
          const h1 = hash(it.link), h2 = hash(normTitle(it.title));
          if (seen.has(h1) || seen.has(h2)) continue;
          seen.add(h1); seen.add(h2);
          if (Date.now() - it.t > 3 * 864e5) continue; // 只要 3 天内的新闻
          fresh.push({ id: uid(), t: it.t, fetchedAt: Date.now(), cat: f.cat, title: it.title, link: it.link, src: it.src || f.name, status: 'analyzing' });
          if (++k >= cfg.maxItemsPerFeed) break;
        }
      } catch (e) { console.error('[抓取失败]', f.name, e.message); }
    }
    fresh.sort((a, b) => b.t - a.t);
    // 之前因为没配 Key、余额不足等原因失败的新闻（24 小时内），重新排队分析
    const retry = db.news.filter((n) => (n.retry || n.reject === '本轮分析名额已满，跳过') && n.status === 'rejected' && Date.now() - n.t < 864e5).sort((a, b) => b.t - a.t).slice(0, cfg.maxAnalyzePerCycle);
    db.news.unshift(...fresh);
    save();
    console.log(`[抓取] 新增 ${fresh.length} 条`);
    const queue = fresh.slice(0, cfg.maxAnalyzePerCycle);
    for (const n of fresh.slice(cfg.maxAnalyzePerCycle)) { n.status = 'rejected'; n.reject = '排队中，等待后续轮次分析'; n.retry = true; }
    if (cfg.llm.apiKey) for (const n of retry) { if (queue.length >= cfg.maxAnalyzePerCycle) break; n.status = 'analyzing'; n.retry = false; delete n.reject; queue.push(n); }
    for (const n of queue) { await analyze(n); save(); }
  } finally {
    running = false;
    nextRun = Date.now() + cfg.fetchIntervalMin * 60e3;
    save();
  }
}
function schedule() {
  cycle().catch((e) => console.error('[循环]', e));
  setInterval(() => cycle().catch((e) => console.error('[循环]', e)), Math.max(2, cfg.fetchIntervalMin) * 60e3);
}

/* ---------------- HTTP ---------------- */
function send(res, code, obj, type) {
  const body = type ? obj : JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 2e4) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { resolve({}); } });
  });
}
function isAdmin(req) {
  const t = String(req.headers['x-admin-token'] || '');
  const a = Buffer.from(t), b = Buffer.from(cfg.adminToken);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const pub = (n) => ({ id: n.id, t: n.t, cat: n.cat, title: n.title, link: n.link, src: n.src, status: n.status, reject: n.reject, draft: n.draft, resolution: n.resolution });

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'index.html')), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && p === '/api/health') {
      return send(res, 200, { ok: true, ai: !!cfg.llm.apiKey, model: cfg.llm.model, autoApproveLow: cfg.autoApproveLow, interval: cfg.fetchIntervalMin, lastRun, nextRun, running });
    }
    if (req.method === 'GET' && p === '/api/news') {
      return send(res, 200, { items: db.news.slice(0, 150).map(pub), lastRun, nextRun, running });
    }
    if (p.startsWith('/api/admin/')) {
      if (req.method !== 'POST') return send(res, 405, { error: '方法不允许' });
      if (!isAdmin(req)) return send(res, 401, { error: '管理员口令错误' });
      const body = await readBody(req);
      const parts = p.split('/'); // ['', 'api', 'admin', action, id?]
      const action = parts[3], id = parts[4];
      if (action === 'check') return send(res, 200, { ok: true });
      if (action === 'fetch') { cycle().catch(() => {}); return send(res, 200, { ok: true }); }
      if (action === 'settings') {
        if (typeof body.autoApproveLow === 'boolean') { cfg.autoApproveLow = body.autoApproveLow; saveCfgPatch({ autoApproveLow: body.autoApproveLow }); }
        return send(res, 200, { ok: true, autoApproveLow: cfg.autoApproveLow });
      }
      const n = db.news.find((x) => x.id === id);
      if (!n) return send(res, 404, { error: '找不到这条新闻' });
      if (action === 'approve') {
        if (n.status !== 'drafted') return send(res, 400, { error: '当前状态不能上线' });
        if (n.draft.closeAt < Date.now() + 60e3) return send(res, 400, { error: '截止时间已过' });
        if (typeof body.title === 'string' && body.title.trim().length >= 6) n.draft.title = body.title.trim().slice(0, 80);
        n.status = 'live'; n.approvedAt = Date.now(); save();
        return send(res, 200, { ok: true });
      }
      if (action === 'reject') { n.status = 'rejected'; n.reject = '管理员拒绝'; save(); return send(res, 200, { ok: true }); }
      if (action === 'resolve') {
        const w = Number(body.w);
        const max = n.draft ? (n.draft.outcomes ? n.draft.outcomes.length : 2) : 0;
        if (n.status !== 'live' || !(Number.isInteger(w) && w >= -1 && w < max)) return send(res, 400, { error: '结算参数不正确' });
        n.resolution = { w, t: Date.now() }; save();
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: '未知操作' });
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    console.error('[请求错误]', e);
    send(res, 500, { error: '服务器错误' });
  }
});

server.listen(cfg.port, cfg.host, () => {
  console.log(`知几服务已启动：http://${cfg.host}:${cfg.port}  AI：${cfg.llm.apiKey ? cfg.llm.model : '未配置'}`);
  schedule();
});
