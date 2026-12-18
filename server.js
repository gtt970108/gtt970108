'use strict';
/*
 * 知几预测市场 —— 服务端（零依赖，Node 18+）
 * 前台：服务端渲染（SEO）+ 前端实时交互；后台：/admin（口令登录）
 * 全站使用虚拟积分，不可充值、提现或兑换。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Engine, probs, lgOf } = require('./engine');
const { Crypto, Football, Esports, UsSports, hotScore, bigrams, similar, COINS, fmtPrice, bjLabel } = require('./sources');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const PUB = path.join(ROOT, 'public');
fs.mkdirSync(DATA, { recursive: true });

/* ---------------- 配置 ---------------- */
const GN = (q) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=zh-CN&gl=CN&ceid=CN:zh-Hans';
const GT = (t) => 'https://news.google.com/rss/headlines/section/topic/' + t + '?hl=zh-CN&gl=CN&ceid=CN:zh-Hans';
const DEFAULT_CFG = {
  port: 3000, host: '127.0.0.1', adminToken: '', siteName: '知几', siteUrl: '',
  fetchIntervalMin: 15, maxAnalyzePerCycle: 4, dailyQuota: 5, autoApproveLow: true,
  llm: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: '' },
  feeds: [
    { name: '热门头条', cat: '热点', url: 'https://news.google.com/rss?hl=zh-CN&gl=CN&ceid=CN:zh-Hans', top: true },
    { name: '科技', cat: '科技', url: GT('TECHNOLOGY') },
    { name: '体育', cat: '体育', url: GT('SPORTS') },
    { name: '财经', cat: '经济', url: GT('BUSINESS') },
    { name: '娱乐', cat: '娱乐', url: GT('ENTERTAINMENT') },
    { name: 'BBC 中文', cat: '国际', url: 'https://feeds.bbci.co.uk/zhongwen/simp/rss.xml' },
    { name: 'BBC World', cat: '国际', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { name: 'NYT World', cat: '国际', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
    { name: 'IT之家', cat: '科技', url: 'https://www.ithome.com/rss/' },
    { name: '36氪', cat: '科技', url: 'https://36kr.com/feed' },
    { name: '爱范儿', cat: '科技', url: 'https://www.ifanr.com/feed' },
    { name: '少数派', cat: '科技', url: 'https://sspai.com/feed' },
    { name: '虎嗅', cat: '经济', url: 'https://rss.huxiu.com/' },
    { name: 'BBC 中文（繁）', cat: '国际', url: 'https://feeds.bbci.co.uk/zhongwen/trad/rss.xml' },
    { name: 'The Verge', cat: '科技', url: 'https://www.theverge.com/rss/index.xml' },
    { name: 'BBC Business', cat: '经济', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { name: 'BBC Entertainment', cat: '娱乐', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml' },
    { name: 'BBC Sport', cat: '体育', url: 'https://feeds.bbci.co.uk/sport/rss.xml' },
    { name: 'ESPN', cat: '体育', url: 'https://www.espn.com/espn/rss/news' },
    { name: 'CoinDesk', cat: '加密货币', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
    { name: 'Cointelegraph', cat: '加密货币', url: 'https://cointelegraph.com/rss' },
    { name: 'Dexerto', cat: '电竞', url: 'https://www.dexerto.com/feed/' },
    { name: '国际', cat: '国际', url: GT('WORLD') },
    { name: '地缘政治', cat: '地缘政治', url: GN('外交 OR 峰会 OR 制裁 OR 关税 OR 停火协议 OR 联合国') },
    { name: 'Geopolitics', cat: '地缘政治', url: 'https://news.google.com/rss/search?q=diplomacy+OR+sanctions+OR+tariffs+OR+summit+OR+ceasefire+talks&hl=en-US&gl=US&ceid=US:en' },
    { name: '国际（台湾版）', cat: '国际', url: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=zh-TW&gl=TW&ceid=TW:zh-Hant' },
    { name: 'World', cat: '国际', url: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en' },
    { name: 'Top Stories', cat: '热点', url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en', top: true },
    { name: 'Tech', cat: '科技', url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en' },
    { name: 'Entertainment', cat: '娱乐', url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-US&gl=US&ceid=US:en' },
    { name: '加密货币', cat: '加密货币', url: GN('比特币 OR 以太坊 OR 加密货币') },
    { name: '电竞', cat: '电竞', url: GN('电竞 OR 英雄联盟 OR 无畏契约 OR CS2') }
  ],
  blacklist: ['死亡', '身亡', '遇难', '伤亡', '受伤', '去世', '逝世', '丧生', '灾难', '地震', '洪水', '火灾', '爆炸', '袭击', '枪击', '恐怖',
    '战事', '空袭', '导弹', '轰炸', '炮击', '军事行动', '谋杀', '凶杀', '杀人', '暗杀', '犯罪', '逮捕', '强奸', '性侵', '自杀', '自残', '吸毒', '儿童', '未成年',
    '学生', '疾病', '病毒', '疫情', '癌', '骚乱', '恋情', '出轨', '离婚', '隐私'],
  crypto: true, footballKey: '', esportsKey: '', footballMax: 30, esportsMax: 30, esportsTier: 'top'
};
const CFG_FILE = path.join(ROOT, 'config.json');
function loadCfg() {
  let user = {};
  try { user = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); } catch (e) { /* 默认 */ }
  const c = Object.assign({}, DEFAULT_CFG, user);
  c.llm = Object.assign({}, DEFAULT_CFG.llm, user.llm || {});
  if (!('extraBody' in (user.llm || {})) && /deepseek/.test(c.llm.baseUrl)) c.llm.extraBody = { thinking: { type: 'disabled' } };
  if (!c.adminToken) { c.adminToken = crypto.randomBytes(16).toString('hex'); console.warn('[提示] 未设置 adminToken，临时口令：' + c.adminToken); }
  return c;
}
function saveCfg(patch) {
  let user = {}; try { user = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); } catch (e) { /* 新建 */ }
  Object.assign(user, patch); fs.writeFileSync(CFG_FILE, JSON.stringify(user, null, 2)); try { fs.chmodSync(CFG_FILE, 0o600); } catch (e) { /* 忽略 */ }
  Object.assign(cfg, patch);
}
const cfg = loadCfg();

const logs = [];
function log(s) { const line = new Date(Date.now() + 8 * 3600e3).toISOString().slice(5, 19).replace('T', ' ') + ' ' + s; console.log(line); logs.unshift(line); if (logs.length > 200) logs.length = 200; }

const E = new Engine(DATA);
const applyConf = () => { E.conf = { fee: cfg.feeRate != null ? +cfg.feeRate : 0.01, ref: cfg.refRate != null ? +cfg.refRate : 0.3, bonus: cfg.refBonus != null ? +cfg.refBonus : 100 }; };
applyConf();
/* ---------- 广告位与赞助专题（存放在 data/promo.json，后台管理） ---------- */
const PROMO_FILE = path.join(DATA, 'promo.json');
let PROMO = { ads: [], topics: [] };
try { Object.assign(PROMO, JSON.parse(fs.readFileSync(PROMO_FILE, 'utf8'))); } catch (e) { /* 首次 */ }
const savePromo = () => { fs.writeFileSync(PROMO_FILE + '.tmp', JSON.stringify(PROMO, null, 1)); fs.renameSync(PROMO_FILE + '.tmp', PROMO_FILE); };
const AD_SLOTS = { home: '首页信息流（第 8 张卡片后）', side: '侧边栏（市场详情、新闻）', article: '新闻正文下方', feed: '新闻列表中间' };
// 没有广告主时显示的自家推广图（不影响体验）
const HOUSE = {
  home: [{ img: '/static/house-invite.svg', link: '/invite', title: '邀请好友，交易返佣 30%', house: 1 }],
  side: [{ img: '/static/house-side.svg', link: '/invite', title: '邀请好友赚积分', house: 1 }],
  article: [{ img: '/static/house-invite.svg', link: '/invite', title: '邀请好友，交易返佣 30%', house: 1 }],
  feed: [{ img: '/static/house-ad.svg', link: '/about#ads', title: '广告位招租', house: 1 }]
};
function adsFor(slot) {
  const t = Date.now();
  const live = PROMO.ads.filter((a) => a.slot === slot && a.on !== false && (!a.until || a.until > t) && (!a.from || a.from <= t));
  return (live.length ? live : HOUSE[slot] || []).map((a) => ({ img: a.img, link: a.link, title: a.title, house: !!a.house, sponsor: a.sponsor || '' }));
}
const { I18n, LANGS, norm: i18nNorm, HAN } = require('./i18n');
const I18 = new I18n(DATA, (sys, user, ms) => chatJSON(sys, user, ms), (x) => log(x), () => cfg);
const crypto$ = new Crypto(E, log);
const football = new Football(E, log);
const esports = new Esports(E, log);
const usSports = new UsSports(E, log);
const CATS = ['加密货币', '体育', '电竞', '科技', '经济', '娱乐', '热点', '国际', '地缘政治', '天气', '社区', '其他'];

/* ---------------- 新闻 → AI 出题 ---------------- */
const NEWS_FILE = path.join(DATA, 'news.json');
let N = { news: [], seen: [] };
try { Object.assign(N, JSON.parse(fs.readFileSync(NEWS_FILE, 'utf8'))); } catch (e) { /* 首次 */ }
for (const n of N.news) delete n._g;
const seen = new Set(N.seen);
let newsDirty = false;
setInterval(() => { if (!newsDirty) return; newsDirty = false; N.seen = [...seen].slice(-8000); N.news = N.news.slice(0, 2000); try { fs.writeFileSync(NEWS_FILE + '.tmp', JSON.stringify(N)); fs.renameSync(NEWS_FILE + '.tmp', NEWS_FILE); } catch (e) { log('[保存新闻失败] ' + e.message); } }, 3000).unref();
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const normTitle = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase().slice(0, 40);
function decode(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&').trim();
}
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i')); return m ? decode(m[1]) : ''; };
// 从 RSS 条目里找配图：media:thumbnail / media:content / enclosure / 正文里的第一张图
function findImg(it) {
  const pick = (u) => { u = String(u || '').replace(/&amp;/g, '&').trim(); return /^https?:\/\//.test(u) && !/\.(gif|svg)(\?|$)/i.test(u) && !/(pixel|tracking|feedburner|1x1|spacer)/i.test(u) ? u.slice(0, 600) : ''; };
  let m;
  const thumbs = [...it.matchAll(/<media:(?:thumbnail|content)[^>]*url="([^"]+)"[^>]*>/gi)].map((x) => x[0]);
  const big = thumbs.map((x) => [x, +((x.match(/width="(\d+)"/) || [])[1] || 0)]).sort((a, b) => b[1] - a[1]);
  for (const [x] of big) { if (/medium="(video|audio)"|type="(video|audio)/i.test(x)) continue; const u = pick(x.match(/url="([^"]+)"/)[1]); if (u) return u; }
  if ((m = it.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image/i)) || (m = it.match(/<enclosure[^>]*type="image[^"]*"[^>]*url="([^"]+)"/i))) { const u = pick(m[1]); if (u) return u; }
  const raw = it.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  if ((m = raw.match(/<img[^>]+src=["']([^"']+)["']/i))) { const u = pick(m[1]); if (u) return u; }
  return '';
}
function parseRss(xml) {
  const items = [], re = /<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi; let m;
  while ((m = re.exec(xml))) {
    const it = m[0]; let link = tag(it, 'link'); if (!link) { const lm = it.match(/<link[^>]*href="([^"]+)"/i); if (lm) link = lm[1]; }
    const src = tag(it, 'source'); let title = tag(it, 'title'); if (src && title.endsWith(' - ' + src)) title = title.slice(0, -(src.length + 3));
    const t = Date.parse(tag(it, 'pubDate') || tag(it, 'published') || tag(it, 'updated')) || Date.now();
    if (title && link) items.push({ title: title.slice(0, 200), link: link.slice(0, 1000), src, t, img: findImg(it), desc: (tag(it, 'description') || tag(it, 'summary')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500) });
  }
  return items;
}
const hitBlacklist = (text) => cfg.blacklist.find((w) => text.includes(w));

const SYSTEM_PROMPT = `你是一个中文预测市场网站的出题编辑，目标是出“大众关心、有话题性、能吸引搜索流量”的预测题。根据一条新闻，判断能否出一道未来可验证的预测题，只输出 JSON。
出题要求：
1. 必须是将来才揭晓、有明确判定标准的事件；揭晓时间在 1 天到 120 天之内：几天、几个星期、几个月都可以，选一个结果最明确的时间点（例如某月某日前、某季度财报、某赛季结束）。
2. 优先：全球范围内很多人关注的话题——热门公司/品牌/产品、科技发布、球队与赛事、游戏、币种、票房与榜单、经济数据。英文新闻请用中文出题。题目里写出关键名称（利于搜索），简洁有悬念，40 字以内。
3. 结果不确定、波动大恰恰适合出题：价格可以出“某日某时是否高于某价位”；比赛出“谁会赢”；发布会、数据公布、票房、榜单、销量都可以。新闻本身已是结果时，可改为预测下一步。
4. 禁止：结果涉及死亡伤亡、袭击、军事打击或作战进展、灾难、暴力犯罪、疾病、自杀、未成年人、个人隐私与感情的题；不出单个当事人能随意决定结果的题。
   地缘政治可以出题，但只限外交与政策类可验证事件：峰会/会谈是否举行、协议或停火协议是否签署、制裁与关税是否实施、选举最终结果、国际组织表决、利率与政策决定等。题目措辞必须客观中立，不带立场，不贬损任何国家、政党或人物。
5. 结算规则写清楚：以哪个公开来源、哪个时间点为准，什么情况算哪个选项。
6. 二元题以“吗？”结尾，选项为["是","否"]；多选题选项 2–6 个、互斥且覆盖全部情况。
输出格式：
{"suitable":true或false,"reason":"不适合时写原因","title":"题目","desc":"一两句话的背景介绍，适合做网页描述","category":"加密货币/体育/电竞/科技/经济/娱乐/地缘政治/热点 之一","sport":"体育题填 足球/篮球/橄榄球/冰球/棒球/格斗/赛车/网球/高尔夫/板球/其他 之一，非体育题填空","type":"binary或multi","outcomes":["是","否"],"probs":[初始概率，和为1],"close_at":"截止时间 ISO8601 带时区","rules":"结算规则","source":"结算来源","risk":"低/中/高","hot":1到10的话题热度}`;

async function chatJSON(system, user, maxMs = 60000) {
  const body = Object.assign({}, cfg.llm.extraBody || {}, { model: cfg.llm.model, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] });
  let r;
  for (let k = 0; k < 3; k++) { // 503/429（繁忙/限流）自动等待重试
    r = await fetch(cfg.llm.baseUrl.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.llm.apiKey }, body: JSON.stringify(body), signal: AbortSignal.timeout(maxMs) });
    if (r.ok || ![429, 500, 502, 503, 504].includes(r.status)) break;
    await new Promise((ok) => setTimeout(ok, 4000 * (k + 1)));
  }
  if (!r.ok) throw new Error('AI 接口返回 ' + r.status);
  const j = await r.json();
  const s = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').replace(/```(?:json)?/g, '').trim();
  const body2 = s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1);
  try { return JSON.parse(body2); } catch (e) {
    // 有时 AI 会连续输出多个 JSON 对象，把它们合并起来
    const arr = JSON.parse('[' + body2.replace(/}\s*{/g, '},{') + ']');
    return { items: arr.flatMap((x) => (x && x.items) ? x.items : [x]) };
  }
}
const isForeign = (t) => (t.match(/[a-zA-Z]/g) || []).length > (t.match(/[\u4e00-\u9fff]/g) || []).length;
// 英文新闻：批量翻译标题和摘要（每次 12 条一起，节省 AI 额度）
async function translateNews() {
  if (!cfg.llm.apiKey || cfg.translate === false) return;
  const todo = N.news.filter((n) => n.img && !n.zt && !n.trFail && Date.now() - n.t < 864e5 && isForeign(n.title)).slice(0, 48);
  for (let k = 0; k < todo.length; k += 12) {
    const batch = todo.slice(k, k + 12);
    try {
      const a = await chatJSON('你是新闻编辑。把每条英文新闻的标题和摘要翻译成简洁通顺的简体中文（人名、球队、公司保留常用中文译名）。摘要不超过 120 字。只输出 JSON：{"items":[{"i":序号,"title":"中文标题","desc":"中文摘要"}]}',
        batch.map((n, i) => `${i}. 标题：${n.title}\n摘要：${(n.desc || '').slice(0, 400)}`).join('\n\n'));
      for (const x of a.items || []) { const n = batch[+x.i]; if (n && x.title) { n.zt = String(x.title).slice(0, 120); n.zd = String(x.desc || '').slice(0, 300); } }
      for (const n of batch) if (!n.zt) n.trFail = 1;
      newsDirty = true;
    } catch (e) { log('[翻译] ' + e.message); break; }
  }
}
// 没有配图的新闻：读取原文页面的 og:image（Google 新闻跳转链接除外）
async function enrichImages() {
  const todo = N.news.filter((n) => !n.img && !n.imgTried && !/news\.google\.com/.test(n.link) && Date.now() - n.t < 864e5).slice(0, 25);
  await Promise.all(todo.map(async (n) => {
    n.imgTried = 1;
    try {
      const r = await fetch(n.link, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; zhiji-news/1.0)' }, signal: AbortSignal.timeout(8000), redirect: 'follow' });
      const html = (await r.text()).slice(0, 200000);
      const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
      if (m && /^https?:\/\//.test(m[1])) n.img = m[1].replace(/&amp;/g, '&').slice(0, 600);
      if (!n.desc) { const d = html.match(/<meta[^>]+(?:property|name)=["'](?:og:description|description)["'][^>]*content=["']([^"']+)["']/i); if (d) n.desc = decode(d[1]).slice(0, 400); }
    } catch (e) { /* 忽略 */ }
  }));
  if (todo.length) newsDirty = true;
}
// 原创稿件：参考多家媒体对同一事件的标题和摘要（只取事实），由 AI 用自己的话重新写成一篇中文新闻
const ARTICLE_PROMPT = `你是「知几」新闻频道的编辑。下面是几家媒体对同一件事的标题和摘要。请依据其中的事实，用你自己的话写一篇内容充实、具体的原创中文深度稿。
要求：
1. 不得照抄或逐句改写任何一家的原文句子，用自己的结构和表达重新组织；
2. 本次事件的事实（数字、时间、人物说法）只能来自材料，不得编造；不确定的写“据报道”“有消息称”；人名、公司名、球队名、地名必须与材料一致，不得改动；
3. 可以运用你掌握的、公认的背景知识让文章更具体：相关公司/球队/人物/产品/游戏的来历和过往、此前类似事件、行业现状、规则或术语解释等。背景知识要写成“回顾”“背景”，与本次新闻事实区分清楚，不要把背景说成本次新闻内容；不确定的背景不要写；
4. 结构：一个新标题（30 字以内）；一段导语（交代何时、何人、何事）；5 到 7 段正文，每段带小标题，依次覆盖：事件详情、相关背景回顾、关键数据或细节解读、各方反应与关注点、可能的影响、接下来值得关注的时间点和变数；
5. 全文 1000 到 1500 字，每段 150 到 250 字，语言客观中立、通俗易读，多用具体名称和细节，少用空话套话；
6. 最后一句给读者抛出一个开放问题，引导讨论（例如“你认为……会……吗？”）；
5. 只输出 JSON：{"title":"标题","lead":"导语","sections":[{"h":"小标题，可为空","text":"段落"}]}`;
// 每条展示的新闻都配一篇短文（300 到 500 字），4 条一次批量生成，节省 AI 额度；热度最高的再由 writeArticles 写成深度长文
async function writeShorts() {
  if (!cfg.llm.apiKey || cfg.articles === false) return;
  const todo = N.news.filter((n) => n.img && !n.body && !n.shortFail && Date.now() - n.t < 2 * 864e5 && (!isForeign(n.title) || n.zt)).sort((a, b) => b.t - a.t).slice(0, 16);
  for (let k = 0; k < todo.length; k += 4) {
    const batch = todo.slice(k, k + 4);
    try {
      const a = await chatJSON(`你是「知几」新闻频道的编辑。为下面每条新闻各写一篇原创中文短稿。要求：本次事件的事实只能来自给出的标题和摘要，不得编造数字、引语；不得照抄原句；可以补充公认的背景知识（写成“背景”），人名、公司名、球队名不得改动；每篇包含：导语一段（交代何时何人何事），正文 2 到 3 段（每段 100 字左右，带小标题，讲清事件、背景、看点），全文 300 到 500 字，结尾抛出一个引导讨论的问题。只输出 JSON：{"items":[{"i":序号,"lead":"导语","sections":[{"h":"小标题","text":"段落"}]}]}`,
        batch.map((n, i) => `${i}. 来源：${n.src}\n标题：${n.zt || n.title}\n摘要：${(n.zd || n.desc || '').replace(/<[^>]+>/g, ' ').slice(0, 400) || '（无）'}`).join('\n\n'), 90000);
      for (const x of a.items || []) {
        const n = batch[+x.i]; if (!n || !x.lead) continue;
        const sec = (x.sections || []).filter((y) => y && y.text).map((y) => ({ h: String(y.h || '').slice(0, 40), text: String(y.text).slice(0, 800) })).slice(0, 4);
        if (sec.length < 2) continue;
        n.lead = String(x.lead).slice(0, 400); n.body = sec; n.bodyV = 1; n.refs = [{ src: n.src, title: n.zt || n.title, link: n.link }];
      }
      for (const n of batch) if (!n.body) { n.shortTries = (n.shortTries || 0) + 1; if (n.shortTries >= 3) n.shortFail = 1; }
      newsDirty = true;
    } catch (e) { log('[短稿] ' + e.message + '，下一轮重试'); break; }
  }
}
async function writeArticles() {
  if (!cfg.llm.apiKey || cfg.articles === false) return;
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  if (!N.artDaily || N.artDaily.date !== today) N.artDaily = { date: today, n: 0 };
  const cap = +cfg.articlesPerDay || 30;
  const pool = N.news.filter((n) => Date.now() - n.t < 864e5);
  const cand = pool.filter((n) => n.img && (!n.body || n.bodyV !== 2) && (n.score || 0) >= 2 && !n.bodyFail && (!isForeign(n.title) || n.zt)).sort((a, b) => (b.body ? 1 : 0) - (a.body ? 1 : 0) || (b.score || 0) - (a.score || 0)).slice(0, 3);
  for (const n of cand) {
    if (N.artDaily.n >= cap) break;
    const g = bigrams(n.zt || n.title);
    const rel = [n].concat(pool.filter((o) => o !== n && similar(g, bigrams(o.zt || o.title)) >= 0.4).slice(0, 7));
    try {
      const a = await chatJSON(ARTICLE_PROMPT, rel.map((x, i) => `【报道${i + 1}】来源：${x.src}\n标题：${x.zt || x.title}${x.zt ? '（原文：' + x.title + '）' : ''}\n摘要：${(x.zd || x.desc || '').replace(/<[^>]+>/g, ' ').slice(0, 500)}`).join('\n\n'), 90000);
      const sections = (a.sections || []).filter((x) => x && x.text).map((x) => ({ h: String(x.h || '').slice(0, 40), text: String(x.text).slice(0, 1500) })).slice(0, 8);
      if (!a.title || !a.lead || sections.length < 4 || hitBlacklist(a.title + a.lead)) { n.bodyFail = 1; continue; }
      n.btitle = String(a.title).slice(0, 60); n.lead = String(a.lead).slice(0, 400); n.body = sections; n.bodyV = 2;
      n.refs = rel.map((x) => ({ src: x.src, title: x.zt || x.title, link: x.link }));
      N.artDaily.n++; newsDirty = true;
      log('[原创稿] ' + n.btitle);
    } catch (e) { log('[原创稿] ' + e.message + '，下一轮重试'); break; }
  }
}
async function askLLM(n) {
  const body = Object.assign({}, cfg.llm.extraBody || {}, {
    model: cfg.llm.model, temperature: 0.4, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: `当前时间：${new Date().toISOString()}\n分类：${n.cat}${n.hint ? '\n指定板块：' + n.hint + '（请围绕这个板块出题，category 和 sport 按此填写）' : ''}\n新闻标题：${n.title}\n新闻来源：${n.src || '未知'}\n发布时间：${new Date(n.t).toISOString()}\n同类报道数量：${n.score ? Math.floor(n.score / 3) : 0}` }]
  });
  const r = await fetch(cfg.llm.baseUrl.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.llm.apiKey }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error('AI 接口返回 ' + r.status + ' ' + (await r.text()).slice(0, 160));
  const j = await r.json();
  const s = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').replace(/^```(?:json)?|```$/g, '').trim();
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
}
function validateDraft(a, n) {
  if (!a || a.suitable !== true) return { reject: 'AI 判断不适合出题：' + String((a && a.reason) || '无明确的未来可验证结果').slice(0, 80) };
  const title = String(a.title || '').trim().slice(0, 80), rules = String(a.rules || '').trim().slice(0, 500), source = String(a.source || '').trim().slice(0, 80);
  if (title.length < 6 || !rules || !source) return { reject: 'AI 返回的题目不完整' };
  const bad = hitBlacklist(title + rules); if (bad) return { reject: '题目命中禁止词：' + bad };
  const closeAt = Date.parse(a.close_at);
  if (!(closeAt > Date.now() + 3600e3 && closeAt < Date.now() + 120 * 864e5)) return { reject: '截止时间不在 1 小时到 120 天之内' };
  const risk = ['低', '中', '高'].includes(a.risk) ? a.risk : '中'; if (risk === '高') return { reject: 'AI 评估风险高' };
  const cat = n.forceCat || (CATS.includes(a.category) ? a.category : n.cat);
  if (n.forceSport) a.sport = n.forceSport;
  const clamp = (x) => Math.min(0.97, Math.max(0.03, Number(x) || 0));
  const base = { title, desc: String(a.desc || '').slice(0, 200), cat, sport: cat === '体育' ? String(a.sport || '').slice(0, 6) : '', closeAt, rules, source, risk, hot: Math.max(1, Math.min(10, +a.hot || 5)) };
  if (a.type === 'multi') {
    const outs = [...new Set((a.outcomes || []).map((o) => String(o).trim().slice(0, 24)).filter(Boolean))];
    if (outs.length < 2 || outs.length > 6) return { reject: '多选题选项数量不合规' };
    let p = outs.map((_, i) => clamp((a.probs || [])[i] || 1 / outs.length)); const s = p.reduce((x, y) => x + y, 0);
    return { draft: Object.assign(base, { outcomes: outs, p: p.map((x) => Math.round((x / s) * 100) / 100) }) };
  }
  return { draft: Object.assign(base, { p: Math.round(clamp((a.probs || [])[0] || 0.5) * 100) / 100 }) };
}
const REVIEW_PROMPT = `你是预测市场的题目审核员，负责在题目上线前做最后一道逻辑检查。逐条检查：
1. 题目、结算规则、截止时间之间是否自洽。例如“常规赛中夺得超级碗冠军”是错的（超级碗属于季后赛）；“1 月举行的赛事”截止时间却在 3 月以后也不合理。
2. 赛事、联赛、球队、人物、产品、年份等事实前提是否明显有误。
3. 结果能否在截止时间前由公开权威来源客观判定，规则里有没有含糊、两可的地方。
4. 题目是否中立，有没有涉及暴力、伤亡、军事行动结果等不允许的内容。
5. 文字是否通顺、简洁，二元题是否以“吗？”结尾。
如果只有措辞或小的逻辑问题，直接修好；如果题目根本无法成立（事实错误无法修正、结果无法客观判定、内容不合规），pass 设为 false。
只输出 JSON：{"pass": true 或 false, "problems": "发现的问题，没有就写空字符串", "title": "修正后的题目（无修改则原样返回）", "rules": "修正后的结算规则（无修改则原样返回）"}`;
async function reviewDraft(d) {
  if (cfg.aiReview === false) return { ok: true };
  const r = await chatJSON(REVIEW_PROMPT, `当前时间：${new Date().toISOString()}\n题目：${d.title}\n类型：${d.outcomes ? '多选：' + d.outcomes.join(' / ') : '是/否'}\n截止时间：${new Date(d.closeAt).toISOString()}\n结算规则：${d.rules}\n结算来源：${d.source}`, 45000);
  if (r.pass === false) return { ok: false, why: String(r.problems || '逻辑检查未通过').slice(0, 100) };
  const t = String(r.title || '').trim(), ru = String(r.rules || '').trim();
  if (t.length >= 6 && t.length <= 80 && !hitBlacklist(t) && t !== d.title) { log(`[自审修正] ${d.title} → ${t}`); d.title = t; }
  if (ru.length >= 10 && ru.length <= 500 && !hitBlacklist(ru)) d.rules = ru;
  return { ok: true };
}
async function analyze(n) {
  const bad = hitBlacklist(n.title); if (bad) { n.status = 'rejected'; n.reject = '命中禁止词：' + bad; return; }
  if (!cfg.llm.apiKey) { n.status = 'queued'; n.reject = '未配置 AI 接口 Key'; return; }
  n.tries = (n.tries || 0) + 1;
  try {
    const v = validateDraft(await askLLM(n), n);
    if (v.reject) { n.status = 'rejected'; n.reject = v.reject; return; }
    const rv = await reviewDraft(v.draft);
    if (!rv.ok) { n.status = 'rejected'; n.reject = 'AI 自审未通过：' + rv.why; log('[自审拒绝] ' + v.draft.title + '：' + rv.why); return; }
    n.draft = v.draft; n.status = 'drafted'; delete n.reject;
    if (cfg.autoApproveLow && v.draft.risk !== '高') publishNews(n);
  } catch (e) {
    n.status = n.tries < 3 ? 'queued' : 'rejected'; n.reject = 'AI 处理失败：' + String(e.message).slice(0, 100); log('[AI] ' + e.message.slice(0, 160));
  }
}
function publishNews(n, edits) {
  const d = Object.assign({}, n.draft, edits || {});
  const m = E.createMarket({ title: d.title, desc: d.desc, cat: d.cat, p: d.p, outcomes: d.outcomes, closeAt: d.closeAt, rules: d.rules, source: d.source,
    featured: d.hot >= 8, auto: { kind: 'news', meta: { newsId: n.id, img: n.img || '', hot: d.hot || 5, sport: d.sport || '' } }, news: [{ t: n.t, title: n.title, link: n.link, src: n.src, img: n.img || '' }] });
  n.status = 'live'; n.mid = m.id; n.approvedAt = Date.now(); newsDirty = true;
  log('[上线] ' + m.title);
  return m;
}
let newsRunning = false, newsLast = 0, newsNext = 0;
async function newsCycle() {
  if (newsRunning) return; newsRunning = true; newsLast = Date.now();
  try {
    let added = 0;
    for (const f of cfg.feeds) {
      try {
        const r = await fetch(f.url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        for (const it of parseRss(await r.text()).slice(0, 40)) {
          const h1 = hash(it.link), h2 = hash(normTitle(it.title));
          if (seen.has(h1) || seen.has(h2) || Date.now() - it.t > 2 * 864e5) continue;
          seen.add(h1); seen.add(h2);
          N.news.unshift({ id: crypto.randomBytes(5).toString('hex'), t: it.t, cat: f.cat, top: !!f.top, title: it.title, link: it.link, src: it.src || f.name, img: it.img || '', desc: it.desc && it.desc !== it.title ? it.desc : '', status: 'queued',
            catWeight: ['加密货币', '体育', '电竞'].includes(f.cat) ? 2 : ['科技', '娱乐', '热点'].includes(f.cat) ? 1 : 0 });
          added++;
        }
      } catch (e) { log('[抓取失败] ' + f.name + ' ' + e.message); }
    }
    // 按热度排序，只把最热的交给 AI（控制免费额度）
    const pool = N.news.filter((n) => Date.now() - n.t < 864e5);
    const queue = pool.filter((n) => n.status === 'queued');
    for (const n of queue) n.score = +hotScore(n, pool).toFixed(1);
    queue.sort((a, b) => b.score - a.score);
    for (const n of pool) if (n.status !== 'queued') n.score = +hotScore(n, pool).toFixed(1);
    // 每天只出少量精选题（默认 5 道），按北京时间均匀分布在一天里
    const bj = new Date(Date.now() + 8 * 3600e3), today = bj.toISOString().slice(0, 10);
    if (!N.daily || N.daily.date !== today) N.daily = { date: today, n: 0 };
    const quota = Math.max(0, +cfg.dailyQuota || 0);
    const allowNow = quota; // 每天一次性出满（按热度从高到低）
    let tries = 0;
    const maxTries = Math.max(cfg.maxAnalyzePerCycle, Math.min(15, (allowNow - N.daily.n) * 4));
    while (N.daily.n < allowNow && tries < maxTries && queue.length) {
      const n = queue.shift(); tries++;
      await analyze(n); newsDirty = true;
      if (n.status === 'drafted' || n.status === 'live') N.daily.n++;
    }
    log(`[新闻] 新增 ${added} 条，24 小时内 ${pool.length} 条；今日已出题 ${N.daily.n}/${quota}，本轮分析 ${tries} 条`);
    await enrichImages(); await translateNews(); await writeShorts(); await writeArticles();
    for (const n of N.news) if (n.status === 'queued' && Date.now() - n.t > 864e5) { n.status = 'news'; n.reject = '仅作为新闻展示'; }
    newsDirty = true;
  } finally { newsRunning = false; newsNext = Date.now() + cfg.fetchIntervalMin * 60e3; }
}

// 从旧版迁移：已上线但还没有对应市场的题目，转成服务器市场；旧状态统一为“排队”
for (const n of N.news) {
  if (n.status === 'analyzing') n.status = 'queued';
  if (n.draft && !n.draft.cat) n.draft.cat = n.cat;
  if (n.status === 'live' && !n.mid && n.draft) {
    if (n.draft.closeAt > Date.now() + 3600e3) { try { publishNews(n); } catch (e) { log('[迁移失败] ' + e.message); } } else { n.status = 'rejected'; n.reject = '旧版题目已过期'; }
  }
  if (!seen.has(hash(n.link))) { seen.add(hash(n.link)); seen.add(hash(normTitle(n.title))); }
  newsDirty = true;
}

/* ---------------- 多语言：语料与预翻译 ---------------- */
let CORPUS = '';
function buildCorpus() {
  const parts = [fs.readFileSync(path.join(PUB, 'app.js'), 'utf8'), cfg.siteName];
  for (const m of Object.values(E.db.markets)) parts.push(m.title, m.desc || '', m.rules || '', m.source || '', m.cat, (m.outcomes || []).join('|'), lgOf(m) || '', m.resolveNote || '', ((m.auto && m.auto.live && m.auto.live.status) || ''), (m.comments || []).map((c) => c.name + c.text).join('|'), ((m.auto && m.auto.meta && m.auto.meta.league) || ''));
  for (const n of N.news) if (Date.now() - n.t < 3 * 864e5) parts.push(n.title, n.zt || '', n.btitle || '', n.lead || '', n.zd || '', n.desc || '', n.src || '', (n.body || []).map((b) => b.h + b.text).join('|'), (n.refs || []).map((r) => r.src + r.title).join('|'), (n.comments || []).map((c) => c.name + c.text).join('|'));
  for (const u of Object.values(E.db.users)) parts.push(u.name);
  CORPUS = parts.join('\n');
}
// 只翻译本站真实出现过的文字，防止别人借接口刷 AI 额度
const inCorpus = (k) => (k.replace(/\{\d+\}/g, '\n').match(/[\u3400-\u9fff][^\n]*?(?=[^\u3400-\u9fff\uff00-\uffef\u3000-\u303f]|$)/g) || []).every((run) => CORPUS.includes(run.replace(/\s+$/, '')));
function prewarm() {
  buildCorpus();
  for (const m of Object.values(E.db.markets)) if (m.status !== 'resolved' && !m.hidden) { I18.addAll(m.title); I18.addAll(m.cat); I18.addAll(lgOf(m)); for (const o of m.outcomes) I18.addAll(o); }
  for (const n of newsList({ limit: 80 })) { I18.addAll(n.title); I18.addAll(n.desc); }
}
setTimeout(prewarm, 8000); setInterval(prewarm, 10 * 60e3).unref();

/* ---------------- 空板块自动补题 ---------------- */
// 某个板块进行中的题少于 3 道时，按板块关键词抓最新新闻，让 AI 出一道相关的题（休赛期也能出转会、赛季冠军等长期题）
const ENQ = (q) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=en-US&gl=US&ceid=US:en';
const FILL = [
  { key: 'football', cat: '体育', sport: '足球', urls: [GN('英超 OR 欧冠 OR 西甲 OR 德甲 OR 意甲'), ENQ('Premier League OR Champions League OR transfer')] },
  { key: 'basketball', cat: '体育', sport: '篮球', urls: [ENQ('NBA')] },
  { key: 'nfl', cat: '体育', sport: '橄榄球', urls: [ENQ('NFL playoffs OR Super Bowl')] },
  { key: 'hockey', cat: '体育', sport: '冰球', urls: [ENQ('NHL')] },
  { key: 'baseball', cat: '体育', sport: '棒球', urls: [ENQ('MLB free agency OR MLB trade OR World Series')] },
  { key: 'ufc', cat: '体育', sport: '格斗', urls: [ENQ('UFC OR boxing title fight')] },
  { key: 'f1', cat: '体育', sport: '赛车', urls: [ENQ('Formula 1 OR F1 2027')] },
  { key: 'tennis', cat: '体育', sport: '网球', urls: [ENQ('Australian Open OR ATP OR WTA')] },
  { key: 'golf', cat: '体育', sport: '高尔夫', urls: [ENQ('PGA Tour OR LIV Golf OR Masters golf')] },
  { key: 'cricket', cat: '体育', sport: '板球', urls: [ENQ('cricket Test series OR IPL OR Ashes')] },
  { key: 'geo', cat: '地缘政治', urls: [GN('外交 OR 峰会 OR 制裁 OR 关税 OR 停火协议'), ENQ('diplomacy OR sanctions OR tariffs OR summit OR ceasefire talks')] },
  { key: 'tech', cat: '科技', urls: [GT('TECHNOLOGY')] }, { key: 'econ', cat: '经济', urls: [GT('BUSINESS')] }, { key: 'ent', cat: '娱乐', urls: [GT('ENTERTAINMENT')] }
];
let fillRunning = false;
async function fillBoards() {
  if (fillRunning || !cfg.llm.apiKey || cfg.autoFill === false) return; fillRunning = true;
  try {
    const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    if (!N.fill || N.fill.date !== today) N.fill = { date: today, n: 0 };
    const cap = cfg.fillPerDay != null ? +cfg.fillPerDay : 15;
    const open = Object.values(E.db.markets).filter((m) => !m.hidden && m.status === 'open');
    const count = (b) => open.filter((m) => b.sport ? sportOf(m) === b.key : m.cat === b.cat).length;
    const need = FILL.map((b) => ({ b, c: count(b) })).filter((x) => x.c < 3).sort((a, b) => a.c - b.c);
    for (const { b } of need) {
      if (N.fill.n >= cap) break;
      let items = [];
      for (const u of b.urls) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) }); if (r.ok) items = items.concat(parseRss(await r.text()).slice(0, 20)); } catch (e) { /* 忽略 */ } }
      items = items.filter((it) => Date.now() - it.t < 3 * 864e5 && !hitBlacklist(it.title) && !N.news.some((n) => n.link === it.link && n.tried)).slice(0, 6);
      for (const it of items) {
        let n = N.news.find((x) => x.link === it.link);
        if (!n) { n = { id: crypto.randomBytes(5).toString('hex'), t: it.t, cat: b.cat, title: it.title, link: it.link, src: it.src || b.key, img: it.img || '', desc: it.desc || '', status: 'queued' }; N.news.unshift(n); seen.add(hash(it.link)); }
        if (n.status === 'live' || n.tried) continue;
        n.tried = 1; n.hint = b.sport ? '体育 · ' + b.sport : b.cat; n.forceCat = b.cat; n.forceSport = b.sport || '';
        await analyze(n); newsDirty = true;
        if (n.status === 'live') { N.fill.n++; log(`[补题] ${b.sport || b.cat} → ${n.draft.title}`); break; }
      }
    }
  } finally { fillRunning = false; }
}
setTimeout(fillBoards, 60e3); setInterval(fillBoards, 30 * 60e3).unref();

/* ---------------- 自动发到 Telegram 频道 ---------------- */
const TG = { err: '', sent: 0, day: '', last: 0 };
async function tgSend(text, photo) {
  if (!cfg.tgToken || !cfg.tgChat) throw new Error('未配置 Telegram');
  const api = (m, b) => fetch(`https://api.telegram.org/bot${cfg.tgToken}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(20000) }).then((r) => r.json());
  let j = photo ? await api('sendPhoto', { chat_id: cfg.tgChat, photo, caption: text.slice(0, 1000), parse_mode: 'HTML' }) : null;
  if (!j || !j.ok) j = await api('sendMessage', { chat_id: cfg.tgChat, text: text.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: false });
  if (!j.ok) throw new Error(j.description || 'Telegram 发送失败');
  TG.sent++; TG.last = Date.now();
}
const pubUrl = () => (cfg.siteUrl || '').replace(/\/$/, '');
const tgPct = (m) => m.type === 'binary' ? `「是」${Math.round(probs(m)[0] * 100)}%` : m.outcomes.map((o, i) => [o, probs(m)[i]]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o, v]) => `${o} ${Math.round(v * 100)}%`).join(' · ');
async function tgCycle() {
  if (!cfg.tgToken || !cfg.tgChat || !pubUrl()) return;
  const d = new Date(Date.now() + 8 * 3600e3), day = d.toISOString().slice(0, 10);
  if (TG.day !== day) { TG.day = day; TG.sent = 0; }
  const max = +cfg.tgMax || 20; if (TG.sent >= max) return;
  try {
    const ms = Object.values(E.db.markets).filter((m) => !m.hidden);
    // 1) 新上线：新闻题和推荐题
    for (const m of ms.filter((m) => !m.tgNew && m.status === 'open' && Date.now() - m.createdAt < 6 * 3600e3 && ((m.auto && m.auto.kind === 'news') || m.featured)).slice(0, 2)) {
      m.tgNew = 1; E.touch();
      await tgSend(`🆕 <b>${esc(m.title)}</b>\n\n当前预测：${esc(tgPct(m))}\n截止：${bjLabel(m.closeAt)}（北京时间）\n\n👉 <a href="${pubUrl()}${mUrl(m)}">去预测</a>（免费领 1,000 积分）`, (m.auto && m.auto.meta && m.auto.meta.img) || undefined);
      if (TG.sent >= max) return;
    }
    // 2) 结算结果：新闻题和推荐题
    for (const m of ms.filter((m) => !m.tgRes && m.status === 'resolved' && Date.now() - (m.resolvedAt || 0) < 12 * 3600e3 && ((m.auto && m.auto.kind === 'news') || m.featured)).slice(0, 2)) {
      m.tgRes = 1; E.touch();
      await tgSend(`✅ <b>已揭晓：${esc(m.title)}</b>\n\n结果：<b>${esc(m.winner === -1 ? '取消（退款）' : m.outcomes[m.winner])}</b>\n\n更多预测 👉 <a href="${pubUrl()}/">${esc(cfg.siteName)}预测市场</a>`);
      if (TG.sent >= max) return;
    }
    // 3) 每天北京时间 9 点：今日热门 5 题
    if (d.getUTCHours() >= 9 && E.db.meta.tgDigest !== day) {
      E.db.meta.tgDigest = day; E.touch();
      const top = ms.filter((m) => m.status === 'open').sort((a, b) => heat(b) - heat(a)).slice(0, 5);
      if (top.length) await tgSend(`🔥 <b>今日热门预测</b>\n\n` + top.map((m, k) => `${k + 1}. <a href="${pubUrl()}${mUrl(m)}">${esc(m.title)}</a>\n   ${esc(tgPct(m))}`).join('\n\n') + `\n\n免费领 1,000 积分参与 👉 ${pubUrl()}/`);
    }
    TG.err = '';
  } catch (e) { TG.err = e.message; log('[Telegram] ' + e.message); }
}
setInterval(tgCycle, 5 * 60e3).unref();

/* ---------------- 定时任务 ---------------- */
function every(ms, fn) { const run = () => Promise.resolve().then(fn).catch((e) => log('[任务出错] ' + e.message)); setTimeout(run, 3000); return setInterval(run, ms); }
every(20e3, async () => { await crypto$.fetch(); crypto$.tick(cfg); });
setInterval(() => { if (cfg.crypto !== false) crypto$.fast().catch(() => {}); }, 2000).unref();
every(15 * 60e3, () => football.run(cfg));
every(15 * 60e3, () => esports.run(cfg));
every(10 * 60e3, () => usSports.run(cfg));
every(Math.max(2, cfg.fetchIntervalMin) * 60e3, newsCycle);
setInterval(() => { // 到期自动停止交易
  for (const m of Object.values(E.db.markets)) if (m.status === 'open' && Date.now() >= m.closeAt) E.close(m);
}, 30e3);
// 机器人：保持成交活跃（随机间隔）
(function botLoop() { const n = 1 + Math.floor(Math.random() * 2); for (let k = 0; k < n; k++) E.botStep(); setTimeout(botLoop, 2500 + Math.random() * 3500); })();

/* ---------------- 工具 ---------------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (p) => Math.round(p * 100) + '%';
function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' }, extra || {}));
  res.end(type ? body : JSON.stringify(body));
}
function readBody(req) { return new Promise((resolve) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 3e5) req.destroy(); }); req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { resolve({}); } }); }); }
const isAdmin = (req) => { const a = Buffer.from(String(req.headers['x-admin-token'] || '')), b = Buffer.from(cfg.adminToken); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const userOf = (req) => E.byToken(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const buckets = new Map();
function limited(key, max, perMs) { const t = Date.now(); const b = buckets.get(key) || { n: 0, t }; if (t - b.t > perMs) { b.n = 0; b.t = t; } b.n++; buckets.set(key, b); return b.n > max; }
setInterval(() => buckets.clear(), 3600e3).unref();
const visible = (m) => !m.hidden;
function siteUrl(req) { return (cfg.siteUrl || ('http://' + (req.headers.host || 'localhost'))).replace(/\/$/, ''); }
const mUrl = (m) => `/m/${m.id}/${encodeURIComponent(m.slug)}`;

const CORE = ['加密货币', '体育', '电竞'];
const SPORTS = {
  football: { zh: '足球', ic: '⚽', lg: [], kind: 'football' }, basketball: { zh: '篮球', ic: '🏀', lg: ['NBA'] }, nfl: { zh: '橄榄球', ic: '🏈', lg: ['NFL'] },
  hockey: { zh: '冰球', ic: '🏒', lg: ['NHL'] }, baseball: { zh: '棒球', ic: '⚾', lg: ['MLB'] }, ufc: { zh: '格斗', ic: '🥊', lg: ['UFC'] },
  f1: { zh: '赛车', ic: '🏎️', lg: ['F1'] }, tennis: { zh: '网球', ic: '🎾', lg: [] }, golf: { zh: '高尔夫', ic: '⛳', lg: [] }, cricket: { zh: '板球', ic: '🏏', lg: [] }
};
const KW = { football: /足球|英超|西甲|德甲|意甲|法甲|欧冠|世界杯|曼联|曼城|皇马|巴萨|利物浦|阿森纳/, basketball: /NBA|篮球|CBA/, nfl: /NFL|橄榄球|超级碗/, hockey: /NHL|冰球/, baseball: /MLB|棒球/, ufc: /UFC|拳击|格斗|MMA/, f1: /F1|一级方程式|赛车|大奖赛|MotoGP/, tennis: /网球|ATP|WTA|大满贯|温网|美网|法网|澳网/, golf: /高尔夫|PGA|大师赛/, cricket: /板球/ };
function sportOf(m) {
  if (m.cat !== '体育') return '';
  const k = m.auto && m.auto.kind, mt = (m.auto && m.auto.meta) || {};
  if (k === 'football') return 'football';
  for (const key in SPORTS) if (SPORTS[key].lg.includes(mt.league)) return key;
  if (mt.sport) for (const key in SPORTS) if (SPORTS[key].zh === mt.sport) return key;
  for (const key in KW) if (KW[key].test(m.title)) return key;
  return 'other';
}
const SUM = (m, light) => Object.assign(E.summary(m, light), { sp: sportOf(m) });
const isNewsM = (m) => (m.auto && m.auto.kind === 'news') || (!CORE.includes(m.cat) && !(m.auto && ['crypto', 'football', 'us', 'esports'].includes(m.auto.kind)));
// 话题热度：成交量 + 新闻被多少家媒体报道 + AI 评估的话题热度
function heat(m) {
  let h = E.vol24(m) + (m.featured ? 3000 : 0) + (m.status === 'open' ? 1000 : 0);
  if (m.auto && m.auto.kind === 'news') { const n = N.news.find((x) => x.id === m.auto.meta.newsId); h += ((n && n.score) || 0) * 400 + (m.auto.meta.hot || 5) * 300 + (n ? (n.comments || []).length * 200 + (n.likes || []).length * 100 : 0); }
  return h;
}
function listMarkets({ cat, group, kind, lg, sport, sort = 'hot', status = 'open', q, limit = 60, offset = 0 } = {}) {
  let ms = Object.values(E.db.markets).filter(visible);
  const nowT = Date.now();
  if (status === 'open') ms = ms.filter((m) => m.status === 'open' && m.closeAt > nowT); else if (status === 'closed') ms = ms.filter((m) => m.status !== 'resolved' && (m.status === 'closed' || m.closeAt <= nowT)); else if (status === 'resolved') ms = ms.filter((m) => m.status === 'resolved');
  if (group === 'news') ms = ms.filter(isNewsM);
  if (kind) ms = ms.filter((m) => m.auto && m.auto.kind === kind);
  if (lg) ms = ms.filter((m) => lgOf(m) === lg);
  if (sport) ms = ms.filter((m) => sportOf(m) === sport);
  if (cat && cat !== '全部') ms = ms.filter((m) => m.cat === cat);
  if (q) { q = String(q).toLowerCase(); ms = ms.filter((m) => (m.title + m.outcomes.join(' ') + m.cat).toLowerCase().includes(q)); }
  const v24 = new Map(ms.map((m) => [m.id, E.vol24(m)]));
  const hm = new Map(ms.map((m) => [m.id, heat(m)]));
  const sorters = {
    hot: (a, b) => hm.get(b.id) - hm.get(a.id),
    new: (a, b) => b.createdAt - a.createdAt, end: (a, b) => (a.status === 'open' ? a.closeAt : 9e15) - (b.status === 'open' ? b.closeAt : 9e15), vol: (a, b) => b.volume - a.volume
  };
  ms.sort(sorters[sort] || sorters.hot);
  return { total: ms.length, items: ms.slice(+offset, +offset + Math.min(200, +limit)).map((m) => SUM(m, true)) };
}
function homeData() {
  const open = Object.values(E.db.markets).filter((m) => visible(m) && E.tradable(m));
  const S = (m) => SUM(m, true);
  const byV = open.slice().sort((a, b) => E.vol24(b) + (b.featured ? 2000 : 0) - E.vol24(a) - (a.featured ? 2000 : 0));
  const newsHot = open.filter(isNewsM).sort((a, b) => heat(b) - heat(a));
  const hero = newsHot.concat(byV.filter((m) => !isNewsM(m))).slice(0, 2).map((m) => SUM(m));
  // 热门话题：按进行中的市场数量统计联赛、游戏、币种和新闻分类
  const CATIC = { 科技: '💡', 经济: '📈', 娱乐: '🎬', 热点: '🔥', 国际: '🌐', 地缘政治: '🌍', 天气: '🌦️', 社区: '💬', 其他: '📌' };
  const tc = {}; for (const m of open) {
    let k = lgOf(m); if (!k) continue; let extra = {};
    const sp = sportOf(m);
    if (k === m.cat && sp && SPORTS[sp]) { k = SPORTS[sp].zh; extra = { sport: sp, ic: SPORTS[sp].ic }; } else if (k === m.cat) extra = { cat: m.cat, ic: CATIC[m.cat] || '📌' };
    tc[k] = tc[k] || Object.assign({ label: k, n: 0, v: 0, kind: m.auto ? m.auto.kind : 'manual', img: m.auto && m.auto.meta ? (m.auto.kind === 'crypto' ? 'coin:' + m.auto.meta.sym : m.auto.meta.emblem || '') : '' }, extra); tc[k].n++; tc[k].v += E.vol24(m); }
  const topics = Object.values(tc).sort((a, b) => b.v + b.n * 50 - a.v - a.n * 50).slice(0, 18);
  const movers = open.filter((m) => !(m.auto && m.auto.kind === 'crypto')).map((m) => ({ m, c: Math.abs(E.change24(m, m.outcomes.length === 2 && m.outcomes[0] === '是' ? 0 : probs(m).indexOf(Math.max(...probs(m))))) })).sort((a, b) => b.c - a.c).slice(0, 5).map((x) => S(x.m));
  const closing = open.slice().sort((a, b) => a.closeAt - b.closeAt).slice(0, 5).map(S);
  const fresh = open.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5).map(S);
  const cats = {}; for (const m of Object.values(E.db.markets)) if (visible(m) && m.status === 'open') cats[m.cat] = (cats[m.cat] || 0) + 1;
  return { hero, topics, movers, closing, fresh, cats, trades: E.db.trades.slice(0, 20).map((t) => E.pubTrade(t)), prices: pricesOut() };
}
const NEWS_HIDE = ['自杀', '自残', '性侵', '强奸', '色情', '血腥', '斩首'];
const NEWS_CATS = ['热点', '国际', '地缘政治', '科技', '经济', '娱乐', '体育', '电竞', '加密货币'];
function newsList({ cat, limit = 60, hot } = {}) {
  let L = N.news.filter((n) => n.img && (n.body || (n.zd || n.desc || '').length > 30) && Date.now() - n.t < 2 * 864e5 && !NEWS_HIDE.some((w) => n.title.includes(w)) && !(isForeign(n.title) && !n.zt && cfg.translate !== false && cfg.llm.apiKey));
  if (cat && cat !== '全部') L = L.filter((n) => n.cat === cat);
  // 同一事件多家媒体报道时只保留一条
  if (hot) L = L.slice().sort((a, b) => (b.score || 0) - (a.score || 0)); else L = L.slice().sort((a, b) => b.t - a.t);
  const out = [], keys = new Set(), perSrc = {};
  for (const n of L) { const k = n.title.replace(/[\s\p{P}\p{S}]/gu, '').slice(0, 14); if (keys.has(k)) continue; if (!cat && (perSrc[n.src] = (perSrc[n.src] || 0) + 1) > 6) continue; keys.add(k); const m = n.mid && E.get(n.mid); out.push({ id: n.id, t: n.t, cat: n.cat, title: n.btitle || n.zt || n.title, full: !!n.body, nc: (n.comments || []).length, nl: (n.likes || []).length, desc: (n.lead || n.zd || n.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160), link: n.link, src: n.src, img: n.img || '', hot: Math.round(n.score || 0), mid: m && !m.hidden ? m.id : undefined, mslug: m ? m.slug : undefined }); if (out.length >= Math.min(200, +limit || 60)) break; }
  return out;
}
function newsOne(id, uid) {
  const n = N.news.find((x) => x.id === id); if (!n) return null;
  const m = n.mid && E.get(n.mid);
  return { id: n.id, t: n.t, cat: n.cat, title: n.btitle || n.zt || n.title, orig: n.zt ? n.title : '', lead: n.lead || '', body: n.body || null, refs: n.refs || null, likes: (n.likes || []).length, liked: !!(uid && (n.likes || []).includes(uid)), comments: (n.comments || []).slice(0, 100).map((c) => ({ id: c.id, name: c.name, text: c.text, t: c.t, likes: (c.likes || []).length, liked: !!(uid && (c.likes || []).includes(uid)) })), desc: (n.zd || n.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), origDesc: n.zd ? n.desc : '', link: n.link, src: n.src, img: n.img || '',
    market: m && !m.hidden ? SUM(m, true) : null, more: newsList({ cat: n.cat, limit: 9 }).filter((x) => x.id !== n.id).slice(0, 8) };
}
function topicData(tp) {
  const kws = (tp.keywords || []).map((k) => String(k).toLowerCase()).filter(Boolean);
  const hit = (txt) => kws.some((k) => String(txt).toLowerCase().includes(k));
  const ms = Object.values(E.db.markets).filter((m) => !m.hidden && ((tp.marketIds || []).includes(m.id) || (kws.length && hit(m.title + ' ' + m.outcomes.join(' '))))).sort((a, b) => (a.status === 'resolved') - (b.status === 'resolved') || heat(b) - heat(a)).slice(0, 60).map((m) => SUM(m, true));
  const news = kws.length ? newsList({ limit: 200 }).filter((n) => hit(n.title + ' ' + n.desc)).slice(0, 12) : [];
  return { slug: tp.slug, title: tp.title, desc: tp.desc || '', banner: tp.banner || '', color: tp.color || '#2f6bff', sponsor: tp.sponsor || null, markets: ms, news };
}
const pricesOut = () => COINS.map((c) => { const p = crypto$.prices[c.sym]; return p ? { sym: c.sym, name: c.name, price: p.price, chg: p.chg, t: p.t } : null; }).filter(Boolean);
function meOut(u) {
  const P = E.db.pos[u.id] || {}, positions = [];
  for (const mid in P) { const m = E.get(mid); if (!m) continue; const p = probs(m); for (const i in P[mid]) positions.push({ mid, title: m.title, slug: m.slug, outcome: m.outcomes[i], i: +i, sh: P[mid][i].sh, cost: P[mid][i].cost, price: p[i], status: m.status, closeAt: m.closeAt }); }
  return { id: u.id, code: u.id, refEarned: Math.round((u.refEarned || 0) * 100) / 100, name: u.name, balance: u.balance, net: E.netWorth(u.id), lastBonus: u.lastBonus, positions, ledger: (E.db.ledger[u.id] || []).slice(0, 80),
    trades: E.db.trades.filter((t) => t.uid === u.id).slice(0, 50).map((t) => E.pubTrade(t)) };
}
function leaders() {
  return Object.values(E.db.users).map((u) => ({ id: u.id, name: u.name, bot: !!u.bot, net: E.netWorth(u.id) }))
    .filter((x) => !x.bot).sort((a, b) => b.net - a.net).slice(0, 100)
    .map((x, k) => ({ rank: k + 1, name: x.name, net: Math.round(x.net), pnl: Math.round(x.net - 1000) }));
}

/* ---------------- 页面（服务端渲染，利于搜索引擎收录） ---------------- */
const ASSET_V = Date.now().toString(36);
function layout(req, o) {
  const out = layoutZh(req, o);
  return req.lang ? trPage(out, req.lang) : out;
}
const LANG_KEYS = Object.keys(LANGS);
function trText(lang, t) { if (!HAN.test(t)) return t; const lead = t.match(/^\s*/)[0], tail = t.match(/\s*$/)[0]; const r = I18.tr(lang, t.trim()); return r == null ? t : lead + r + tail; }
// 服务端渲染页面也翻译（给搜索引擎看）：标题、描述、正文文字、站内链接加语言前缀
function trPage(html, lang) {
  const i = html.indexOf('<div id="root">'), j = html.indexOf('<script>window.__INIT__');
  const unesc = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const tx = (t) => { if (!HAN.test(t)) return t; const r = trText(lang, unesc(t)); return r === unesc(t) ? t : esc(r); };
  let head = html.slice(0, i), body = html.slice(i, j), tail = html.slice(j);
  head = head.replace(/<title>([^<]*)<\/title>/, (m, t) => '<title>' + tx(t) + '</title>')
    .replace(/(<meta (?:name|property)="(?:description|og:title|og:description|og:site_name)" content=")([^"]*)"/g, (m, a, t) => a + tx(t) + '"')
    .replace('<html lang="zh-CN">', '<html lang="' + LANGS[lang].locale + '">');
  body = body.replace(/>([^<>]*[\u3400-\u9fff][^<>]*)</g, (m, t) => '>' + tx(t) + '<')
    .replace(/href="\/(?!static\/|api\/|favicon|sitemap|robots|admin)/g, 'href="/' + lang + '/');
  return head + body + tail;
}
function layoutZh(req, { title, desc, canonical, body, jsonld, init, og }) {
  const base = siteUrl(req), name = cfg.siteName;
  const fullTitle = title ? `${title} - ${name}预测市场` : `${name}预测市场 - 加密货币、体育、电竞与热点事件预测`;
  desc = desc || `${name}预测市场：用虚拟积分预测比特币价格、足球与电竞比赛结果、科技与娱乐热点。实时概率、走势图和排行榜，免费参与。`;
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(fullTitle)}</title><meta name="description" content="${esc(desc.slice(0, 160))}">
<link rel="canonical" href="${esc(base + (req.lang ? '/' + req.lang : '') + (canonical || '/'))}">${['zh'].concat(LANG_KEYS).map((l) => `<link rel="alternate" hreflang="${l === 'zh' ? 'zh-CN' : LANGS[l].locale}" href="${esc(base + (l === 'zh' ? '' : '/' + l) + (canonical || '/'))}">`).join('')}<link rel="alternate" hreflang="x-default" href="${esc(base + (canonical || '/'))}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(name)}预测市场"><meta property="og:title" content="${esc(og || title || fullTitle)}"><meta property="og:description" content="${esc(desc.slice(0, 160))}"><meta property="og:url" content="${esc(base + (canonical || '/'))}"><meta name="twitter:card" content="summary">
<meta name="theme-color" content="#2f6bff"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/static/app.css?v=${ASSET_V}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head><body><div id="root">${body}</div>
<script>window.__INIT__=${JSON.stringify(init || {}).replace(/</g, '\\u003c')};window.__SITE__=${JSON.stringify({ name, cats: CATS, fee: E.conf.fee, refRate: E.conf.ref, refBonus: E.conf.bonus, lang: req.lang || 'zh', langs: Object.assign({ zh: '简体中文' }, Object.fromEntries(LANG_KEYS.map((l) => [l, LANGS[l].name]))) })};</script>
<script src="/static/app.js?v=${ASSET_V}" defer></script></body></html>`;
}
// 给搜索引擎看的静态内容（前端脚本加载后会替换为交互界面）
function ssrCard(m) {
  const p = m.p, top = m.type === 'binary' ? `<b>${pct(p[0])}</b> 是` : m.outcomes.map((o, i) => [o, p[i]]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o, v]) => `${esc(o)} ${pct(v)}`).join(' · ');
  return `<li><a href="${mUrl(m)}">${esc(m.title)}</a> <span>${esc(m.cat)}</span> <span>${top}</span></li>`;
}
function ssrHeader() {
  return `<header><a href="/">${esc(cfg.siteName)}预测市场</a><nav>${['体育', '电竞', '加密货币'].map((c) => `<a href="/c/${encodeURIComponent(c)}">${c}</a>`).join(' ')} <a href="/news">新闻预测</a> <a href="/news/feed">新闻资讯</a></nav></header>`;
}
function pageHome(req) {
  const L = listMarkets({ limit: 60 });
  const body = `<div class="ssr">${ssrHeader()}<main><h1>${esc(cfg.siteName)}预测市场：热门预测</h1><ul>${L.items.map(ssrCard).join('')}</ul></main></div>`;
  return layout(req, { canonical: '/', body, init: { route: 'home' },
    jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.siteName + '预测市场', url: siteUrl(req) + '/', potentialAction: { '@type': 'SearchAction', target: siteUrl(req) + '/?q={search_term_string}', 'query-input': 'required name=search_term_string' } } });
}
function pageCat(req, cat) {
  const L = listMarkets({ cat, limit: 100 });
  const body = `<div class="ssr">${ssrHeader()}<main><h1>${esc(cat)}预测</h1><ul>${L.items.map(ssrCard).join('')}</ul></main></div>`;
  return layout(req, { title: `${cat}预测市场`, desc: `${cat}相关的预测市场：实时概率、走势和讨论。当前共有 ${L.total} 个进行中的${cat}预测。`, canonical: '/c/' + encodeURIComponent(cat), body, init: { route: 'cat', cat } });
}
function pageMarket(req, m) {
  const s = SUM(m), p = s.p;
  const lead = m.type === 'binary' ? `“是”的概率 ${pct(p[0])}` : m.outcomes.map((o, i) => `${o} ${pct(p[i])}`).join('，');
  const desc = `${m.title} 当前市场预测：${lead}。${m.desc || ''} 截止时间 ${bjLabel(m.closeAt)}（北京时间）。`;
  const crumbs = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '首页', item: siteUrl(req) + '/' }, { '@type': 'ListItem', position: 2, name: m.cat, item: siteUrl(req) + '/c/' + encodeURIComponent(m.cat) }, { '@type': 'ListItem', position: 3, name: m.title }] };
  const graph = [crumbs, { '@type': 'WebPage', name: m.title, description: desc, datePublished: new Date(m.createdAt).toISOString(), dateModified: new Date().toISOString() }];
  if (m.auto && ['football', 'esports'].includes(m.auto.kind)) {
    const mt = m.auto.meta;
    graph.push({ '@type': 'SportsEvent', name: m.title.replace(/，谁会赢？$/, ''), startDate: new Date(m.closeAt).toISOString(), eventStatus: 'https://schema.org/EventScheduled', location: { '@type': 'VirtualLocation', url: siteUrl(req) + mUrl(m) },
      competitor: [{ '@type': 'SportsTeam', name: mt.home || m.outcomes[0].replace(/ 胜$/, '') }, { '@type': 'SportsTeam', name: mt.away || m.outcomes[m.outcomes.length - 1].replace(/ 胜$/, '') }] });
  }
  const body = `<div class="ssr">${ssrHeader()}<main><nav><a href="/">首页</a> › <a href="/c/${encodeURIComponent(m.cat)}">${esc(m.cat)}</a></nav><h1>${esc(m.title)}</h1>
<p>${esc(m.desc || '')}</p><ul>${m.outcomes.map((o, i) => `<li>${esc(o)}：${pct(p[i])}</li>`).join('')}</ul>
<p>交易量 ${Math.round(m.volume)} 积分 · 截止 ${bjLabel(m.closeAt)}（北京时间）${m.status === 'resolved' ? ' · 已结算：' + esc(m.winner === -1 ? '取消' : m.outcomes[m.winner]) : ''}</p>
<h2>结算规则</h2><p>${esc(m.rules)}</p><p>结算来源：${esc(m.source)}</p>
${(m.news || []).length ? `<h2>相关新闻</h2><ul>${m.news.map((n) => `<li><a href="${esc(n.link)}" rel="nofollow noopener" target="_blank">${esc(n.title)}</a>（${esc(n.src)}）</li>`).join('')}</ul>` : ''}
<h2>相关预测</h2><ul>${listMarkets({ cat: m.cat, limit: 8 }).items.filter((x) => x.id !== m.id).map(ssrCard).join('')}</ul></main></div>`;
  return layout(req, { title: m.title, desc, og: `${m.title}｜${lead}`, canonical: mUrl(m), body, init: { route: 'market', id: m.id, market: s }, jsonld: { '@context': 'https://schema.org', '@graph': graph } });
}
function sitemap(req) {
  const base = siteUrl(req);
  const ms = Object.values(E.db.markets).filter((m) => visible(m) && (m.status !== 'resolved' || Date.now() - m.resolvedAt < 30 * 864e5) && !(m.auto && m.auto.kind === 'crypto' && m.auto.meta.period === 'hour' && m.status === 'resolved'));
  const urls = [`<url><loc>${base}/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>`]
    .concat(newsList({ limit: 200 }).map((n) => `<url><loc>${base}/n/${n.id}</loc><changefreq>daily</changefreq><priority>0.5</priority></url>`))
    .concat(Object.keys(SPORTS).map((k) => `<url><loc>${base}/s/${k}</loc><changefreq>hourly</changefreq><priority>0.8</priority></url>`))
    .concat([`<url><loc>${base}/news</loc><changefreq>hourly</changefreq><priority>0.8</priority></url>`])
    .concat([''].concat(NEWS_CATS).map((c) => `<url><loc>${base}/news/feed${c ? '/' + encodeURIComponent(c) : ''}</loc><changefreq>hourly</changefreq><priority>0.6</priority></url>`))
    .concat(CATS.map((c) => `<url><loc>${base}/c/${encodeURIComponent(c)}</loc><changefreq>hourly</changefreq><priority>0.8</priority></url>`))
    .concat(ms.map((m) => `<url><loc>${base}${esc(mUrl(m))}</loc><lastmod>${new Date(m.resolvedAt || Date.now()).toISOString().slice(0, 10)}</lastmod><changefreq>${m.status === 'resolved' ? 'monthly' : 'hourly'}</changefreq><priority>${m.featured ? 0.9 : 0.7}</priority></url>`));
  const all = urls.concat(LANG_KEYS.flatMap((l) => urls.map((u) => u.replace('<loc>' + base + '/', '<loc>' + base + '/' + l + '/'))));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${all.join('')}</urlset>`;
}

/* ---------------- 实时推送（SSE） ---------------- */
const clients = new Set();
E.on((ev) => { if (ev.type === 'trade') pendingTrades.push(ev.trade); if (ev.mid || ev.id) dirtyMarkets.add(ev.mid || ev.id); });
const pendingTrades = []; const dirtyMarkets = new Set();
setInterval(() => {
  if (!clients.size) { pendingTrades.length = 0; dirtyMarkets.clear(); return; }
  const markets = [...dirtyMarkets].map((id) => E.get(id)).filter(Boolean).map((m) => ({ id: m.id, p: probs(m).map((x) => +x.toFixed(4)), volume: Math.round(m.volume), status: m.status, winner: m.winner, live: m.auto && m.auto.live, t: Date.now() }));
  const msg = `data: ${JSON.stringify({ trades: pendingTrades.splice(0, 30), markets, prices: pricesOut() })}\n\n`;
  dirtyMarkets.clear();
  for (const c of clients) { try { c.write(msg); } catch (e) { clients.delete(c); } }
}, 2000);

/* ---------------- 路由 ---------------- */
const STATIC = { '/static/app.js': 'application/javascript; charset=utf-8', '/static/app.css': 'text/css; charset=utf-8', '/favicon.svg': 'image/svg+xml', '/static/house-invite.svg': 'image/svg+xml', '/static/house-side.svg': 'image/svg+xml', '/static/house-ad.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'); let p = decodeURIComponent(url.pathname);
    const lm = p.match(/^\/(en|tw|es|pt|id|ja|ko)(\/.*)?$/); if (lm) { req.lang = lm[1]; p = lm[2] || '/'; }
    if (req.method === 'GET' && STATIC[url.pathname]) return send(res, 200, fs.readFileSync(path.join(PUB, path.basename(url.pathname))), STATIC[url.pathname], { 'Cache-Control': 'public, max-age=86400' });
    if (req.method === 'GET' && p === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${siteUrl(req)}/sitemap.xml\n`, 'text/plain; charset=utf-8');
    if (req.method === 'GET' && p === '/sitemap.xml') return send(res, 200, sitemap(req), 'application/xml; charset=utf-8');
    if (req.method === 'GET' && (p === '/admin' || p === '/admin/')) return send(res, 200, fs.readFileSync(path.join(PUB, 'admin.html')), 'text/html; charset=utf-8', { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });

    /* ---- 页面 ---- */
    if (req.method === 'GET' && !p.startsWith('/api/')) {
      const html = (s) => send(res, 200, s, 'text/html; charset=utf-8', { 'Cache-Control': 'no-cache' });
      if (p === '/') return html(pageHome(req));
      let mm;
      if ((mm = p.match(/^\/c\/([^/]+)\/?$/))) return html(pageCat(req, mm[1]));
      if ((mm = p.match(/^\/m\/([a-z0-9]+)(?:\/.*)?$/i))) { const m = E.get(mm[1]); if (m && visible(m)) return html(pageMarket(req, m)); return send(res, 404, layout(req, { title: '找不到这个市场', body: '<div class="ssr"><h1>找不到这个市场</h1><a href="/">返回首页</a></div>', init: { route: '404' } }), 'text/html; charset=utf-8'); }
      if ((mm = p.match(/^\/news\/feed(?:\/([^/]+))?\/?$/))) {
        const cat = mm[1] || '';
        const L = newsList({ cat, limit: 80 });
        const body = `<div class="ssr">${ssrHeader()}<main><h1>${esc(cat || '全球')}新闻资讯</h1><ul>${L.map((n) => `<li><a href="/n/${n.id}">${esc(n.title)}</a> <span>${esc(n.src)}</span></li>`).join('')}</ul></main></div>`;
        return html(layout(req, { title: `${cat || '全球'}新闻资讯`, desc: `实时汇总${cat || '全球'}热门新闻资讯，配图与热度榜，每 15 分钟更新。`, canonical: '/news/feed' + (cat ? '/' + encodeURIComponent(cat) : ''), body, init: { route: 'feed', cat } }));
      }
      if ((mm = p.match(/^\/n\/([a-f0-9]+)/))) {
        const n = newsOne(mm[1]);
        if (!n) return send(res, 404, layout(req, { title: '找不到这条新闻', body: '<div class="ssr"><h1>找不到这条新闻</h1><a href="/news/feed">返回新闻</a></div>', init: { route: '404' } }), 'text/html; charset=utf-8');
        const body = `<div class="ssr">${ssrHeader()}<main><h1>${esc(n.title)}</h1><p>${esc(n.src)} · ${bjLabel(n.t)}</p>${n.img ? `<img src="${esc(n.img)}" alt="${esc(n.title)}" width="640">` : ''}${n.body ? `<p>${esc(n.lead)}</p>${n.body.map((b) => (b.h ? `<h2>${esc(b.h)}</h2>` : '') + `<p>${esc(b.text)}</p>`).join('')}` : `<p>${esc(n.desc)}</p>`}<p><a href="${esc(n.link)}" rel="nofollow noopener" target="_blank">阅读原文</a></p>${n.comments.length ? `<h2>读者评论</h2><ul>${n.comments.slice(0, 30).map((c) => `<li>${esc(c.name)}：${esc(c.text)}</li>`).join('')}</ul>` : ''}</main></div>`;
        return html(layout(req, { title: n.title, desc: n.desc || n.title, canonical: '/n/' + n.id, body, init: { route: 'article', id: n.id, article: n },
          jsonld: { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: n.title.slice(0, 110), image: n.img ? [n.img] : undefined, datePublished: new Date(n.t).toISOString(), publisher: { '@type': 'Organization', name: n.src }, isBasedOn: n.link } }));
      }
      if ((mm = p.match(/^\/s\/([a-z0-9]+)\/?$/)) && SPORTS[mm[1]]) {
        const sp = SPORTS[mm[1]], L = listMarkets({ sport: mm[1], limit: 100 });
        const body = `<div class="ssr">${ssrHeader()}<main><h1>${esc(sp.zh)}预测</h1><ul>${L.items.map(ssrCard).join('')}</ul></main></div>`;
        return html(layout(req, { title: `${sp.zh}预测市场`, desc: `${sp.zh}比赛预测：实时概率、赛程与赛果，免费参与。当前 ${L.total} 个进行中的${sp.zh}预测。`, canonical: '/s/' + mm[1], body, init: { route: 'sport', sport: mm[1] } }));
      }
      if ((mm = p.match(/^\/t\/([a-z0-9-]+)\/?$/))) {
        const tp = PROMO.topics.find((x) => x.slug === mm[1] && x.on !== false);
        if (tp) { const d = topicData(tp); const body = `<div class="ssr">${ssrHeader()}<main><h1>${esc(d.title)}</h1><p>${esc(d.desc)}</p>${d.sponsor ? `<p>赞助：${esc(d.sponsor.name)}</p>` : ''}<ul>${d.markets.map(ssrCard).join('')}</ul></main></div>`;
          return html(layout(req, { title: d.title, desc: d.desc || d.title, canonical: '/t/' + d.slug, body, init: { route: 'topic', slug: d.slug } })); }
      }
      if (p === '/news' || p === '/news/') {
        const L = listMarkets({ group: 'news', limit: 100 });
        const body = `<div class="ssr">${ssrHeader()}<main><h1>新闻预测：热点事件接下来会怎样？</h1><ul>${L.items.map(ssrCard).join('')}</ul></main></div>`;
        return html(layout(req, { title: '新闻预测', desc: `根据全球热点新闻生成的预测题：科技、经济、娱乐、国际。当前共有 ${L.total} 个进行中的预测。`, canonical: '/news', body, init: { route: 'newsm' } }));
      }
      if (({ '/leaderboard': 1, '/rank': 1, '/ranking': 1 })[p]) return send(res, 301, '', 'text/plain', { Location: '/leaders' });
      if (['/portfolio', '/leaders', '/activity', '/wallet', '/about', '/invite', '/search'].includes(p)) return send(res, 200, layout(req, { title: { '/portfolio': '我的持仓', '/leaders': '排行榜', '/activity': '实时动态', '/wallet': '我的钱包', '/about': '关于与规则', '/invite': '邀请好友', '/search': '搜索' }[p], canonical: p, body: '<div class="ssr"></div>', init: { route: p.slice(1) } }).replace('<meta name="robots" content="index,follow,max-image-preview:large">', p === '/about' || p === '/leaders' ? '<meta name="robots" content="index,follow">' : '<meta name="robots" content="noindex">'), 'text/html; charset=utf-8');
      return send(res, 404, layout(req, { title: '页面不存在', body: '<div class="ssr"><h1>页面不存在</h1><a href="/">返回首页</a></div>', init: { route: '404' } }), 'text/html; charset=utf-8');
    }

    /* ---- 公开接口 ---- */
    if (req.method === 'GET') {
      if (p === '/api/home') return send(res, 200, homeData());
      if (p === '/api/markets') return send(res, 200, listMarkets(Object.fromEntries(url.searchParams)));
      if (p.startsWith('/api/market/')) {
        const m = E.get(p.split('/')[3]); if (!m || !visible(m)) return send(res, 404, { error: '找不到这个市场' });
        const s = SUM(m);
        s.trades = E.db.trades.filter((t) => t.mid === m.id).slice(0, 30).map((t) => E.pubTrade(t));
        const H = []; for (const uidv in E.db.pos) { const pm = E.db.pos[uidv][m.id]; if (!pm) continue; const u = E.db.users[uidv]; for (const i in pm) H.push({ name: u ? u.name : '?', i: +i, sh: Math.round(pm[i].sh) }); }
        s.holdersTop = m.outcomes.map((_, i) => H.filter((h) => h.i === i).sort((a, b) => b.sh - a.sh).slice(0, 6));
        s.related = listMarkets({ cat: m.cat, limit: 7 }).items.filter((x) => x.id !== m.id).slice(0, 6);
        return send(res, 200, s);
      }
      if (p.startsWith('/api/news/')) { const u0 = userOf(req); const n = newsOne(p.split('/')[3], u0 && u0.id); return n ? send(res, 200, n) : send(res, 404, { error: '找不到这条新闻' }); }
      if (p === '/api/news') return send(res, 200, { hot: newsList({ cat: url.searchParams.get('cat'), hot: true, limit: 10 }), items: newsList({ cat: url.searchParams.get('cat'), limit: 80 }) });
      if (p.startsWith('/api/i18n/')) { const l = p.split('/')[3]; if (!LANGS[l]) return send(res, 404, { error: 'unknown lang' }); return send(res, 200, I18.dict(l), undefined, { 'Cache-Control': 'public, max-age=60' }); }
      if (p === '/api/sports') { const c = {}; for (const m of Object.values(E.db.markets)) if (!m.hidden && m.status === 'open' && m.cat === '体育') { const k = sportOf(m); c[k] = (c[k] || 0) + 1; } return send(res, 200, Object.entries(SPORTS).map(([k, v]) => ({ key: k, zh: v.zh, ic: v.ic, n: c[k] || 0 }))); }
      if (p === '/api/ads') return send(res, 200, Object.fromEntries(Object.keys(AD_SLOTS).map((k) => [k, adsFor(k)])));
      if (p === '/api/invite') {
        const u = userOf(req); if (!u) return send(res, 401, { error: '请先登录' });
        const list = Object.values(E.db.users).filter((x) => x.ref === u.id).sort((a, b) => b.created - a.created);
        const mask = (n) => n.length <= 2 ? n[0] + '*' : n[0] + '*'.repeat(Math.min(4, n.length - 2)) + n[n.length - 1];
        return send(res, 200, { code: u.id, rate: E.conf.ref, fee: E.conf.fee, bonus: E.conf.bonus, earned: Math.round((u.refEarned || 0) * 100) / 100,
          invited: list.length, active: list.filter((x) => (x.vol || 0) > 0).length, volume: Math.round(list.reduce((a, x) => a + (x.vol || 0), 0)),
          list: list.slice(0, 200).map((x) => ({ name: mask(x.name), joined: x.created, volume: Math.round(x.vol || 0), commission: Math.round(((x.refGiven || 0) + (x.refBonusDone ? E.conf.bonus : 0)) * 100) / 100, active: (x.vol || 0) > 0, bonus: !!x.refBonusDone })) });
      }
      if (p.startsWith('/api/topic/')) { const tp = PROMO.topics.find((x) => x.slug === p.split('/')[3] && x.on !== false); if (!tp) return send(res, 404, { error: '找不到这个专题' }); return send(res, 200, topicData(tp)); }
      if (p === '/api/topics') return send(res, 200, PROMO.topics.filter((x) => x.on !== false).map((x) => ({ slug: x.slug, title: x.title, banner: x.banner, sponsor: x.sponsor && x.sponsor.name })));
      if (p === '/api/leaders') return send(res, 200, leaders());
      if (p === '/api/activity') return send(res, 200, E.db.trades.slice(0, 100).map((t) => E.pubTrade(t)));
      if (p === '/api/prices') return send(res, 200, pricesOut());
      if (p === '/api/klines') { try { return send(res, 200, await crypto$.klines(String(url.searchParams.get('sym') || '').toUpperCase(), url.searchParams.get('tf') || '1h')); } catch (e) { return send(res, 400, { error: e.message }); } }
      if (p === '/api/me') { const u = userOf(req); if (!u) return send(res, 401, { error: '未登录' }); return send(res, 200, meOut(u)); }
      if (p === '/api/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 5000\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
      }
    }

    /* ---- 用户操作 ---- */
    if (req.method === 'POST' && p.startsWith('/api/') && !p.startsWith('/api/admin/')) {
      const ip = ipOf(req), body = await readBody(req);
      if (p === '/api/tr') {
        if (!LANGS[body.lang] || !Array.isArray(body.keys)) return send(res, 400, { error: 'bad request' });
        if (limited('tr' + ip, 120, 60e3)) return send(res, 429, { error: 'too many' });
        const keys = body.keys.filter((k) => typeof k === 'string' && k.length <= 4000 && HAN.test(k)).slice(0, 300);
        const map = I18.lookup(body.lang, keys);
        let pending = 0;
        for (const k of keys) if (map[k] == null && inCorpus(k)) { I18.add(body.lang, k); pending++; }
        return send(res, 200, { map, pending });
      }
      if (p === '/api/user') { if (limited('u' + ip, 5, 3600e3)) return send(res, 429, { error: '创建账户太频繁，请稍后再试' }); const u = E.createUser(typeof body.ref === 'string' ? body.ref.slice(0, 20) : ''); return send(res, 200, { token: u.token, me: meOut(u) }); }
      const u = userOf(req); if (!u) return send(res, 401, { error: '请先登录' });
      if (limited('a' + u.id, 20, 10e3)) return send(res, 429, { error: '操作太频繁，请稍等' });
      try {
        if (p === '/api/trade') {
          const m = E.get(body.mid); if (!m || !visible(m)) throw new Error('找不到这个市场');
          const r = body.side === 'sell' ? E.sell(u, m, +body.i, +body.shares) : E.buy(u, m, +body.i, +body.amount);
          return send(res, 200, { ok: true, result: r, me: meOut(u), market: SUM(m) });
        }
        if (p === '/api/comment') {
          const m = E.get(body.mid); if (!m) throw new Error('找不到这个市场');
          const text = String(body.text || '').trim().slice(0, 300); if (text.length < 2) throw new Error('评论太短');
          if (limited('c' + u.id, 5, 60e3)) throw new Error('评论太频繁');
          m.comments.unshift({ id: crypto.randomBytes(4).toString('hex'), name: u.name, text, t: Date.now() }); if (m.comments.length > 300) m.comments.length = 300; E.touch();
          return send(res, 200, { ok: true, comments: m.comments.slice(0, 50) });
        }
        if (p === '/api/news/comment' || p === '/api/news/like' || p === '/api/news/clike') {
          const n = N.news.find((x) => x.id === body.id); if (!n) throw new Error('找不到这条新闻');
          if (p === '/api/news/comment') {
            const text = String(body.text || '').trim().slice(0, 500); if (text.length < 2) throw new Error('评论太短');
            if (limited('c' + u.id, 5, 60e3)) throw new Error('评论太频繁，请稍后再试');
            n.comments = n.comments || []; n.comments.unshift({ id: crypto.randomBytes(4).toString('hex'), uid: u.id, name: u.name, text, t: Date.now(), likes: [] }); if (n.comments.length > 500) n.comments.length = 500;
          } else if (p === '/api/news/like') {
            n.likes = n.likes || []; const k = n.likes.indexOf(u.id); if (k >= 0) n.likes.splice(k, 1); else n.likes.push(u.id);
          } else {
            const c = (n.comments || []).find((x) => x.id === body.cid); if (!c) throw new Error('找不到这条评论');
            c.likes = c.likes || []; const k = c.likes.indexOf(u.id); if (k >= 0) c.likes.splice(k, 1); else c.likes.push(u.id);
          }
          newsDirty = true; return send(res, 200, newsOne(n.id, u.id));
        }
        if (p === '/api/rename') { E.rename(u, body.name); return send(res, 200, { ok: true, me: meOut(u) }); }
        if (p === '/api/bonus') { E.bonus(u); return send(res, 200, { ok: true, me: meOut(u) }); }
      } catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 404, { error: '未知操作' });
    }

    /* ---- 后台接口 ---- */
    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) { if (limited('adm' + ipOf(req), 20, 600e3)) return send(res, 429, { error: '尝试次数过多' }); return send(res, 401, { error: '管理员口令错误' }); }
      const body = req.method === 'POST' ? await readBody(req) : {};
      const parts = p.split('/').slice(3); // [section, id, action]
      try {
        if (parts[0] === 'promo' && req.method === 'GET') return send(res, 200, { ads: PROMO.ads, topics: PROMO.topics, slots: AD_SLOTS });
        if (parts[0] === 'promo' && req.method === 'POST') {
          if (Array.isArray(body.ads)) PROMO.ads = body.ads.slice(0, 50).map((a) => ({ id: a.id || crypto.randomBytes(4).toString('hex'), slot: AD_SLOTS[a.slot] ? a.slot : 'side', img: String(a.img || '').slice(0, 500), link: String(a.link || '').slice(0, 500), title: String(a.title || '').slice(0, 80), sponsor: String(a.sponsor || '').slice(0, 40), on: a.on !== false, from: +a.from || 0, until: +a.until || 0 }));
          if (Array.isArray(body.topics)) PROMO.topics = body.topics.slice(0, 50).map((x) => ({ slug: String(x.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || crypto.randomBytes(3).toString('hex'), title: String(x.title || '').slice(0, 60), desc: String(x.desc || '').slice(0, 500), banner: String(x.banner || '').slice(0, 500), color: String(x.color || '#2f6bff').slice(0, 20), keywords: (x.keywords || []).map(String).filter(Boolean).slice(0, 20), marketIds: (x.marketIds || []).map(String).slice(0, 100), sponsor: x.sponsor && x.sponsor.name ? { name: String(x.sponsor.name).slice(0, 40), logo: String(x.sponsor.logo || '').slice(0, 500), link: String(x.sponsor.link || '').slice(0, 500) } : null, on: x.on !== false }));
          savePromo(); return send(res, 200, { ok: true });
        }
        if (parts[0] === 'overview') {
          const all = Object.values(E.db.markets), users = Object.values(E.db.users).filter((u) => !u.bot);
          const t24 = Date.now() - 864e5;
          const byKind = {}; for (const m of all) { const k = m.auto ? m.auto.kind : 'manual'; byKind[k] = byKind[k] || { open: 0, resolved: 0 }; byKind[k][m.status === 'resolved' ? 'resolved' : 'open']++; }
          return send(res, 200, {
            users: users.length, users24: users.filter((u) => u.created > t24).length, markets: all.length, open: all.filter((m) => m.status === 'open' && m.closeAt > Date.now()).length, pendingManual: all.filter((m) => m.status !== 'resolved' && m.closeAt <= Date.now() && (!m.auto || m.auto.kind === 'news')).length, pendingAuto: all.filter((m) => m.status !== 'resolved' && m.closeAt <= Date.now() && m.auto && m.auto.kind !== 'news').length,
            trades24: E.db.trades.filter((t) => t.t > t24 && !t.bot).length, volume24: Math.round(E.db.trades.filter((t) => t.t > t24).reduce((a, t) => a + t.amt, 0)),
            boards: (() => { const op = all.filter((m) => !m.hidden && m.status === 'open'); return FILL.map((b) => ({ name: b.sport || b.cat, n: op.filter((m) => b.sport ? sportOf(m) === b.key : m.cat === b.cat).length })).concat([{ name: '加密货币', n: op.filter((m) => m.cat === '加密货币').length }, { name: '电竞', n: op.filter((m) => m.cat === '电竞').length }]); })(), fill: { on: cfg.autoFill !== false, today: (N.fill && N.fill.n) || 0, cap: cfg.fillPerDay != null ? +cfg.fillPerDay : 15 }, byKind, news: { daily: N.daily || null, quota: cfg.dailyQuota, total: N.news.length, queued: N.news.filter((n) => n.status === 'queued').length, drafted: N.news.filter((n) => n.status === 'drafted').length, last: newsLast, next: newsNext, running: newsRunning },
            sources: { crypto: { on: cfg.crypto !== false, src: crypto$.src, err: crypto$.err, prices: pricesOut() }, football: { on: !!cfg.footballKey, err: football.err, last: football.last }, esports: { on: !!cfg.esportsKey, err: esports.err, last: esports.last }, us: { on: cfg.usSports !== false, err: usSports.err, last: usSports.last }, ai: { on: !!cfg.llm.apiKey, model: cfg.llm.model, base: cfg.llm.baseUrl } },
            settings: { dailyQuota: cfg.dailyQuota, autoApproveLow: cfg.autoApproveLow, fetchIntervalMin: cfg.fetchIntervalMin, maxAnalyzePerCycle: cfg.maxAnalyzePerCycle, crypto: cfg.crypto !== false, footballMax: cfg.footballMax, esportsMax: cfg.esportsMax, esportsTier: cfg.esportsTier, siteUrl: cfg.siteUrl, siteName: cfg.siteName, footballKey: cfg.footballKey ? '已配置' : '', tgToken: cfg.tgToken ? '已配置' : '', tgChat: cfg.tgChat || '', tgMax: cfg.tgMax || 20, esportsKey: cfg.esportsKey ? '已配置' : '', autoFill: cfg.autoFill !== false, fillPerDay: cfg.fillPerDay != null ? +cfg.fillPerDay : 15, ufc: cfg.ufc !== false, f1: cfg.f1 !== false, usSports: cfg.usSports !== false, articles: cfg.articles !== false, articlesPerDay: +cfg.articlesPerDay || 30, translate: cfg.translate !== false, aiReview: cfg.aiReview !== false, cats: CATS },
            tg: { on: !!(cfg.tgToken && cfg.tgChat), url: !!pubUrl(), err: TG.err, sent: TG.sent, last: TG.last }, i18n: I18.stats(), fees: { rate: E.conf.fee, ref: E.conf.ref, bonus: E.conf.bonus, total: Math.round(Object.values(E.db.users).reduce((a, u) => a + (u.fees || 0), 0)), refPaid: Math.round(Object.values(E.db.users).reduce((a, u) => a + (u.refEarned || 0), 0)), invited: Object.values(E.db.users).filter((u) => u.ref).length }, logs: logs.slice(0, 60)
          });
        }
        if (parts[0] === 'news' && req.method === 'GET') return send(res, 200, N.news.filter((n) => n.status === 'drafted').concat(N.news.filter((n) => n.status !== 'drafted').slice(0, 200)).map((n) => ({ id: n.id, t: n.t, cat: n.cat, title: n.title, link: n.link, src: n.src, status: n.status, reject: n.reject, draft: n.draft, mid: n.mid, score: n.score })));
        if (parts[0] === 'news' && parts[2]) {
          const n = N.news.find((x) => x.id === parts[1]); if (!n) throw new Error('找不到这条新闻');
          if (parts[2] === 'approve') { if (n.status !== 'drafted') throw new Error('当前状态不能上线'); const ed = body || {}; if (ed.closeAt && !(ed.closeAt > Date.now() + 60e3)) throw new Error('截止时间必须在未来'); const m = publishNews(n, ed); return send(res, 200, { ok: true, id: m.id }); }
          if (parts[2] === 'reject') { n.status = 'rejected'; n.reject = '管理员拒绝'; newsDirty = true; return send(res, 200, { ok: true }); }
          if (parts[2] === 'analyze') { n.status = 'queued'; n.tries = 0; await analyze(n); newsDirty = true; return send(res, 200, { ok: true, status: n.status, reject: n.reject }); }
        }
        if (parts[0] === 'export' && req.method === 'GET') {
          // 搬家用：打包 config.json 和 data/ 下全部文件（需管理员口令）
          E.flush(true);
          try { N.seen = [...seen].slice(-8000); fs.writeFileSync(NEWS_FILE, JSON.stringify(N)); newsDirty = false; } catch {}
          const files = {};
          const walk = (dir, rel) => { for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, d.name), r = rel ? rel + '/' + d.name : d.name; if (d.isDirectory()) walk(p, r); else if (!/\.tmp$|\.bak$/.test(d.name)) files[r] = fs.readFileSync(p).toString('base64'); } };
          walk(DATA, '');
          log('[搬家] 已导出 ' + Object.keys(files).length + ' 个数据文件');
          return send(res, 200, { at: Date.now(), config: fs.readFileSync(CFG_FILE, 'utf8'), files });
        }
        if (parts[0] === 'comments' && req.method === 'GET') {
          const L = [];
          for (const m of Object.values(E.db.markets)) for (const c of m.comments || []) L.push({ kind: 'm', pid: m.id, ptitle: m.title, id: c.id, name: c.name, text: c.text, t: c.t });
          for (const n of N.news) for (const c of n.comments || []) L.push({ kind: 'n', pid: n.id, ptitle: n.btitle || n.zt || n.title, id: c.id, name: c.name, text: c.text, t: c.t, likes: (c.likes || []).length });
          return send(res, 200, L.sort((a, b) => b.t - a.t).slice(0, 300));
        }
        if (parts[0] === 'comments' && parts[1] === 'del') {
          const host = body.kind === 'n' ? N.news.find((x) => x.id === body.pid) : E.get(body.pid); if (!host) throw new Error('找不到这条内容');
          host.comments = (host.comments || []).filter((c) => c.id !== body.id); if (body.kind === 'n') newsDirty = true; else E.touch();
          return send(res, 200, { ok: true });
        }
        if (parts[0] === 'tgtest') { await tgSend(`👋 测试消息：${esc(cfg.siteName)}预测市场已连接到这个频道。\n${pubUrl() || '（请先在设置里填写网站地址）'}`); return send(res, 200, { ok: true }); }
        if (parts[0] === 'fetch') { newsCycle(); return send(res, 200, { ok: true }); }
        if (parts[0] === 'fill') { fillBoards(); return send(res, 200, { ok: true }); }
        if (parts[0] === 'sources') { await Promise.all([football.run(cfg), esports.run(cfg), usSports.run(cfg)]); await crypto$.fetch(); crypto$.tick(cfg); return send(res, 200, { ok: true }); }
        if (parts[0] === 'settings') {
          const allow = ['aiReview', 'autoFill', 'fillPerDay', 'tgToken', 'tgChat', 'tgMax', 'ufc', 'f1', 'feeRate', 'refRate', 'refBonus', 'i18n', 'i18nDailyCalls', 'articles', 'articlesPerDay', 'usSports', 'translate', 'dailyQuota', 'autoApproveLow', 'fetchIntervalMin', 'maxAnalyzePerCycle', 'crypto', 'footballMax', 'esportsMax', 'esportsTier', 'siteUrl', 'siteName', 'footballKey', 'esportsKey'];
          const patch = {}; for (const k of allow) if (k in body && body[k] !== '已配置') patch[k] = body[k];
          if ('fetchIntervalMin' in patch) patch.fetchIntervalMin = Math.max(2, Math.min(120, +patch.fetchIntervalMin || 10));
          if ('dailyQuota' in patch) patch.dailyQuota = Math.max(0, Math.min(100, +patch.dailyQuota || 0));
          if ('maxAnalyzePerCycle' in patch) patch.maxAnalyzePerCycle = Math.max(0, Math.min(50, +patch.maxAnalyzePerCycle || 0));
          if ('feeRate' in patch) patch.feeRate = Math.max(0, Math.min(0.05, +patch.feeRate || 0));
          if ('refRate' in patch) patch.refRate = Math.max(0, Math.min(0.8, +patch.refRate || 0));
          if ('fillPerDay' in patch) patch.fillPerDay = Math.max(0, Math.min(60, +patch.fillPerDay || 0));
          if ('articlesPerDay' in patch) patch.articlesPerDay = Math.max(0, Math.min(200, +patch.articlesPerDay || 0));
          if ('refBonus' in patch) patch.refBonus = Math.max(0, Math.min(1000, +patch.refBonus || 0));
          saveCfg(patch); applyConf(); log('[设置] 已更新 ' + Object.keys(patch).join(', '));
          return send(res, 200, { ok: true });
        }
        if (parts[0] === 'markets' && req.method === 'GET') {
          const st = url.searchParams.get('status') || 'all';
          let ms = Object.values(E.db.markets); if (st !== 'all') ms = ms.filter((m) => (st === 'pending' ? m.status === 'closed' : m.status === st));
          ms.sort((a, b) => b.createdAt - a.createdAt);
          return send(res, 200, ms.slice(0, 2000).map((m) => Object.assign(SUM(m, true), { hidden: !!m.hidden, rules: m.rules, source: m.source })));
        }
        if (parts[0] === 'market' && !parts[1] && req.method === 'POST') {
          const outs = Array.isArray(body.outcomes) && body.outcomes.length > 2 ? body.outcomes : null;
          if (!body.title || String(body.title).length < 6) throw new Error('题目至少 6 个字');
          if (!(body.closeAt > Date.now() + 5 * 60e3)) throw new Error('截止时间需在 5 分钟之后');
          const m = E.createMarket({ title: body.title, desc: body.desc, cat: CATS.includes(body.cat) ? body.cat : '其他', p: outs ? undefined : +body.p || 0.5, outcomes: outs || undefined, closeAt: +body.closeAt, rules: body.rules, source: body.source, featured: !!body.featured, auto: { kind: 'manual', meta: {} } });
          return send(res, 200, { ok: true, id: m.id });
        }
        if (parts[0] === 'market' && parts[1]) {
          const m = E.get(parts[1]); if (!m) throw new Error('找不到这个市场');
          if (parts[2] === 'resolve') { const w = Number(body.w); if (!(Number.isInteger(w) && w >= -1 && w < m.outcomes.length)) throw new Error('结算参数不正确'); E.resolve(m, w, body.note || '管理员结算'); return send(res, 200, { ok: true }); }
          if (parts[2] === 'close') { E.close(m); return send(res, 200, { ok: true }); }
          if (parts[2] === 'feature') { m.featured = !!body.on; E.touch(); return send(res, 200, { ok: true }); }
          if (parts[2] === 'hide') { m.hidden = !!body.on; E.touch(); return send(res, 200, { ok: true }); }
          if (parts[2] === 'edit') { for (const k of ['title', 'desc', 'rules', 'source', 'cat']) if (typeof body[k] === 'string' && body[k].trim()) m[k] = body[k].trim(); if (body.title) m.slug = require('./engine').slugText(m.title); if (body.closeAt > Date.now() && m.status === 'open') m.closeAt = +body.closeAt; E.touch(); return send(res, 200, { ok: true }); }
        }
      } catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 404, { error: '未知操作' });
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) { console.error(e); try { send(res, 500, { error: '服务器错误' }); } catch (e2) { /* 已发送 */ } }
});
server.listen(cfg.port, cfg.host, () => log(`服务已启动 http://${cfg.host}:${cfg.port} · AI：${cfg.llm.apiKey ? cfg.llm.model : '未配置'}`));
process.on('SIGTERM', () => { E.flush(true); process.exit(0); });
process.on('SIGINT', () => { E.flush(true); process.exit(0); });
