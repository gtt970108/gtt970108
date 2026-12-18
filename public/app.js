/* 知几预测市场 · 前台（虚拟积分） */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => Date.now();
const DAY = 864e5, HOUR = 36e5;
const SITE = window.__SITE__ || { name: '知几' };
/* ---------- 多语言（自动翻译） ---------- */
const LANGS = SITE.langs || { zh: '简体中文' };
const LANG = SITE.lang && LANGS[SITE.lang] ? SITE.lang : 'zh';
const LPFX = LANG === 'zh' ? '' : '/' + LANG;
const LOCALE = { zh: 'zh-CN', en: 'en', tw: 'zh-TW', es: 'es', pt: 'pt-BR', id: 'id', ja: 'ja', ko: 'ko' }[LANG] || 'en';
const stripLang = (p) => p.replace(/^\/(en|tw|es|pt|id|ja|ko)(?=\/|$)/, '') || '/';
(function autoLang() { // 首次访问按浏览器语言自动切换
  let saved = null; try { saved = localStorage.getItem('pm-lang'); } catch (e) { /* 忽略 */ }
  const want = saved || (() => { const n = (navigator.language || 'zh').toLowerCase(); if (n.startsWith('zh')) return 'zh'; /* 中文浏览器（含繁体）默认留在简体，用户可手动切换 */ const b = n.slice(0, 2); return LANGS[b] ? b : b === 'ms' ? 'id' : 'en'; })();
  if (!saved && want !== LANG && LANGS[want] && !/bot|spider|crawl/i.test(navigator.userAgent)) { try { localStorage.setItem('pm-lang', want); } catch (e) { /* 忽略 */ } location.replace((want === 'zh' ? '' : '/' + want) + stripLang(location.pathname) + location.search); }
})();
try { const rf = new URLSearchParams(location.search).get('ref'); if (rf && /^u[a-z0-9]{3,12}$/i.test(rf)) localStorage.setItem('pm-ref', rf); } catch (e) { /* 忽略 */ }
const HANRE = /[\u3400-\u9fff]/;
const TR = { dict: {}, pending: new Set(), timer: 0, retry: 0, raf: 0 };
try { Object.assign(TR.dict, JSON.parse(localStorage.getItem('pm-i18n-' + LANG) || '{}')); } catch (e) { /* 忽略 */ }
function trNorm(s) { const vals = []; const k = String(s).replace(/\s+/g, ' ').trim().replace(/\d+(?:[.,:]\d+)*/g, (m) => { vals.push(m); return '{' + (vals.length - 1) + '}'; }); return { k, vals }; }
function T(s) { if (LANG === 'zh' || !HANRE.test(s)) return s; const { k, vals } = trNorm(s); const t = TR.dict[k]; if (t == null) { TR.pending.add(k); trSchedule(); return s; } return t.replace(/\{(\d+)\}/g, (m, i) => (vals[+i] !== undefined ? vals[+i] : m)); }
function trNode(n) {
  const cur = n.nodeValue; if (n.__tr === cur) return;
  n.__zh = cur; if (!HANRE.test(cur)) return;
  const lead = cur.match(/^\s*/)[0], tail = cur.match(/\s*$/)[0], out = T(cur);
  if (out !== cur) { n.nodeValue = lead + out.trim() + tail; n.__tr = n.nodeValue; }
}
function trApply(root) {
  if (LANG === 'zh') return;
  root = root || document.body;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let n; while ((n = w.nextNode())) trNode(n);
  root.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => { for (const a of ['placeholder', 'title', 'aria-label']) { const v = el.getAttribute(a); if (v && HANRE.test(v)) { const o = T(v); if (o !== v) el.setAttribute(a, o); } } });
  root.querySelectorAll('a[href^="/"]').forEach((a) => { const h = a.getAttribute('href'); if (!/^\/(static|api|favicon|sitemap|robots|admin)/.test(h) && !h.startsWith(LPFX + '/') && h !== LPFX) a.setAttribute('href', LPFX + h); });
  if (HANRE.test(document.title)) document.title = T(document.title);
}
function trSchedule() {
  if (TR.timer || !TR.pending.size) return;
  TR.timer = setTimeout(async () => {
    const keys = [...TR.pending].slice(0, 300); TR.timer = 0;
    try {
      const r = await fetch('/api/tr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: LANG, keys }) }).then((x) => x.json());
      for (const k of keys) if (r.map && r.map[k] != null) { TR.dict[k] = r.map[k]; TR.pending.delete(k); }
      try { localStorage.setItem('pm-i18n-' + LANG, JSON.stringify(TR.dict)); } catch (e) { /* 空间不足就算了 */ }
      if (Object.keys(r.map || {}).length) trApply();
      if (r.pending && TR.retry++ < 40) { for (const k of keys) if (TR.dict[k] == null) TR.pending.add(k); setTimeout(trSchedule, 5000); } else { for (const k of keys) TR.pending.delete(k); }
    } catch (e) { /* 下次再试 */ }
  }, 300);
}
if (LANG !== 'zh') {
  new MutationObserver(() => { if (!TR.raf) TR.raf = requestAnimationFrame(() => { TR.raf = 0; trApply(); }); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
}
const INIT = window.__INIT__ || {};
const COLORS = ['#2f6bff', '#12a150', '#f59e0b', '#e11d74', '#7c3aed', '#0891b2', '#ea580c', '#64748b'];
const CATS = ['加密货币', '体育', '电竞', '科技', '经济', '娱乐', '国际', '热点'];
const NEWS_CATS = ['热点', '国际', '地缘政治', '科技', '经济', '娱乐', '体育', '电竞', '加密货币'];

/* ---------- 格式 ---------- */
const fmt = (n) => { n = +n || 0; const a = Math.abs(n); if (LANG !== 'zh') return a >= 1e4 ? new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : n.toLocaleString(LOCALE, { maximumFractionDigits: a < 100 ? 1 : 0 }); if (a >= 1e8) return (n / 1e8).toFixed(1) + '亿'; if (a >= 1e4) return (n / 1e4).toFixed(1) + '万'; return n.toLocaleString('zh-CN', { maximumFractionDigits: a < 100 ? 1 : 0 }); };
const fmtInt = (n) => Math.round(n).toLocaleString('zh-CN');
const pct = (p) => { const v = p * 100; return (v > 0 && v < 1 ? '<1' : v > 99 && v < 100 ? '>99' : Math.round(v)) + '%'; };
const cents = (p) => { const v = p * 100; return v < 1 ? '<1¢' : v > 99 ? '>99¢' : Math.round(v) + '¢'; };
const signed = (n) => (n >= 0 ? '+' : '') + fmt(n);
const fmtPrice = (x) => (x >= 100 ? Math.round(x).toLocaleString('en-US') : x >= 1 ? x.toFixed(2) : x.toFixed(4));
const ago = (t) => { const s = (now() - t) / 1e3; if (s < 60) return '刚刚'; if (s < 3600) return Math.floor(s / 60) + ' 分钟前'; if (s < 86400) return Math.floor(s / 3600) + ' 小时前'; return Math.floor(s / 86400) + ' 天前'; };
const left = (t) => { const s = (t - now()) / 1e3; if (s <= 0) return '已截止'; if (s < 3600) return '剩 ' + Math.ceil(s / 60) + ' 分钟'; if (s < 86400) return '剩 ' + Math.floor(s / 3600) + ' 小时'; return '剩 ' + Math.floor(s / 86400) + ' 天'; };
const dstr = (t) => { const d = new Date(t), z = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
const mUrl = (m) => `/m/${m.id}/${encodeURIComponent(m.slug || '')}`;

/* ---------- LMSR（用于下单前预览，结果以服务器为准） ---------- */
const probs = (m) => { const mx = Math.max(...m.q), ex = m.q.map((x) => Math.exp((x - mx) / m.b)), s = ex.reduce((a, c) => a + c, 0); return ex.map((e) => e / s); };
const sharesFor = (m, i, X) => { const p = probs(m)[i]; return m.b * Math.log((Math.exp(X / m.b) - 1 + p) / p); };
const proceedsFor = (m, i, sh) => { const p = probs(m)[i]; return -m.b * Math.log(1 - p + p * Math.exp(-sh / m.b)); };
const probsAfter = (m, i, sh) => probs({ b: m.b, q: m.q.map((x, k) => (k === i ? x + sh : x)) });

/* ---------- 分类配图 ---------- */
const ART = {
  '加密货币': ['#f7a531', '#f15a24', '<circle cx="50" cy="50" r="22" fill="none" stroke="#fff" stroke-width="5"/><path d="M44 38v24M51 38v24M41 42h13a5 5 0 0 1 0 10H41h15a5 5 0 0 1 0 10H41" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>'],
  '经济': ['#0ea371', '#0b6e63', '<rect x="26" y="56" width="9" height="18" rx="2" fill="#fff" opacity=".7"/><rect x="40" y="46" width="9" height="28" rx="2" fill="#fff" opacity=".8"/><rect x="54" y="38" width="9" height="36" rx="2" fill="#fff" opacity=".9"/><rect x="68" y="28" width="9" height="46" rx="2" fill="#fff"/>'],
  '体育': ['#3b82f6', '#1e3a8a', '<circle cx="50" cy="50" r="24" fill="#fff"/><path d="M50 38l10 7-4 12h-12l-4-12z" fill="#1e3a8a"/><path d="M50 26v12M60 45l12-4M56 57l7 10M44 57l-7 10M40 45l-12-4" stroke="#1e3a8a" stroke-width="2.5"/>'],
  '电竞': ['#10b981', '#065f46', '<rect x="22" y="38" width="56" height="28" rx="14" fill="#fff"/><path d="M36 45v14M29 52h14" stroke="#065f46" stroke-width="4" stroke-linecap="round"/><circle cx="62" cy="48" r="3.5" fill="#065f46"/><circle cx="69" cy="55" r="3.5" fill="#065f46"/>'],
  '天气': ['#38bdf8', '#6366f1', '<circle cx="40" cy="40" r="13" fill="#fde047"/><path d="M36 70h34a12 12 0 0 0 0-24 16 16 0 0 0-30 4 10 10 0 0 0-4 20z" fill="#fff"/>'],
  '科技': ['#8b5cf6', '#4c1d95', '<rect x="32" y="32" width="36" height="36" rx="6" fill="none" stroke="#fff" stroke-width="4"/><rect x="42" y="42" width="16" height="16" rx="3" fill="#fff"/><path d="M40 24v8M50 24v8M60 24v8M40 68v8M50 68v8M60 68v8M24 40h8M24 50h8M24 60h8M68 40h8M68 50h8M68 60h8" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'],
  '娱乐': ['#ec4899', '#9d174d', '<rect x="26" y="40" width="48" height="32" rx="4" fill="#fff"/><path d="M26 40l46-12 2 8-46 12z" fill="#fff" opacity=".85"/><path d="M44 50v14l12-7z" fill="#9d174d"/>'],
  '热点': ['#ef4444', '#991b1b', '<path d="M50 22c4 12 18 18 18 34a18 18 0 0 1-36 0c0-8 4-12 8-16 0 8 4 12 8 12-2-10 0-20 2-30z" fill="#fff"/>'],
  '社区': ['#14b8a6', '#0f766e', '<circle cx="38" cy="42" r="9" fill="#fff"/><circle cx="62" cy="42" r="9" fill="#fff" opacity=".85"/><path d="M22 72a16 16 0 0 1 32 0zM46 72a16 16 0 0 1 32 0z" fill="#fff"/>'],
  '其他': ['#64748b', '#334155', '<path d="M50 26l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#fff"/>']
};
let artN = 0;
function art(cat, size = 44) {
  const a = ART[cat] || ART['其他'], g = 'ag' + (artN++);
  return `<span class="art" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a[0]}"/><stop offset="1" stop-color="${a[1]}"/></linearGradient></defs><rect width="100" height="100" fill="url(#${g})"/><circle cx="88" cy="12" r="26" fill="#fff" opacity=".08"/>${a[2]}</svg></span>`;
}
const COINIMG = (sym) => `https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/${String(sym).toLowerCase()}.svg`;
function thumb(m, size = 44) {
  const src = m.sym ? COINIMG(m.sym) : m.img || m.emblem || (m.logos && m.logos[0]) || '';
  if (!src) return art(m.cat, size);
  return `<span class="thumb${m.img ? ' cover' : ''}" style="width:${size}px;height:${size}px">${art(m.cat, size)}<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>`;
}
const logo = (src, size = 20) => src ? `<img class="tlogo" src="${esc(src)}" alt="" width="${size}" height="${size}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
const avatar = (name, size = 26) => { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360; return `<span class="avatar" style="width:${size}px;height:${size}px;background:hsl(${h} 60% 52%)">${esc(String(name).slice(0, 1))}</span>`; };

/* ---------- 接口 ---------- */
let TOKEN = ''; try { TOKEN = localStorage.getItem('pm-token') || ''; } catch (e) { /* 隐私模式 */ }
async function api(path, body) {
  const opt = { headers: { 'Content-Type': 'application/json' } };
  if (TOKEN) opt.headers.Authorization = 'Bearer ' + TOKEN;
  if (body !== undefined) { opt.method = 'POST'; opt.body = JSON.stringify(body); }
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || '请求失败'); e.status = r.status; throw e; }
  return j;
}
let ME = null;
async function loadMe() { if (!TOKEN) return; try { ME = await api('/api/me'); } catch (e) { if (e.status === 401) { TOKEN = ''; try { localStorage.removeItem('pm-token'); } catch (x) { /* 忽略 */ } } } }
async function ensureUser() {
  if (ME) return ME;
  let ref = ''; try { ref = localStorage.getItem('pm-ref') || ''; } catch (e) { /* 忽略 */ }
  const j = await api('/api/user', { ref });
  TOKEN = j.token; try { localStorage.setItem('pm-token', TOKEN); } catch (e) { /* 忽略 */ }
  ME = j.me; header(); toast('已领取 1,000 积分，开始预测吧！');
  return ME;
}

/* ---------- 外壳 ---------- */
let toastT;
function toast(msg) { let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); } el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2400); }
const icon = {
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  pf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M8 6V4h8v2"/></svg>',
  rank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 20V10M12 20V4M18 20v-7"/></svg>',
  act: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  news: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/></svg>',
  wal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M16 12.5h2M3 9.5h18"/></svg>'
};
function shell() {
  document.getElementById('root').innerHTML = `
  <header class="top"><div class="top-in">
    <a class="logo" href="/" data-link><span class="logo-mark">知</span>${esc(SITE.name)}<i>预测市场</i></a>
    <input id="search" type="search" placeholder="搜索比特币、球队、游戏…" autocomplete="off">
    <nav class="nav" id="nav">
      <a href="/leaders" data-link data-r="leaders">排行榜</a><a href="/invite" data-link data-r="invite">🎁 邀请返佣</a>
      <a href="/activity" data-link data-r="activity">动态</a><a href="/portfolio" data-link data-r="portfolio">持仓</a>
    </nav>
    <button class="langbtn" data-act="lang" title="Language">🌐 <span>${esc(LANGS[LANG])}</span></button>
    <div class="wallet" id="wallet"></div>
  </div></header>
  <div class="catbar"><div class="catbar-in" id="catbar"></div></div>
  <main id="app"></main>
  <footer class="foot2"><div class="in">
    <div><b>${esc(SITE.name)}预测市场</b><br>用虚拟积分预测加密货币、体育、电竞与热点事件。积分不可充值、提现或兑换，仅供娱乐与交流。</div>
    <div><a href="/about" data-link>规则与说明</a> · <a href="/leaders" data-link>排行榜</a> · <a href="/activity" data-link>实时动态</a> · <a href="/sitemap.xml">网站地图</a></div>
  </div></footer>
  <nav class="tabbar" id="tabbar">
    <a href="/" data-link data-r="home">${icon.list}市场</a><a href="/news" data-link data-r="news">${icon.news}新闻</a>
    <a href="/portfolio" data-link data-r="portfolio">${icon.pf}持仓</a><a href="/leaders" data-link data-r="leaders">${icon.rank}排行</a>
    <a href="/wallet" data-link data-r="wallet">${icon.wal}钱包</a>
  </nav><div id="toast"></div>`;
  $('#search').addEventListener('input', (e) => { clearTimeout(searchT); searchT = setTimeout(() => { UI.q = e.target.value.trim(); if (R.name === 'cat' && (R.cat || R.search)) { if (R.search) history.replaceState(null, '', '/search' + (UI.q ? '?q=' + encodeURIComponent(UI.q) : '')); const h = $('.sec-h h2'); if (h && R.search) h.textContent = UI.q ? '“' + UI.q + '”的搜索结果' : '全部市场'; loadGrid(); } else if (UI.q) go('/search?q=' + encodeURIComponent(UI.q)); }, 250); });
}
let searchT;
function header() {
  const w = $('#wallet'); if (!w) return;
  const today = new Date(now() + 8 * HOUR).toISOString().slice(0, 10);
  w.innerHTML = ME ? `<a href="/wallet" data-link class="bal num"><small>积分</small>${fmtInt(ME.balance)}</a>
    ${ME.lastBonus === today ? '' : '<button class="btn-bonus" data-act="bonus">签到 +100</button>'}
    <a href="/portfolio" data-link class="user-chip hide-m">${avatar(ME.name)}<span class="small">${esc(ME.name)}</span></a>`
    : `<button class="btn btn-primary" data-act="join">免费领 1,000 积分</button>`;
  $$('[data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === R.name || (a.dataset.r === 'news' && (R.name === 'newsm' || R.name === 'feed'))));
  const MAIN = [['热门', '/', '🔥'], ['体育', '/c/' + encodeURIComponent('体育'), '⚽'], ['电竞', '/c/' + encodeURIComponent('电竞'), '🎮'], ['加密货币', '/c/' + encodeURIComponent('加密货币'), '₿'], ['地缘政治', '/c/' + encodeURIComponent('地缘政治'), '🌍'], ['新闻', '/news', '📰']];
  const curMain = R.name === 'home' ? '热门' : R.name === 'newsm' || R.name === 'feed' || R.name === 'article' || (R.name === 'cat' && !R.search && !['体育', '电竞', '加密货币', '地缘政治'].includes(R.cat)) ? '新闻' : R.name === 'cat' ? R.cat : '';
  $('#catbar').innerHTML = MAIN.map(([c, href, ic]) => `<a href="${href}" data-link class="main ${curMain === c ? 'on' : ''}"><span class="mi">${ic}</span>${c}</a>`).join('');
}

/* ---------- 路由 ---------- */
let R = { name: 'home' };
function parse(path) {
  path = stripLang(decodeURIComponent(path)); let m;
  if (path === '/' || path === '') return { name: 'home' };
  if (path === '/search') { const q = new URLSearchParams(location.search).get('q'); if (q != null) UI.q = q; return { name: 'cat', cat: '', search: true }; }
  if ((m = path.match(/^\/c\/([^/]+)/))) return (SITE.cats || []).length && !SITE.cats.includes(m[1]) ? { name: '404' } : { name: 'cat', cat: m[1] };
  if ((m = path.match(/^\/s\/([a-z0-9]+)/))) return { name: 'cat', cat: '体育', sport: m[1] };
  if ((m = path.match(/^\/m\/([a-z0-9]+)/i))) return { name: 'market', id: m[1] };
  if ((m = path.match(/^\/news\/feed(?:\/([^/]+))?/))) return { name: 'feed', cat: m[1] || '' };
  if (/^\/news\/?$/.test(path)) return { name: 'newsm' };
  if ((m = path.match(/^\/n\/([a-f0-9]+)/))) return { name: 'article', id: m[1] };
  if ((m = path.match(/^\/news\/([^/]+)/))) return { name: 'feed', cat: m[1] };
  let k = path.replace(/^\//, '').replace(/\/$/, ''); k = ({ leaderboard: 'leaders', rank: 'leaders', ranking: 'leaders', positions: 'portfolio', me: 'portfolio', rules: 'about', help: 'about' })[k] || k;
  if ((m = path.match(/^\/t\/([a-z0-9-]+)/))) return { name: 'topic', slug: m[1] };
  return ['portfolio', 'leaders', 'activity', 'wallet', 'about', 'invite'].includes(k) ? { name: k } : { name: '404' };
}
function go(path, replace) {
  if (LPFX && !path.startsWith(LPFX + '/') && path !== LPFX) path = LPFX + (path.startsWith('/') ? path : '/' + path); if (replace) history.replaceState({}, '', path); else history.pushState({}, '', path); route(true); }
window.addEventListener('popstate', () => route(true));
async function route(scroll) {
  const prevCat = R.cat; R = parse(location.pathname); if (R.cat !== prevCat) UI.sub = 0;
  header();
  const app = $('#app');
  if (scroll) window.scrollTo(0, 0);
  try {
    if (R.name === 'home' || R.name === 'cat') await viewHome(app);
    else if (R.name === 'market') await viewMarket(app);
    else if (R.name === 'feed') await viewNews(app);
    else if (R.name === 'article') await viewArticle(app);
    else if (R.name === 'newsm') await viewNewsMarkets(app);
    else if (R.name === 'portfolio') await viewPortfolio(app);
    else if (R.name === 'wallet') await viewWallet(app);
    else if (R.name === 'leaders') await viewLeaders(app);
    else if (R.name === 'activity') await viewActivity(app);
    else if (R.name === 'about') viewAbout(app);
    else if (R.name === 'invite') await viewInvite(app);
    else if (R.name === 'topic') await viewTopic(app);
    else app.innerHTML = '<div class="card empty-state"><h2>页面不存在</h2><a class="btn" href="/" data-link>返回首页</a></div>';
  } catch (e) { app.innerHTML = `<div class="card empty-state">加载失败：${esc(e.message)}<br><br><button class="btn" onclick="location.reload()">重试</button></div>`; }
  placeAds();
  if (R.name === 'market' && CUR) document.title = `${CUR.title} - ${SITE.name}预测市场`;
  else if (R.name === 'feed') document.title = `${R.cat || '全球'}新闻资讯 - ${SITE.name}预测市场`;
  else if (R.name === 'newsm') document.title = `新闻预测 - ${SITE.name}预测市场`;
  else if (R.name === 'cat') document.title = R.search ? `搜索 - ${SITE.name}预测市场` : `${R.cat}预测市场 - ${SITE.name}预测市场`;
  else if (R.name === 'home') document.title = `${SITE.name}预测市场 - 加密货币、体育、电竞与热点事件预测`;
}

/* ---------- 组件 ---------- */
function liveBadge(m) {
  if (!m.auto) return '';
  if (m.live && m.live.status === '进行中') return '<span class="badge-auto badge-live">● 进行中</span>';
  if (m.auto === 'crypto') return '<span class="badge-auto">⚡ 实时行情 · 自动结算</span>';
  if (['football', 'esports', 'us'].includes(m.auto)) return '<span class="badge-auto">⚡ 赛果自动结算</span>';
  return '';
}
function statusChip(m) {
  if (m.status === 'resolved') return `<span class="chip done">已结算 · ${m.winner === -1 ? '取消退款' : esc(m.outcomes[m.winner])}</span>`;
  if (m.status === 'closed' || m.closeAt <= now()) return '<span class="chip">等待结算</span>';
  if (m.closeAt - now() < 3 * HOUR) return `<span class="chip" style="color:var(--no)">${left(m.closeAt)}</span>`;
  return '';
}
function cardOld(m) {
  const p = m.p; let body;
  const open = m.status === 'open' && m.closeAt > now();
  if (m.type === 'binary') {
    body = `<div><div class="mc-prob"><b class="num" data-p="${m.id}:0">${pct(p[0])}</b><span class="muted">概率</span>
      ${Math.abs(m.chg) >= 0.005 && m.status !== 'resolved' ? `<span class="small ${m.chg > 0 ? 'up' : 'down'}">${m.chg > 0 ? '▲' : '▼'} ${Math.round(Math.abs(m.chg) * 100)}%</span>` : ''}</div>
      <div class="bar" style="margin-top:8px"><div data-bar="${m.id}" style="width:${p[0] * 100}%"></div></div></div>
      ${open ? `<div class="cta"><button class="by" data-buy="${m.id}:0">买 是 <span data-c="${m.id}:0">${cents(p[0])}</span></button><button class="bn" data-buy="${m.id}:1">买 否 <span data-c="${m.id}:1">${cents(p[1])}</span></button></div>` : ''}`;
  } else if (m.outcomes.length <= 3 && ['football', 'esports', 'us'].includes(m.auto)) {
    const L = m.outcomes;
    body = `<div class="vs"><span class="team">${logo(m.logos && m.logos[0])}${esc(L[0].replace(/ 胜$/, ''))}</span>${m.live && m.live.score ? `<span class="sc">${esc(m.live.score)}</span>` : '<span class="muted small">VS</span>'}<span class="team r">${esc(L[L.length - 1].replace(/ 胜$/, ''))}${logo(m.logos && m.logos[1])}</span></div>
      <div class="cta">${L.map((o, i) => `<button class="${i === 0 ? 'by' : i === L.length - 1 ? 'bn' : ''}" ${open ? `data-buy="${m.id}:${i}"` : 'disabled'} style="${i > 0 && i < L.length - 1 ? 'background:var(--bg)' : ''}">${m.auto === 'esports' ? '' : i === 0 ? '主' : i === L.length - 1 ? '客' : '平'} <span data-c="${m.id}:${i}">${pct(p[i])}</span></button>`).join('')}</div>`;
  } else {
    const top = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    body = `<div class="orows">${top.map(([v, i]) => `<div class="obar" ${open ? `data-buy="${m.id}:${i}"` : ''}><i style="width:${Math.max(2, v * 100)}%;background:${COLORS[i % 8]}"></i><span class="on">${esc(m.outcomes[i])}</span><span class="mult">${v > 0.005 ? (1 / v).toFixed(1) + '×' : ''}</span><b class="num" data-p="${m.id}:${i}">${pct(v)}</b></div>`).join('')}
      ${m.outcomes.length > 3 ? `<div class="small muted more-o">+${m.outcomes.length - 3} 个选项</div>` : ''}</div>`;
  }
  const live = m.auto === 'crypto' && m.live ? `<span class="small muted">现价 $${fmtPrice(m.live.price)}</span>` : '';
  return `<a class="card mcard" href="${mUrl(m)}" data-link data-mid="${m.id}">
    <div class="mc-top"><span class="chips"><span class="chip">${esc(m.cat)}</span>${statusChip(m)}</span>${live}</div>
    <div class="mc-head">${thumb(m, 44)}<div class="mc-title">${esc(m.title)}</div></div>${body}
    <div class="mc-foot"><span>交易量 ${fmt(m.volume)} · ${m.holders} 人持有</span><span>${m.status === 'resolved' ? '已结算' : left(m.closeAt)}</span></div></a>`;
}
/* ---------- 新版卡片 ---------- */
const KIND_ICON = { football: '⚽', us: '🏆', esports: '🎮', crypto: '₿' };
const SPI = { football: ['⚽', '足球'], basketball: ['🏀', '篮球'], nfl: ['🏈', '橄榄球'], hockey: ['🏒', '冰球'], baseball: ['⚾', '棒球'], ufc: ['🥊', '格斗'], f1: ['🏎️', '赛车'], tennis: ['🎾', '网球'], golf: ['⛳', '高尔夫'], cricket: ['🏏', '板球'] };
const CATI = { 科技: '💡', 经济: '📈', 娱乐: '🎬', 热点: '🔥', 国际: '🌐', 地缘政治: '🌍', 天气: '🌦️', 社区: '💬', 电竞: '🎮', 加密货币: '₿', 体育: '🏆', 其他: '📌' };
const hasPic = (m) => !!(m.sym || m.img || m.emblem || (m.logos && m.logos[0]));
function cardHead(m) {
  const sp = SPI[m.sp], ic = m.sym ? `<img src="${COINIMG(m.sym)}" alt="" onerror="this.remove()">` : m.emblem ? `<img src="${esc(m.emblem)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<span>${sp ? sp[0] : CATI[m.cat] || KIND_ICON[m.auto] || '📌'}</span>`;
  const st = m.status === 'resolved' ? `<span class="st done">已结算</span>` : m.live && /进行中/.test(m.live.status || '') ? `<span class="st live">● 直播</span>` : m.status !== 'open' || m.closeAt <= now() ? `<span class="st">等待结算</span>` : ['football', 'us', 'esports'].includes(m.auto) ? `<span class="st">${dstr(m.closeAt).slice(5)}</span>` : `<span class="st">${left(m.closeAt)}</span>`;
  return `<div class="c2-head"><span class="c2-ic">${ic}</span><span class="c2-lg">${esc(sp && (!m.lg || m.lg === m.cat) ? sp[1] : m.lg || m.cat)}${m.sub ? ` · <span class="muted">${esc(m.sub)}</span>` : ''}</span>${st}</div>`;
}
function card(m) {
  const p = m.p, open = m.status === 'open' && m.closeAt > now();
  const foot = `<div class="c2-foot"><span>成交 ${fmt(m.volume)}</span><span>${m.holders} 人参与</span></div>`;
  const tag = (i) => open ? `data-buy="${m.id}:${i}"` : '';
  if (['football', 'us', 'esports'].includes(m.auto) && m.outcomes.length <= 3) {
    const L = m.outcomes, last = L.length - 1, nm = (o) => o.replace(/ 胜$/, '');
    const team = (i, k) => `<div class="tm" ${tag(i)}>${m.logos && m.logos[k] ? `<img src="${esc(m.logos[k])}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=&quot;tph&quot;>${esc(nm(L[i]).slice(0, 1))}</span>'">` : `<span class="tph">${esc(nm(L[i]).slice(0, 1))}</span>`}<b>${esc(nm(L[i]))}</b><span class="pc num" data-p="${m.id}:${i}">${pct(p[i])}</span></div>`;
    const mid = m.live && m.live.score ? `<div class="sc">${esc(m.live.score)}</div><small>${esc((m.live.status || '').replace('进行中 ', ''))}</small>` : `<div class="vs">VS</div><small>${dstr(m.closeAt).slice(11)}</small>`;
    const draw = L.length === 3 ? `<button class="dr" ${tag(1)}>平 <span data-p="${m.id}:1">${pct(p[1])}</span></button>` : '';
    return `<a class="card c2 c2-match" href="${mUrl(m)}" data-link data-mid="${m.id}">${cardHead(m)}
      <div class="mt">${team(0, 0)}<div class="mid">${mid}${draw}</div>${team(last, 1)}</div>
      <div class="split"><i style="width:${p[0] * 100}%;background:var(--yes)"></i>${L.length === 3 ? `<i style="width:${p[1] * 100}%;background:#cbd5e1"></i>` : ''}<i style="width:${p[last] * 100}%;background:var(--no)"></i></div>${foot}</a>`;
  }
  if (m.type === 'binary') {
    return `<a class="card c2" href="${mUrl(m)}" data-link data-mid="${m.id}">${cardHead(m)}
      <div class="c2-t">${hasPic(m) ? thumb(m, 40) : ''}<div class="tt">${esc(m.title)}</div><div class="gauge" style="--v:${p[0]}"><b class="num" data-p="${m.id}:0">${pct(p[0])}</b><small>概率</small></div></div>
      ${open ? `<div class="yn2"><button class="by" ${tag(0)}>是 <span data-c="${m.id}:0">${cents(p[0])}</span></button><button class="bn" ${tag(1)}>否 <span data-c="${m.id}:1">${cents(p[1])}</span></button></div>` : `<div class="res2">${m.status === 'resolved' ? '结果：' + esc(m.winner === -1 ? '取消' : m.outcomes[m.winner]) : '已停止交易，等待结算'}</div>`}${foot}</a>`;
  }
  const top = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3);
  return `<a class="card c2" href="${mUrl(m)}" data-link data-mid="${m.id}">${cardHead(m)}
    <div class="c2-t">${hasPic(m) ? thumb(m, 40) : ''}<div class="tt">${esc(m.title)}</div></div>
    <div class="orows">${top.map(([v, i]) => `<div class="obar" ${tag(i)}><i style="width:${Math.max(2, v * 100)}%;background:${COLORS[i % 8]}"></i><span class="on">${esc(m.outcomes[i])}</span><span class="mult">${v > 0.005 ? (1 / v).toFixed(1) + '×' : ''}</span><b class="num" data-p="${m.id}:${i}">${pct(v)}</b></div>`).join('')}
    ${m.outcomes.length > 3 ? `<div class="small muted more-o">+${m.outcomes.length - 3} 个选项</div>` : ''}</div>${foot}</a>`;
}
/* ---------- 首页 ---------- */
const FRONT = { topic: null, offset: 0 };
async function viewFront(app) {
  app.innerHTML = `${ME ? '' : `<div class="welcome2"><div><b>免费领取 1,000 积分</b><span>预测比特币、足球、NBA、电竞和全球热点，猜中赢积分、冲排行榜。</span></div><button class="btn" data-act="join">立即领取</button></div>`}
    <div class="prices" id="prices"></div>
    <section class="hx2" id="hx2"><div class="card skel" style="height:300px"></div><div class="card skel" style="height:300px"></div></section>
    <div class="topics" id="topics"></div>
    <div class="feed-grid" id="feed">${Array.from({ length: 8 }, () => '<div class="card skel" style="height:220px"></div>').join('')}</div>
    <div style="text-align:center;margin:18px 0 28px"><button class="btn" id="more" style="display:none" data-act="more">加载更多</button></div>
    <div id="tick"></div>
    <section class="three" id="three"></section>
    <section id="fnews"></section>`;
  const home = await api('/api/home');
  HOME = home; renderPrices(home.prices); renderTicker(home.trades);
  renderHero2(home.hero); renderTopics(home.topics); FRONT.offset = 0; loadFeed();
  renderThree(home); renderFrontNews();
}
function heroCard(m) {
  const pal = { 加密货币: ['#3b2a06', '#7a5310'], 体育: ['#0b2447', '#19376d'], 电竞: ['#082c25', '#0f5c4b'], 科技: ['#1e1442', '#3b2a7a'], 经济: ['#062b22', '#0d5a45'], 娱乐: ['#3a0b26', '#6d1747'], 国际: ['#07263a', '#0e4c6e'], 热点: ['#3a0a0a', '#7a1616'] }[m.cat] || ['#111827', '#1f2a44'];
  const p = m.p, idx = m.type === 'binary' ? [0, 1] : p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 4).map((x) => x[1]);
  const col = (i) => m.type === 'binary' ? (i ? '#f87171' : '#4ade80') : COLORS[i % 8];
  return `<a class="hcard" href="${mUrl(m)}" data-link style="background:linear-gradient(135deg,${pal[0]},${pal[1]})">
    <div class="hc-top">${thumb(m, 48)}<div><div class="hc-cat">${esc(m.cat)} · 🔥 最热</div><h2>${esc(m.title)}</h2></div></div>
    <div class="hc-body"><div class="hc-outs">${idx.map((i) => `<div class="ho" ${m.status === 'open' ? `data-buy="${m.id}:${i}"` : ''}><span class="nm">${esc(m.outcomes[i])}</span><span class="mu">${p[i] > 0.005 ? (1 / p[i]).toFixed(1) + '×' : ''}</span><b class="num" data-p="${m.id}:${i}">${pct(p[i])}</b><i style="background:${col(i)}"></i></div>`).join('')}</div>
      <div class="hc-chart">${chartSVG(m.hist, m.outcomes, m.type === 'binary' ? 'binary' : 'multi', 460, 190, 'all')}</div></div>
    <div class="hc-foot"><span>截止 ${dstr(m.closeAt)} · 成交 ${fmt(m.volume)} · ${m.holders} 人参与</span><span class="go">去预测 →</span></div></a>`;
}
function renderHero2(list) {
  const el = $('#hx2'); if (!el) return;
  el.innerHTML = list.map(heroCard).join('') || '';
}
function renderTopics(ts) {
  const el = $('#topics'); if (!el) return;
  const ic = (t) => t.ic ? `<span>${t.ic}</span>` : t.img && t.img.startsWith('coin:') ? `<img src="${COINIMG(t.img.slice(5))}" alt="">` : t.img ? `<img src="${esc(t.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<span>${KIND_ICON[t.kind] || '📰'}</span>`;
  el.innerHTML = `<button class="tp ${!FRONT.topic ? 'on' : ''}" data-topic="">🔥 全部热门</button>` + (ts || []).map((t) => `<button class="tp ${FRONT.topic === t.label ? 'on' : ''}" data-topic="${esc(t.label)}">${ic(t)}${esc(t.label)}<small>${t.n}</small></button>`).join('');
}
async function loadFeed(append) {
  const el = $('#feed'); if (!el) return;
  const qs = new URLSearchParams({ sort: 'hot', status: 'open', limit: 16, offset: FRONT.offset }); if (FRONT.topic) { const t = ((HOME && HOME.topics) || []).find((x) => x.label === FRONT.topic); if (t && t.sport) qs.set('sport', t.sport); else if (t && t.cat) qs.set('cat', t.cat); else qs.set('lg', FRONT.topic); }
  const L = await api('/api/markets?' + qs);
  const heroIds = !FRONT.topic && HOME ? (HOME.hero || []).map((h) => h.id) : [];
  const html = L.items.filter((m) => !heroIds.includes(m.id)).map(card).join('');
  el.innerHTML = append ? el.innerHTML + html : html || '<div class="card empty-state">暂无市场</div>';
  placeAds();
  FRONT.offset += L.items.length;
  const mb = $('#more'); if (mb) mb.style.display = FRONT.offset < L.total ? '' : 'none';
}
function renderThree(h) {
  const el = $('#three'); if (!el) return;
  const item = (m, right) => `<a class="si" href="${mUrl(m)}" data-link>${thumb(m, 36)}<div class="t">${esc(m.title)}</div><div>${right}</div></a>`;
  el.innerHTML = `<div class="card pad side-list"><h3>📈 24小时涨跌榜</h3>${h.movers.map((m) => item(m, `<b class="num">${pct(m.p[m.lead])}</b><small class="${m.chg >= 0 ? 'up' : 'down'}">${m.chg >= 0 ? '▲' : '▼'}${(Math.abs(m.chg) * 100).toFixed(1)}%</small>`)).join('')}</div>
    <div class="card pad side-list"><h3>⏰ 即将截止</h3>${h.closing.map((m) => item(m, `<b class="num">${pct(m.p[m.lead])}</b><small class="muted">${left(m.closeAt)}</small>`)).join('')}</div>
    <div class="card pad side-list"><h3>✨ 新上线</h3>${h.fresh.map((m) => item(m, `<small class="muted">${ago(m.createdAt)}</small>`)).join('')}</div>`;
}
async function renderFrontNews() {
  const el = $('#fnews'); if (!el) return;
  const nw = await api('/api/news').catch(() => ({ items: [] }));
  if (!nw.items.length) return;
  el.innerHTML = `<div class="sec-h"><h2>📰 新闻资讯</h2><a class="more" href="/news/feed" data-link>更多新闻 ›</a></div><div class="ngrid">${nw.items.slice(0, 8).map((n) => `<a class="card ncard" href="/n/${n.id}" data-link><div class="ncover">${n.img ? `<img src="${esc(n.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${art(n.cat, 400)}</div><div class="ncb"><div class="nmeta">${newsChip(n.cat)}<span>${esc(n.src)} · ${ago(n.t)}</span></div><div class="nct">${n.full ? '<span class="fulltag">全文</span>' : ''}${esc(n.title)}</div></div></a>`).join('')}</div>`;
}
function chartSVG(hist, outcomes, type, W, H, range) {
  W = W || 640; H = H || 240; const pl = 4, pr = 42, pt = 12, pb = 24;
  if (!hist || !hist.length) return '';
  const tEnd = Math.max(hist[hist.length - 1][0], Math.min(now(), hist[hist.length - 1][0] + 30 * DAY));
  const tStart = range === '1h' ? tEnd - HOUR : range === '1d' ? tEnd - DAY : range === '1w' ? tEnd - 7 * DAY : hist[0][0];
  let pts = hist.filter((x) => x[0] >= tStart); const before = hist.filter((x) => x[0] < tStart).pop();
  if (before) pts = [[tStart, ...before.slice(1)], ...pts]; if (!pts.length) pts = [hist[hist.length - 1]];
  pts = [...pts, [tEnd, ...pts[pts.length - 1].slice(1)]];
  { // 分桶 + 指数平滑，去掉噪音
    const N = 70, step = Math.max(1, (tEnd - tStart) / N), out = []; let bk = null;
    for (const x of pts) { const k = Math.floor((x[0] - tStart) / step); if (!bk || bk.k !== k) { if (bk) out.push([bk.t, ...bk.s.map((v) => v / bk.n)]); bk = { k, t: x[0], s: x.slice(1).map(Number), n: 1 }; } else { bk.s = bk.s.map((v, i) => v + Number(x[i + 1])); bk.n++; bk.t = x[0]; } }
    if (bk) out.push([bk.t, ...bk.s.map((v) => v / bk.n)]);
    const last = out[out.length - 1].slice(); for (let i = 1; i < out.length; i++) for (let j = 1; j < out[i].length; j++) out[i][j] = out[i - 1][j] + 0.3 * (out[i][j] - out[i - 1][j]);
    out[out.length - 1] = last; pts = out.length > 1 ? out : pts;
  }
  const X = (t) => pl + (W - pl - pr) * ((t - tStart) / Math.max(1, tEnd - tStart)), Y = (v) => pt + (H - pt - pb) * (1 - v);
  const two = outcomes.length === 2;
  const idx = type === 'binary' || two ? [0] : outcomes.map((v, i) => i).slice(0, 4);
  const mono = (P) => { const n = P.length; if (n < 3) return P.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(''); const dx = [], m = [], t = []; for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0] || 1e-6; m[i] = (P[i + 1][1] - P[i][1]) / dx[i]; } t[0] = m[0]; t[n - 1] = m[n - 2]; for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]); let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`; for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += `C${(P[i][0] + h).toFixed(1)} ${(P[i][1] + t[i] * h).toFixed(1)} ${(P[i + 1][0] - h).toFixed(1)} ${(P[i + 1][1] - t[i + 1] * h).toFixed(1)} ${P[i + 1][0].toFixed(1)} ${P[i + 1][1].toFixed(1)}`; } return d; };
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="概率走势图">`;
  for (const g of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(g)}" y2="${Y(g)}" stroke="var(--line)" ${g % 1 ? 'stroke-dasharray="3 4"' : ''}/><text x="${W - pr + 8}" y="${Y(g) + 4}" font-size="11" fill="var(--muted)">${g * 100}%</text>`;
  for (const i of idx) {
    const c = type === 'binary' || two ? 'var(--accent)' : COLORS[i % 8];
    const d = mono(pts.map((x) => [X(x[0]), Y(x[i + 1])]));
    if (idx.length === 1) s += `<path d="${d}V${Y(0)}H${X(pts[0][0])}Z" fill="${c}" opacity=".1"/>`;
    s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const lp = pts[pts.length - 1]; s += `<circle cx="${X(lp[0])}" cy="${Y(lp[i + 1])}" r="3.5" fill="${c}"/>`;
  }
  const z = (t) => { const d = new Date(t); return tEnd - tStart <= 2 * DAY ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : `${d.getMonth() + 1}月${d.getDate()}日`; };
  s += `<text x="${pl}" y="${H - 6}" font-size="11" fill="var(--muted)">${z(tStart)}</text><text x="${W - pr}" y="${H - 6}" font-size="11" fill="var(--muted)" text-anchor="end">${z(tEnd)}</text></svg>`;
  if (type !== 'binary' && !two) s += `<div class="legend">${idx.map((i) => `<span><span class="dot" style="background:${COLORS[i % 8]}"></span>${esc(outcomes[i])}</span>`).join('')}</div>`;
  return s;
}

/* ---------- 首页 / 分类 ---------- */
const UI = { sort: 'hot', status: 'open', q: '', hero: 0, range: 'all', tab: 'buy', sel: 0, amt: '' };
let HOME = null;
async function viewHome(app) {
  const cat = R.name === 'cat' ? (R.cat || (R.search ? '__search' : '')) : '';
  if (!cat) return viewFront(app);
  app.innerHTML = `${ME ? '' : `<div class="welcome2"><div><b>免费领取 1,000 积分</b><span>预测比特币、足球、NBA、电竞和全球热点，猜中赢积分、冲排行榜。</span></div><button class="btn" data-act="join">立即领取</button></div>`}
    <div class="prices" id="prices"></div><div id="tick"></div>
    <div class="home"><div class="home-main">${cat ? '' : '<div id="hero"></div>'}
      ${cat ? '' : '<div id="boards"></div>'}
${cat ? `      ${cat === '体育' ? '<div class="sportbar" id="sportbar"></div>' : ''}${SUBS[cat] ? `<div class="chips nchips">${SUBS[cat].map(([t], k) => `<button class="fchip ${(UI.sub || 0) === k ? 'on' : ''}" data-sub="${k}">${t}</button>`).join('')}</div>` : ''}
      <div class="sec-h"><h2>${R.sport ? esc(({ football: '足球', basketball: '篮球', nfl: '橄榄球', hockey: '冰球', baseball: '棒球', ufc: '格斗', f1: '赛车', tennis: '网球', golf: '高尔夫', cricket: '板球' })[R.sport] || '') + '预测' : R.search ? (UI.q ? '“' + esc(UI.q) + '”的搜索结果' : '全部市场') : cat ? esc(cat) + '预测' : '全部市场'}</h2><div class="row">
        <select id="status"><option value="open">进行中</option><option value="closed">待结算</option><option value="resolved">已结算</option></select>
        <select id="sort"><option value="hot">最热门</option><option value="vol">交易量最高</option><option value="new">最新上线</option><option value="end">即将截止</option></select></div></div>
      <div id="lgrid"><div class="grid">${Array.from({ length: 6 }, () => '<div class="card skel" style="height:190px"></div>').join('')}</div></div>
    </div><aside class="home-side" id="hside"></aside>` : ''}</div>`;
  if ($('#status')) { $('#status').value = UI.status; $('#sort').value = UI.sort;
  $('#status').onchange = (e) => { UI.status = e.target.value; loadGrid(); };
  $('#sort').onchange = (e) => { UI.sort = e.target.value; loadGrid(); }; }
  // 子筛选：没有进行中题目的（例如休赛期的英雄联盟）先隐藏，避免点进去是空的
  if (SUBS[cat]) SUBS[cat].forEach(([, q], k) => { if (!k) return; api('/api/markets?' + new URLSearchParams(Object.assign({ cat, status: 'open', limit: 1 }, q))).then((r) => { const b = document.querySelector(`[data-sub="${k}"]`); if (b && !r.total && (UI.sub || 0) !== k) b.style.display = 'none'; }).catch(() => {}); });
  if (cat === '体育') api('/api/sports').then((sp) => { const el = $('#sportbar'); if (!el) return; el.innerHTML = `<a href="/c/${encodeURIComponent('体育')}" data-link class="sp ${!R.sport ? 'on' : ''}"><span>🏆</span>全部</a>` + sp.map((x) => `<a href="/s/${x.key}" data-link class="sp ${R.sport === x.key ? 'on' : ''}"><span>${x.ic}</span>${esc(x.zh)}<small>${x.n || ''}</small></a>`).join(''); }).catch(() => {});
  const [home] = await Promise.all([api('/api/home'), loadGrid()]);
  HOME = home; renderPrices(home.prices); renderTicker(home.trades); renderSide(home);
  if (!cat) { renderHero(); renderBoards(); }
}
const SUBS = {
  '电竞': [['全部', {}], ['CS2', { q: 'CS2' }], ['Dota 2', { q: 'Dota 2' }], ['英雄联盟', { q: '英雄联盟' }], ['无畏契约', { q: '无畏契约' }]],
  '加密货币': [['全部', {}], ['BTC', { q: 'BTC' }], ['ETH', { q: 'ETH' }], ['SOL', { q: 'SOL' }], ['BNB', { q: 'BNB' }], ['XRP', { q: 'XRP' }], ['DOGE', { q: 'DOGE' }]]
};
async function loadGrid() {
  const g = $('#lgrid'); if (!g) return;
  const qs = new URLSearchParams({ sort: UI.sort, status: UI.status, limit: 60 }); if (R.cat) qs.set('cat', R.cat); if (UI.q) qs.set('q', UI.q);
  if (R.sport) qs.set('sport', R.sport);
  const sub = R.cat && SUBS[R.cat] && SUBS[R.cat][UI.sub || 0]; if (sub) for (const [k, v] of Object.entries(sub[1])) if (!(k === 'q' && UI.q)) qs.set(k, v);
  const L = await api('/api/markets?' + qs);
  g.innerHTML = L.items.length ? `<div class="grid">${L.items.map(card).join('')}</div>` : `<div class="card empty-state">${UI.q ? '没有找到“' + esc(UI.q) + '”相关的市场' : R.sport ? '目前是休赛期或近期没有比赛，赛季开始后会自动开盘' : '这里暂时还没有市场'}</div>`;
}
async function renderBoards() {
  const el = $('#boards'); if (!el) return;
  const B = [['体育', '⚽', '/c/' + encodeURIComponent('体育'), { cat: '体育' }], ['电竞', '🎮', '/c/' + encodeURIComponent('电竞'), { cat: '电竞' }], ['加密货币', '₿', '/c/' + encodeURIComponent('加密货币'), { cat: '加密货币' }], ['新闻预测', '📊', '/news', { group: 'news' }]];
  const res = await Promise.all(B.map(([, , , q]) => api('/api/markets?' + new URLSearchParams(Object.assign({ limit: 3, sort: 'hot' }, q))).catch(() => ({ items: [], total: 0 }))));
  const nw = await api('/api/news').catch(() => ({ items: [] }));
  el.innerHTML = B.map(([t, ic, href], k) => res[k].items.length ? `<section class="board"><div class="sec-h"><h2><span class="bic">${ic}</span>${t}<small class="muted"> ${res[k].total} 个进行中</small></h2><a class="more" href="${href}" data-link>查看全部 ›</a></div><div class="grid">${res[k].items.map(card).join('')}</div></section>` : '').join('')
    + (nw.items.length ? `<section class="board"><div class="sec-h"><h2><span class="bic">📰</span>新闻资讯</h2><a class="more" href="/news/feed" data-link>更多新闻 ›</a></div><div class="ngrid">${nw.items.filter((n) => n.img).concat(nw.items.filter((n) => !n.img)).slice(0, 6).map((n) => `<a class="card ncard" href="/n/${n.id}" data-link><div class="ncover">${n.img ? `<img src="${esc(n.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${art(n.cat, 400)}</div><div class="ncb"><div class="nmeta">${newsChip(n.cat)}<span>${esc(n.src)} · ${ago(n.t)}</span></div><div class="nct">${esc(n.title)}</div></div></a>`).join('')}</div></section>` : '');
}
function renderPrices(ps) {
  const el = $('#prices'); if (!el || !ps) return;
  el.innerHTML = ps.map((x) => `<a class="price" href="/c/${encodeURIComponent('加密货币')}" data-link data-sym="${x.sym}">${logo(COINIMG(x.sym), 20)}<span class="sym">${x.sym}</span><b>$${fmtPrice(x.price)}</b><span class="${x.chg >= 0 ? 'up' : 'down'}">${x.chg >= 0 ? '+' : ''}${x.chg}%</span></a>`).join('');
}
function renderTicker(tr) {
  const el = $('#tick'); if (!el || !tr || !tr.length) return;
  el.innerHTML = `<div class="ticker"><span class="live">● 实时成交</span><div class="ticker-track">${tr.map((t) => `<span class="it"><b>${esc(t.name)}</b> <span class="${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? '买入' : '卖出'}「${esc(t.outcome)}」${fmt(t.amt)}</span> <span class="muted">· ${esc(t.title.slice(0, 20))}${t.title.length > 20 ? '…' : ''}</span></span>`).join('')}</div></div>`;
}
function renderSide(h) {
  const el = $('#hside'); if (!el) return;
  const item = (m, right) => `<a class="si" href="${mUrl(m)}" data-link>${thumb(m, 36)}<div class="t">${esc(m.title)}</div><div>${right}</div></a>`;
  el.innerHTML = `<div class="card pad side-list"><h3>📈 24小时涨跌榜</h3>${h.movers.map((m) => item(m, `<b class="num">${pct(m.p[m.lead])}</b><small class="${m.chg >= 0 ? 'up' : 'down'}">${m.chg >= 0 ? '▲' : '▼'}${(Math.abs(m.chg) * 100).toFixed(1)}%</small>`)).join('') || '<div class="muted small">暂无</div>'}</div>
    <div class="card pad side-list"><h3>⏰ 即将截止</h3>${h.closing.map((m) => item(m, `<b class="num">${pct(m.p[m.lead])}</b><small class="muted">${left(m.closeAt)}</small>`)).join('')}</div>
    <div class="card pad side-list"><h3>✨ 新上线</h3>${h.fresh.map((m) => item(m, `<small class="muted">${ago(m.createdAt)}</small>`)).join('')}</div>`;
}
function renderHero() {
  const el = $('#hero'); if (!el || !HOME || !HOME.hero.length) return;
  const n = HOME.hero.length, m = HOME.hero[UI.hero % n], p = m.p, i = m.lead;
  const open = m.status === 'open';
  el.innerHTML = `<a class="card hero" href="${mUrl(m)}" data-link>
    <div class="hero-l"><div class="chips"><span class="chip">${esc(m.cat)}</span><span class="chip" style="background:var(--no-bg);color:var(--no)">● 交易火热</span>${liveBadge(m)}</div>
      <h2>${esc(m.title)}</h2>
      ${m.type === 'binary' ? `<div class="bigprob" style="margin:0"><b class="num" style="color:var(--accent)">${pct(p[0])}</b><span class="muted">“是”的概率</span><span class="small ${m.chg >= 0 ? 'up' : 'down'}">${m.chg >= 0 ? '▲' : '▼'} ${(Math.abs(m.chg) * 100).toFixed(1)}%</span></div>
        ${open ? `<div class="yn"><button class="by" data-buy="${m.id}:0">买 是 ${cents(p[0])}</button><button class="bn" data-buy="${m.id}:1">买 否 ${cents(p[1])}</button></div>` : ''}`
      : `<div>${p.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([v, k]) => `<div class="orow" style="padding:4px 0"><span><span class="dot" style="background:${COLORS[k % 8]}"></span>${esc(m.outcomes[k])}</span><b class="num">${pct(v)}</b></div>`).join('')}</div>`}
      <div class="stats-row"><div>24小时成交<b class="num">${fmt(m.vol24)}</b></div><div>总成交<b class="num">${fmt(m.volume)}</b></div><div>持有人<b class="num">${m.holders}</b></div><div>截止<b>${left(m.closeAt)}</b></div></div>
      ${n > 1 ? `<div class="hero-dots">${Array.from({ length: n }, (_, k) => `<button data-hero="${k}" class="${k === UI.hero % n ? 'on' : ''}" aria-label="第 ${k + 1} 个"></button>`).join('')}</div>` : ''}
    </div>
    <div class="hero-r"><div class="chart">${chartSVG(m.hist, m.outcomes, m.type, 520, 200, 'all')}</div></div></a>`;
}

/* ---------- 市场详情 ---------- */
let CUR = null, curLoadT = 0;
/* ---------- 实时价格图（加密货币题目） ---------- */
const PC = { el: null, m: null, tf: '1h', type: 'line', data: [], view: null, raf: 0, hover: null, anim: null, timer: 0 };
function pcCountdown(t) { const s = Math.max(0, Math.floor((t - now()) / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60, z = (x) => String(x).padStart(2, '0'); return (d ? d + '天 ' : '') + z(h) + ':' + z(mi) + ':' + z(se); }
function pcHTML(m) {
  const meta = m.meta || {}, sym = meta.sym || m.sym;
  return `<div class="pcx" id="pc">
    <div class="pc-top">
      <div class="pc-coin"><img src="${COINIMG(sym)}" alt="" onerror="this.remove()"><div><div class="pc-sym">${esc(sym)} / USDT <span class="pc-live"><i></i>实时</span></div><div class="pc-price num" id="pc-price">—</div></div></div>
      <div class="pc-kpis">${meta.strike ? `<div class="kpi"><span>目标价</span><b class="num">$${fmtPrice(meta.strike)}</b></div><div class="kpi" id="pc-gap"><span>距离目标</span><b class="num">—</b></div>` : ''}<div class="kpi"><span>本区间涨跌</span><b class="num" id="pc-chg">—</b></div><div class="kpi"><span>距截止</span><b class="num" id="pc-cd">${pcCountdown(m.closeAt)}</b></div></div>
    </div>
    <div class="pc-bar"><div class="seg sm">${[['live', '实时'], ['1h', '1小时'], ['1d', '1天'], ['1w', '1周']].map(([k, t]) => `<button data-pctf="${k}" class="${PC.tf === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="seg sm">${[['line', '〰 走势'], ['candle', '▮ K线']].map(([k, t]) => `<button data-pctype="${k}" class="${PC.type === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="pc-wrap"><canvas id="pc-cv"></canvas><div class="pc-dot" id="pc-dot"></div><div class="pc-tip" id="pc-tip"></div></div>
  </div>`;
}
async function pcLoad() {
  const m = PC.m; if (!m) return;
  const sym = (m.meta && m.meta.sym) || m.sym;
  try { PC.data = await api(`/api/klines?sym=${sym}&tf=${PC.tf}`); } catch (e) { PC.data = []; }
  if (PC.tf === 'live' && PC.data.length < 3 && m.live && m.live.price) PC.data = [[now() - 4000, m.live.price, m.live.price, m.live.price, m.live.price], [now(), m.live.price, m.live.price, m.live.price, m.live.price]];
  PC.view = null; pcDraw();
}
function pcPush(price, t) {
  if (!PC.m || !document.getElementById('pc-cv')) return;
  const d = PC.data, last = d[d.length - 1];
  if (PC.tf === 'live') { if (!last || t > last[0]) d.push([t, price, price, price, price]); while (d.length && now() - d[0][0] > 15 * 60e3) d.shift(); }
  else if (last) { last[4] = price; last[2] = Math.max(last[2], price); last[3] = Math.min(last[3], price); }
  // 价格平滑过渡
  const from = PC.anim ? PC.anim.cur : (last ? last[4] : price);
  PC.anim = { from, to: price, start: performance.now(), cur: from };
  if (!PC.raf) PC.raf = requestAnimationFrame(pcTick);
}
function pcTick(ts) {
  PC.raf = 0;
  if (PC.anim) { const k = Math.min(1, (ts - PC.anim.start) / 600), e = 1 - Math.pow(1 - k, 3); PC.anim.cur = PC.anim.from + (PC.anim.to - PC.anim.from) * e; if (k < 1) PC.raf = requestAnimationFrame(pcTick); }
  pcDraw();
}
function pcDraw() {
  const cv = document.getElementById('pc-cv'); if (!cv || !PC.m) return;
  const m = PC.m, meta = m.meta || {}, dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
  if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const d = PC.data.slice(); if (!d.length) { g.fillStyle = '#94a3b8'; g.font = '13px system-ui'; g.fillText('行情加载中…', W / 2 - 40, H / 2); return; }
  const live = PC.anim ? PC.anim.cur : d[d.length - 1][4];
  if (PC.tf === 'live') d[d.length - 1] = [d[d.length - 1][0], live, live, live, live];
  const css = getComputedStyle(document.body), cText = css.getPropertyValue('--text').trim() || '#0f172a', cMuted = css.getPropertyValue('--muted').trim() || '#64748b', cLine = css.getPropertyValue('--line').trim() || '#e5e7eb';
  const padL = 8, padR = 100, padT = 16, padB = 26, cw = W - padL - padR, ch = H - padT - padB;
  let lo = Math.min(...d.map((x) => x[3])), hi = Math.max(...d.map((x) => x[2]));
  const refs = []; if (meta.strike) refs.push(meta.strike); if (meta.edges) for (const e of meta.edges) refs.push(e);
  const near = { live: 0.004, '1h': 0.012, '1d': 0.04, '1w': 0.1 }[PC.tf] || 0.05;
  for (const r of refs) if (Math.abs(r / ((lo + hi) / 2) - 1) < near) { lo = Math.min(lo, r); hi = Math.max(hi, r); }
  const span = (hi - lo) || hi * 0.001; lo -= span * 0.12; hi += span * 0.12;
  const t0 = d[0][0], t1 = Math.max(d[d.length - 1][0], t0 + 1);
  const X = (t) => padL + cw * (t - t0) / (t1 - t0), Y = (v) => padT + ch * (1 - (v - lo) / (hi - lo));
  // 网格与价格刻度
  g.font = '11px ui-sans-serif,system-ui'; g.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4, y = Y(v); g.strokeStyle = cLine; g.globalAlpha = 0.7; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + cw, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.fillStyle = cMuted; g.fillText('$' + fmtPrice(v), padL + cw + 8, y); }
  // 时间刻度
  g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  const tf = (t) => { const x = new Date(t); return PC.tf === '1w' ? `${x.getMonth() + 1}/${x.getDate()}` : PC.tf === 'live' ? x.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : x.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }); };
  for (let i = 0; i <= 4; i++) { const t = t0 + (t1 - t0) * i / 4; g.fillStyle = cMuted; g.fillText(tf(t), Math.min(padL + cw - 30, Math.max(padL + 30, X(t))), H - 7); }
  g.textAlign = 'left';
  // 区间题：各价格区间的分隔线
  if (meta.edges) for (const e of meta.edges) { if (e < lo || e > hi) continue; g.strokeStyle = '#a78bfa'; g.globalAlpha = 0.55; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(padL, Y(e)); g.lineTo(padL + cw, Y(e)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  const above = meta.strike ? live >= meta.strike : d[d.length - 1][4] >= d[0][1];
  const col = above ? '#16a34a' : '#dc2626';
  if (PC.type === 'candle' && PC.tf !== 'live') {
    const bw = Math.max(1.5, Math.min(10, cw / d.length * 0.65));
    for (const k of d) { const x = X(k[0]), up = k[4] >= k[1]; g.strokeStyle = g.fillStyle = up ? '#16a34a' : '#dc2626'; g.beginPath(); g.moveTo(x, Y(k[2])); g.lineTo(x, Y(k[3])); g.stroke(); const y1 = Y(Math.max(k[1], k[4])), y2 = Y(Math.min(k[1], k[4])); g.fillRect(x - bw / 2, y1, bw, Math.max(1, y2 - y1)); }
  } else {
    // 平滑曲线 + 渐变填充（高于目标绿色，低于目标红色）
    const pts = d.map((k) => [X(k[0]), Y(k[4])]);
    const path = () => { g.beginPath(); monoPath(g, pts); };
    const grad = g.createLinearGradient(0, padT, 0, padT + ch); grad.addColorStop(0, above ? 'rgba(22,163,74,.22)' : 'rgba(220,38,38,.20)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    path(); g.lineTo(pts[pts.length - 1][0], padT + ch); g.lineTo(pts[0][0], padT + ch); g.closePath(); g.fillStyle = grad; g.fill();
    path(); g.strokeStyle = col; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 1;
  }
  // 目标价线
  const pill = (y, text, bg, fg) => { g.font = '600 11px ui-sans-serif,system-ui'; const w = g.measureText(text).width + 14; const x = Math.min(padL + cw + 4, W - w - 4); g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(x, y - 10, w, 20, 10) : g.rect(x, y - 10, w, 20); g.fill(); g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, x + 7, y); };
  if (meta.strike && (meta.strike < lo || meta.strike > hi)) { const up = meta.strike > hi, gp = (meta.strike / live - 1) * 100; pill(up ? padT + 10 : padT + ch - 10, (up ? '↑ ' : '↓ ') + T('目标') + ' $' + fmtPrice(meta.strike) + ` (${gp >= 0 ? '+' : ''}${gp.toFixed(2)}%)`, cText, '#fff'); }
  if (meta.strike && meta.strike >= lo && meta.strike <= hi) { const y = Y(meta.strike); g.strokeStyle = cText; g.globalAlpha = 0.55; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + cw, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; pill(y, T('目标') + ' $' + fmtPrice(meta.strike), cText, '#fff'); }
  // 最新价标签 + 跳动的点
  const ly = Y(live), lx = X(d[d.length - 1][0]);
  g.strokeStyle = col; g.globalAlpha = 0.35; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(lx, ly); g.lineTo(padL + cw, ly); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  if (!(meta.strike && Math.abs(Y(meta.strike) - ly) < 20)) pill(ly, '$' + fmtPrice(live), col, '#fff'); else pill(ly + (ly > Y(meta.strike) ? 20 : -20), '$' + fmtPrice(live), col, '#fff');
  const dot = document.getElementById('pc-dot'); if (dot) { dot.style.left = lx + 'px'; dot.style.top = ly + 'px'; dot.style.setProperty('--c', col); }
  // 鼠标十字线
  if (PC.hover != null) {
    const hx = PC.hover; let k = d[0]; for (const x of d) if (Math.abs(X(x[0]) - hx) < Math.abs(X(k[0]) - hx)) k = x;
    const x = X(k[0]), y = Y(k[4]);
    g.strokeStyle = cMuted; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ch); g.moveTo(padL, y); g.lineTo(padL + cw, y); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = col; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    const tip = document.getElementById('pc-tip'); if (tip) { tip.style.display = 'block'; tip.style.left = Math.min(W - 170, Math.max(4, x + 12)) + 'px'; tip.style.top = Math.max(4, y - 60) + 'px'; tip.innerHTML = `<b>$${fmtPrice(k[4])}</b>${PC.type === 'candle' && PC.tf !== 'live' ? `<span>${T('开')} ${fmtPrice(k[1])} · ${T('高')} ${fmtPrice(k[2])} · ${T('低')} ${fmtPrice(k[3])}</span>` : ''}<span>${new Date(k[0]).toLocaleString(LOCALE, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: PC.tf === 'live' ? '2-digit' : undefined })}</span>`; }
  } else { const tip = document.getElementById('pc-tip'); if (tip) tip.style.display = 'none'; }
  // 顶部数字
  const pe = document.getElementById('pc-price'); if (pe) { pe.textContent = '$' + fmtPrice(live); pe.style.color = col; }
  const ce = document.getElementById('pc-chg'); if (ce) { const c = (live / d[0][1] - 1) * 100; ce.textContent = (c >= 0 ? '+' : '') + c.toFixed(2) + '%'; ce.className = 'num ' + (c >= 0 ? 'up' : 'down'); }
  const ge = document.querySelector('#pc-gap b'); if (ge && meta.strike) { const gp = (live / meta.strike - 1) * 100; ge.textContent = (gp >= 0 ? '+' : '') + gp.toFixed(2) + '%'; ge.className = 'num ' + (gp >= 0 ? 'up' : 'down'); }
}
function pcMount(m) {
  PC.m = m; const host = document.getElementById('mv-pc'); if (!host) return;
  host.innerHTML = pcHTML(m);
  const cv = document.getElementById('pc-cv');
  const mv = (e) => { const r = cv.getBoundingClientRect(); const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; PC.hover = cx; pcDraw(); };
  cv.addEventListener('mousemove', mv); cv.addEventListener('touchmove', mv, { passive: true });
  cv.addEventListener('mouseleave', () => { PC.hover = null; pcDraw(); }); cv.addEventListener('touchend', () => { PC.hover = null; pcDraw(); });
  clearInterval(PC.timer); PC.timer = setInterval(() => { const c = document.getElementById('pc-cd'); if (!c) { clearInterval(PC.timer); return; } c.textContent = pcCountdown(PC.m.closeAt); }, 1000);
  pcLoad();
}
window.addEventListener('resize', () => { if (document.getElementById('pc-cv')) pcDraw(); });
/* ---------- 单调三次曲线（平滑但不会冲过数据点） ---------- */
function monoPath(g, pts, move = true) {
  const n = pts.length; if (!n) return;
  if (move) g.moveTo(pts[0][0], pts[0][1]); if (n < 3) { for (let i = 1; i < n; i++) g.lineTo(pts[i][0], pts[i][1]); return; }
  const dx = [], dy = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || 1e-6; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dy[i] / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; g.bezierCurveTo(pts[i][0] + h, pts[i][1] + t[i] * h, pts[i + 1][0] - h, pts[i + 1][1] - t[i + 1] * h, pts[i + 1][0], pts[i + 1][1]); }
}
/* ---------- 概率走势图（canvas，平滑曲线 + 悬停查看） ---------- */
const QC = { hover: null, m: null };
function qcSeries(m) {
  let h = (m.hist || []).slice(); if (!h.length) return [];
  const tEnd = Math.max(h[h.length - 1][0], now());
  const t0 = UI.range === '1h' ? tEnd - HOUR : UI.range === '1d' ? tEnd - DAY : UI.range === '1w' ? tEnd - 7 * DAY : h[0][0];
  const before = h.filter((x) => x[0] < t0).pop(); h = h.filter((x) => x[0] >= t0); if (before) h.unshift([t0, ...before.slice(1)]);
  h.push([tEnd, ...m.p]);
  // 按时间分桶取平均，去掉噪音，最多 160 个点
  const N = 160, step = Math.max(1, (tEnd - h[0][0]) / N), out = [];
  let b = null;
  for (const x of h) { const k = Math.floor((x[0] - h[0][0]) / step); if (!b || b.k !== k) { if (b) out.push([b.t, ...b.s.map((v) => v / b.n)]); b = { k, t: x[0], s: x.slice(1).map(Number), n: 1 }; } else { b.s = b.s.map((v, i) => v + Number(x[i + 1])); b.n++; b.t = x[0]; } }
  if (b) out.push([b.t, ...b.s.map((v) => v / b.n)]);
  // 指数平滑去掉早期机器人留下的噪音（最后一点保持真实当前值）
  const a = 0.3;
  for (let i = 1; i < out.length; i++) for (let j = 1; j < out[i].length; j++) out[i][j] = out[i - 1][j] + a * (out[i][j] - out[i - 1][j]);
  out[out.length - 1] = [tEnd, ...m.p];
  return out;
}
function qcDraw() {
  const cv = document.getElementById('qc-cv'), m = QC.m; if (!cv || !m) return;
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
  if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const d = qcSeries(m); if (d.length < 2) return;
  const css = getComputedStyle(document.body), cMuted = css.getPropertyValue('--muted').trim() || '#64748b', cLine = css.getPropertyValue('--line').trim() || '#e5e7eb';
  const padL = 6, padR = 64, padT = 14, padB = 24, cw = W - padL - padR, ch = H - padT - padB;
  const t0 = d[0][0], t1 = d[d.length - 1][0], X = (t) => padL + cw * (t - t0) / Math.max(1, t1 - t0), Y = (v) => padT + ch * (1 - v);
  g.font = '11px ui-sans-serif,system-ui'; g.textBaseline = 'middle';
  for (const v of [0, 0.25, 0.5, 0.75, 1]) { g.strokeStyle = cLine; g.globalAlpha = v === 0.5 ? 0.9 : 0.5; g.setLineDash(v % 1 ? [2, 4] : []); g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(padL + cw, Y(v)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const tl = (t) => { const x = new Date(t); return t1 - t0 > 2 * DAY ? `${x.getMonth() + 1}/${x.getDate()}` : x.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }); };
  for (let i = 0; i <= 4; i++) { const t = t0 + (t1 - t0) * i / 4; g.fillStyle = cMuted; g.fillText(tl(t), Math.min(padL + cw - 24, Math.max(padL + 24, X(t))), H - 6); }
  g.textAlign = 'left';
  const binary = m.type === 'binary', two = m.outcomes.length === 2;
  // 两个选项时两条线互为镜像，只画一条更清爽；多选项最多画 3 条
  const idx = binary || two ? [0] : m.p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
  const color = (i) => binary || two ? '#2f6bff' : COLORS[i % 8];
  const labels = [];
  for (const i of idx) {
    const pts = d.map((x) => [X(x[0]), Y(x[i + 1])]);
    const path = () => { g.beginPath(); monoPath(g, pts); };
    if (idx.length === 1) { const gr = g.createLinearGradient(0, padT, 0, padT + ch); gr.addColorStop(0, 'rgba(47,107,255,.22)'); gr.addColorStop(1, 'rgba(47,107,255,0)'); path(); g.lineTo(pts[pts.length - 1][0], padT + ch); g.lineTo(pts[0][0], padT + ch); g.closePath(); g.fillStyle = gr; g.fill(); }
    path(); g.strokeStyle = color(i); g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 1;
    const lp = pts[pts.length - 1]; g.fillStyle = color(i); g.beginPath(); g.arc(lp[0], lp[1], 3.5, 0, 7); g.fill();
    labels.push([lp[1], i]);
  }
  // 右侧标签（避免重叠）
  labels.sort((a, b) => a[0] - b[0]); let lastY = -99;
  g.font = '600 11px ui-sans-serif,system-ui';
  const pys = [];
  for (const [y0, i] of labels) { const y = Math.max(y0, lastY + 20); lastY = y; pys.push(y); const txt = Math.round(m.p[i] * 100) + '%'; const w = g.measureText(txt).width + 12; g.fillStyle = color(i); g.beginPath(); g.roundRect ? g.roundRect(padL + cw + 4, y - 9, w, 18, 9) : g.rect(padL + cw + 4, y - 9, w, 18); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(txt, padL + cw + 10, y); }
  g.font = '11px ui-sans-serif,system-ui'; g.fillStyle = cMuted; g.textBaseline = 'middle';
  for (const v of [0, 0.25, 0.5, 0.75, 1]) if (pys.every((py) => Math.abs(py - Y(v)) > 14)) g.fillText(v * 100 + '%', padL + cw + 34, Y(v));
  // 悬停
  const tip = document.getElementById('qc-tip');
  if (QC.hover != null && tip) {
    let k = d[0]; for (const x of d) if (Math.abs(X(x[0]) - QC.hover) < Math.abs(X(k[0]) - QC.hover)) k = x;
    const x = X(k[0]); g.strokeStyle = cMuted; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ch); g.stroke(); g.globalAlpha = 1;
    for (const i of idx) { g.fillStyle = color(i); g.beginPath(); g.arc(x, Y(k[i + 1]), 4, 0, 7); g.fill(); }
    tip.style.display = 'block'; tip.style.left = Math.min(W - 190, Math.max(4, x + 12)) + 'px'; tip.style.top = '8px';
    tip.innerHTML = `<span>${new Date(k[0]).toLocaleString(LOCALE, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>` + (two ? [0, 1] : idx).map((i) => `<div class="qr"><i style="background:${two && i ? '#cbd5e1' : color(i)}"></i>${esc(binary ? T('是') : m.outcomes[i])}<b>${Math.round(k[i + 1] * 100)}%</b></div>`).join('');
  } else if (tip) tip.style.display = 'none';
}
function qcMount(m) {
  QC.m = m; const host = document.getElementById('mv-chart'); if (!host) return;
  if (!document.getElementById('qc-cv')) {
    host.innerHTML = `${m.type === 'binary' ? '' : m.outcomes.length === 2 ? `<div class="legend"><span><span class="dot" style="background:#2f6bff"></span>${esc(m.outcomes[0])} ${T('的概率')}</span></div>` : m.type !== 'binary' ? `<div class="legend">${m.p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, i]) => `<span><span class="dot" style="background:${COLORS[i % 8]}"></span>${esc(m.outcomes[i])}</span>`).join('')}</div>` : ''}<div class="qc-wrap"><canvas id="qc-cv"></canvas><div class="pc-tip qc-tip" id="qc-tip"></div></div>`;
    const cv = document.getElementById('qc-cv');
    const mv = (e) => { const r = cv.getBoundingClientRect(); QC.hover = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; qcDraw(); };
    cv.addEventListener('mousemove', mv); cv.addEventListener('touchmove', mv, { passive: true });
    cv.addEventListener('mouseleave', () => { QC.hover = null; qcDraw(); }); cv.addEventListener('touchend', () => { QC.hover = null; qcDraw(); });
  }
  qcDraw();
}
window.addEventListener('resize', () => { if (document.getElementById('qc-cv')) qcDraw(); });
async function viewMarket(app) {
  if (!(INIT.market && INIT.market.id === R.id && !CUR)) app.innerHTML = '<div class="card pad"><div class="skel" style="height:28px;width:60%"></div><div class="skel" style="height:240px;margin-top:16px"></div></div>';
  const m = await api('/api/market/' + R.id);
  if (!CUR || CUR.id !== m.id) { UI.sel = m.type === 'binary' ? 0 : m.lead; UI.tab = 'buy'; UI.amt = ''; UI.range = 'all'; const q = new URLSearchParams(location.search); if (q.has('o')) UI.sel = Math.min(+q.get('o') || 0, m.outcomes.length - 1); }
  CUR = m;
  app.innerHTML = `<nav class="back small"><a href="/" data-link>首页</a> › <a href="/c/${encodeURIComponent(m.cat)}" data-link>${esc(m.cat)}</a></nav>
  <div class="mgrid"><div class="mleft">
    <div class="card pad c-main">
      <div class="row" style="justify-content:space-between"><div class="chips">${statusChip(m)}${liveBadge(m)}</div><button class="act sm" data-act="share">🔗 分享</button></div>
      <div class="mc-head" style="margin-top:10px">${thumb(m, 56)}<h1 style="margin:0">${esc(m.title)}</h1></div>
      ${m.desc ? `<p class="muted" style="margin:10px 0 0">${esc(m.desc)}</p>` : ''}
      ${m.logos ? matchBanner(m) : ''}${m.auto === 'crypto' ? '<div id="mv-pc"></div>' : ''}<div id="mv-live"></div><div id="mv-head"></div><div class="dstats" id="mv-dstats"></div>
      <div class="ranges" style="margin-top:12px">${[['1h', '1小时'], ['1d', '1天'], ['1w', '1周'], ['all', '全部']].map(([k, t]) => `<button data-range="${k}" class="${UI.range === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="chart" id="mv-chart"></div>
    </div>
    <div class="card pad c-rest"><h3>订单簿 · <span id="mv-bookname"></span></h3><div id="mv-book" class="book"></div>
      <div class="small muted" style="margin-top:10px">由自动做市商（LMSR）报价，任何时候都能成交。深度表示把价格推到该档位需要成交的份额。</div></div>
    <div class="card pad c-rest rules"><h3>规则与结算</h3><p>${esc(m.rules)}</p>
      <div class="kv"><span>结算来源</span><span>${esc(m.source)}</span><span>交易截止</span><span>${dstr(m.closeAt)}</span><span>上线时间</span><span>${dstr(m.createdAt)}</span><span>派彩</span><span>猜中的每 1 份得 1 积分，猜错归零</span></div>
      ${m.status === 'resolved' ? `<div class="res-banner">已结算：${m.winner === -1 ? '取消，按成本退款' : esc(m.outcomes[m.winner])}${m.resolveNote ? ' · ' + esc(m.resolveNote) : ''}</div>` : ''}</div>
    ${m.news && m.news.length ? `<div class="card pad c-rest"><h3>相关新闻</h3><div class="tl">${m.news.map((n) => `<div class="ti"><a href="${esc(n.link)}" target="_blank" rel="nofollow noopener">${esc(n.title)}</a><small>${ago(n.t)} · ${esc(n.src)}</small></div>`).join('')}</div></div>` : ''}
    <div class="card pad c-rest"><h3>持有人排行</h3><div id="mv-holders" class="holders"></div></div>
    <div class="card pad c-rest"><h3>讨论 <span class="muted small">${m.comments.length}</span></h3>
      <div class="cform"><input id="cin" maxlength="300" placeholder="说说你的看法…"><button class="btn" data-act="comment">发布</button></div><div id="mv-comments"></div></div>
    <div class="card pad c-rest"><h3>最近成交</h3><div id="mv-feed" class="feed"></div></div>
    ${m.related && m.related.length ? `<div class="c-rest"><div class="sec-h"><h2>相关预测</h2></div><div class="grid">${m.related.map(card).join('')}</div></div>` : ''}
  </div>
  <div class="mright"><div class="card pad trade" id="mv-trade"></div><div id="mv-side"></div><div id="ad-side" class="ad-slot"></div></div></div>`;
  $('#mv-trade').innerHTML = tradeHTML();
  liveMarket();
}
function matchBanner(m) {
  const L = m.outcomes, A = L[0].replace(/ 胜$/, ''), B = L[L.length - 1].replace(/ 胜$/, '');
  return `<div class="match"><div class="tm">${logo(m.logos[0], 56) || `<span class="tph">${esc(A.slice(0, 1))}</span>`}<b>${esc(A)}</b></div>
    <div class="mid">${m.live && m.live.score ? `<div class="sc">${esc(m.live.score)}</div><small>${esc(m.live.status)}</small>` : `<div class="vsb">VS</div><small>${dstr(m.closeAt)}</small>`}</div>
    <div class="tm">${logo(m.logos[1], 56) || `<span class="tph">${esc(B.slice(0, 1))}</span>`}<b>${esc(B)}</b></div></div>`;
}
function liveMarket() {
  const m = CUR; if (!m || !$('#mv-head')) return;
  const p = m.p;
  if (m.type === 'binary') {
    $('#mv-head').innerHTML = `<div class="bigprob"><b class="num" style="color:var(--accent)">${pct(p[0])}</b><span class="muted">“是”的概率</span><span class="small ${m.chg >= 0 ? 'up' : 'down'}">${m.chg >= 0 ? '▲' : '▼'} ${(Math.abs(m.chg) * 100).toFixed(1)}% 24小时</span></div>`;
  } else {
    const open = m.status === 'open' && m.closeAt > now();
    $('#mv-head').innerHTML = `<div class="outs">${m.outcomes.map((o, i) => `<div class="out"><span class="dot" style="background:${COLORS[i % 8]}"></span>
      <div class="nm">${m.logos ? logo(i === 0 ? m.logos[0] : i === m.outcomes.length - 1 ? m.logos[1] : '', 18) : ''}${esc(o)}<div class="bar" style="margin-top:5px;background:var(--bg)"><div style="width:${p[i] * 100}%;background:${COLORS[i % 8]}"></div></div></div>
      <span class="pc num">${pct(p[i])}</span>${open ? `<button data-side="${i}" class="${UI.sel === i ? 'on' : ''}">${cents(p[i])}</button>` : ''}</div>`).join('')}</div>`;
  }
  const L = m.live, meta = m.meta || {};
  if (m.auto === 'crypto' && document.getElementById('mv-pc') && !document.getElementById('pc')) pcMount(m); else if (m.auto === 'crypto') PC.m = m;
  $('#mv-live').innerHTML = m.auto === 'crypto' ? '' : false && L ? `<div class="livebox"><div><span class="small muted">${esc(meta.sym || '')} 现价</span><div class="big">$${fmtPrice(L.price)}</div></div>${meta.strike ? `<div><span class="small muted">目标价</span><div class="big">$${fmtPrice(meta.strike)}</div></div><div><span class="small muted">差距</span><div class="big ${L.price >= meta.strike ? 'up' : 'down'}">${L.price >= meta.strike ? '+' : ''}${((L.price / meta.strike - 1) * 100).toFixed(2)}%</div></div>` : ''}<div><span class="small muted">24小时</span><div class="big ${L.chg >= 0 ? 'up' : 'down'}">${L.chg >= 0 ? '+' : ''}${L.chg}%</div></div></div>`
    : L && L.score ? `<div class="livebox"><div><span class="small muted">${esc(L.status)}</span><div class="big">${esc(L.score)}</div></div></div>` : '';
  $('#mv-dstats').innerHTML = `<div><span>24小时成交</span><b class="num">${fmt(m.vol24)}</b></div><div><span>总成交</span><b class="num">${fmt(m.volume)}</b></div><div><span>持有人</span><b class="num">${m.holders}</b></div><div><span>${m.status === 'open' ? '距离截止' : '状态'}</span><b>${m.status === 'open' ? left(m.closeAt).replace('剩 ', '') : m.status === 'resolved' ? '已结算' : '等待结算'}</b></div>`;
  if (m.auto !== 'crypto') qcMount(m); else $('#mv-chart').innerHTML = (m.auto === 'crypto' ? `<div class="pc-sub">${m.type === 'binary' ? '“是”的概率走势' : '各选项概率走势'}</div>` : '') + chartSVG(m.hist, m.outcomes, m.type, Math.max(300, Math.min(900, $('#mv-chart').clientWidth || 640)), m.auto === 'crypto' ? 150 : $('#mv-chart').clientWidth < 500 ? 200 : 240, UI.range);
  $('#mv-bookname').textContent = m.outcomes[UI.sel];
  $('#mv-book').innerHTML = bookHTML(m, UI.sel);
  $('#mv-holders').innerHTML = (m.type === 'binary' ? [0, 1] : m.outcomes.map((_, k) => k).sort((a, b) => p[b] - p[a]).slice(0, 2)).map((k) => `<div><h4 style="color:${m.type === 'binary' ? (k ? 'var(--no)' : 'var(--yes)') : COLORS[k % 8]}">${esc(m.outcomes[k])}</h4>${(m.holdersTop[k] || []).map((h) => `<div class="hr"><span>${esc(h.name)}</span><span class="num">${fmt(h.sh)} 份</span></div>`).join('') || '<div class="muted small">暂无</div>'}</div>`).join('');
  $('#mv-comments').innerHTML = m.comments.map((c) => `<div class="cmt"><div class="who">${avatar(c.name, 22)} ${esc(c.name)}<span class="muted">${ago(c.t)}</span></div><div>${esc(c.text)}</div></div>`).join('') || '<div class="muted small">还没有讨论，来说第一句吧</div>';
  $('#mv-feed').innerHTML = m.trades.slice(0, 15).map((t) => `<div class="fi"><span><b>${esc(t.name)}</b> <span class="${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? '买入' : '卖出'}「${esc(t.outcome)}」${fmt(t.amt)} 积分</span></span><span class="muted small">${ago(t.t)}</span></div>`).join('') || '<div class="muted small">暂无成交</div>';
  $('#mv-side').innerHTML = sideHTML();
  $$('.tp').forEach((e) => (e.textContent = cents(p[+e.dataset.k])));
  updatePreview();
}
function bookHTML(m, i) {
  const p = m.p[i], b = m.b, asks = [], bids = [];
  for (let c = Math.floor(p * 100) + 1; c <= 99 && asks.length < 5; c++) { const L = c / 100; asks.push([L, b * Math.log(L * (1 - p) / ((1 - L) * p)), b * Math.log((1 - p) / (1 - L))]); }
  for (let c = Math.ceil(p * 100) - 1; c >= 1 && bids.length < 5; c--) { const L = c / 100; const sh = b * Math.log(p * (1 - L) / (L * (1 - p))); bids.push([L, sh, proceedsFor(m, i, sh)]); }
  const mx = Math.max(1, ...asks.map((a) => a[1]), ...bids.map((a) => a[1]));
  const row = (cls, x) => `<div class="br ${cls}"><i style="width:${Math.max(3, x[1] / mx * 100)}%"></i><span class="num">${cents(x[0])}</span><span class="num r">${fmt(x[1])} 份</span><span class="num r muted">${fmt(x[2])} 积分</span></div>`;
  return `<div class="bh"><span>价格</span><span class="r">到这个价位需要成交</span><span class="r">约合</span></div>${asks.slice().reverse().map((x) => row('ask', x)).join('')}
    <div class="mid"><span>当前价 <b class="num" style="color:var(--text)">${cents(p)}</b></span><span>卖盘 ↑ / 买盘 ↓</span></div>${bids.map((x) => row('bid', x)).join('')}`;
}
function myPos(mid) { return ME ? ME.positions.filter((x) => x.mid === mid) : []; }
function tradeHTML() {
  const m = CUR, i = UI.sel, p = m.p;
  if (!(m.status === 'open' && m.closeAt > now())) return `<h3>交易</h3><div class="muted">${m.status === 'resolved' ? '市场已结算为「' + (m.winner === -1 ? '取消' : esc(m.outcomes[m.winner])) + '」' : '交易已截止，等待结算'}</div>`;
  const held = (myPos(m.id).find((x) => x.i === i) || {}).sh || 0;
  let h = `<div class="tabs"><button data-tab="buy" class="${UI.tab === 'buy' ? 'on' : ''}">买入</button><button data-tab="sell" class="${UI.tab === 'sell' ? 'on' : ''}">卖出</button></div>`;
  if (m.type === 'binary') h += `<div class="yn">${[0, 1].map((k) => `<button data-side="${k}" class="${k ? 'bn' : 'by'} ${i === k ? 'on' : ''}">${k ? '否' : '是'} <span class="tp" data-k="${k}">${cents(p[k])}</span></button>`).join('')}</div>`;
  else h += `<label class="lbl" style="margin-top:0">选择结果</label><select id="tsel">${m.outcomes.map((o, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>${esc(o)}（${cents(p[k])}）</option>`).join('')}</select>`;
  if (UI.tab === 'buy') h += `<label class="lbl">金额（积分）</label><input id="tamt" type="number" inputmode="decimal" min="1" placeholder="0" value="${UI.amt}"><div class="quick">${[10, 50, 100].map((v) => `<button data-quick="${v}">+${v}</button>`).join('')}<button data-quick="max">最大</button></div>`;
  else h += `<label class="lbl">卖出份额（持有 ${fmt(held)} 份）</label><input id="tsh" type="number" inputmode="decimal" min="0" placeholder="0"><div class="quick"><button data-qsh=".25">25%</button><button data-qsh=".5">50%</button><button data-qsh="1">全部</button></div>`;
  h += `<div id="mv-preview" class="preview"></div><button id="tsubmit" class="primary" data-act="trade">${ME ? (UI.tab === 'sell' ? '卖出' : '买入') + '「' + esc(m.outcomes[i]) + '」' : '领取积分并买入'}</button>
    <div class="small muted" style="margin-top:10px;text-align:center">虚拟积分 · 猜中每份得 1 积分</div>`;
  return h;
}
function sideHTML() {
  const ps = CUR ? myPos(CUR.id) : []; if (!ps.length) return '';
  return `<div class="card pad"><h3>我的持仓</h3><table class="tbl"><tr><th>结果</th><th class="r">份额</th><th class="r">市值</th><th class="r">盈亏</th></tr>
    ${ps.map((x) => { const v = x.sh * CUR.p[x.i]; return `<tr><td>${esc(x.outcome)}</td><td class="r num">${fmt(x.sh)}</td><td class="r num">${fmt(v)}</td><td class="r num ${v >= x.cost ? 'up' : 'down'}">${signed(v - x.cost)}</td></tr>`; }).join('')}</table></div>`;
}
const prow = (a, b) => `<div class="prow"><span>${a}</span><span class="num">${b}</span></div>`;
function updatePreview() {
  const el = $('#mv-preview'), m = CUR; if (!el || !m || !m.q) return;
  const i = UI.sel, p = m.p[i];
  if (UI.tab === 'buy') {
    const X = +($('#tamt') || {}).value || 0;
    if (X <= 0) { el.innerHTML = prow('当前价格', cents(p)) + prow('猜中后每份得', '1 积分'); return; }
    const FEE = SITE.fee || 0, sh = sharesFor(m, i, X * (1 - FEE)), after = probsAfter(m, i, sh)[i];
    el.innerHTML = (FEE ? prow(`手续费（${+(FEE * 100).toFixed(2)}%）`, fmt(X * FEE) + ' 积分') : '') + prow('平均价格', cents(X / sh)) + prow('获得份额', fmt(sh)) + prow('猜中可得', `<b>${fmtInt(sh)} 积分</b>`) + prow('潜在收益', `<span class="up">+${fmtInt(sh - X)}（${Math.round((sh / X - 1) * 100)}%）</span>`) + prow('成交后价格', cents(after)) + (ME && X > ME.balance ? '<div class="warn">积分不足</div>' : '');
  } else {
    const x = myPos(m.id).find((y) => y.i === i), sh = +($('#tsh') || {}).value || 0;
    if (!x) { el.innerHTML = '<div class="muted small">你还没有持有这个选项</div>'; return; }
    if (sh <= 0) { el.innerHTML = prow('当前价格', cents(p)); return; }
    if (sh > x.sh + 1e-6) { el.innerHTML = '<div class="warn">持有份额不足</div>'; return; }
    const got = proceedsFor(m, i, sh) * (1 - (SITE.fee || 0)), basis = x.cost * sh / x.sh;
    el.innerHTML = prow('预计到手', `<b>${fmt(got)} 积分</b>`) + prow('平均价格', cents(got / sh)) + prow('这部分盈亏', `<span class="${got >= basis ? 'up' : 'down'}">${signed(got - basis)}</span>`);
  }
}
async function submitTrade() {
  const m = CUR; if (!m) return;
  const btn = $('#tsubmit'); btn.disabled = true;
  try {
    await ensureUser();
    let r;
    if (UI.tab === 'buy') { const X = +$('#tamt').value; if (!(X > 0)) throw new Error('请输入金额'); r = await api('/api/trade', { mid: m.id, i: UI.sel, side: 'buy', amount: X }); toast(`已买入 ${fmt(r.result.shares)} 份「${m.outcomes[UI.sel]}」`); }
    else { const sh = +$('#tsh').value; if (!(sh > 0)) throw new Error('请输入份额'); r = await api('/api/trade', { mid: m.id, i: UI.sel, side: 'sell', shares: sh }); toast(`已卖出，到手 ${fmt(r.result.got)} 积分`); }
    ME = r.me; UI.amt = ''; Object.assign(CUR, r.market); header();
    $('#mv-trade').innerHTML = tradeHTML(); liveMarket();
  } catch (e) { toast(e.message); } finally { const b = $('#tsubmit'); if (b) b.disabled = false; }
}

/* ---------- 其他页面 ---------- */
async function viewPortfolio(app) {
  await loadMe();
  if (!ME) { app.innerHTML = `<div class="card empty-state"><h2>还没有账户</h2><p>免费领取 1,000 积分即可开始预测。</p><button class="btn btn-primary" data-act="join">免费领取</button></div>`; return; }
  const posV = ME.positions.reduce((a, x) => a + x.sh * x.price, 0);
  app.innerHTML = `<div class="stack"><div class="stats">
    <div class="card stat"><span>总资产</span><b class="num">${fmtInt(ME.net)}</b></div><div class="card stat"><span>总盈亏</span><b class="num ${ME.net >= 1000 ? 'up' : 'down'}">${signed(ME.net - 1000)}</b></div>
    <div class="card stat"><span>可用积分</span><b class="num">${fmtInt(ME.balance)}</b></div><div class="card stat"><span>持仓市值</span><b class="num">${fmtInt(posV)}</b></div></div>
    <div class="card pad"><div class="row" style="justify-content:space-between"><h3 style="margin:0">我的持仓</h3><button class="sbtn" data-act="rename">修改昵称（${esc(ME.name)}）</button></div>
    ${ME.positions.length ? `<div class="scroll" style="margin-top:10px"><table class="tbl"><tr><th>市场</th><th>结果</th><th class="r">份额</th><th class="r hide-m">均价</th><th class="r">现价</th><th class="r">市值</th><th class="r">盈亏</th></tr>
      ${ME.positions.map((x) => { const v = x.sh * x.price; return `<tr><td><a href="/m/${x.mid}/${encodeURIComponent(x.slug)}?o=${x.i}" data-link>${esc(x.title)}</a></td><td>${esc(x.outcome)}</td><td class="r num">${fmt(x.sh)}</td><td class="r num hide-m">${cents(x.cost / x.sh)}</td><td class="r num">${cents(x.price)}</td><td class="r num">${fmt(v)}</td><td class="r num ${v >= x.cost ? 'up' : 'down'}">${signed(v - x.cost)}</td></tr>`; }).join('')}</table></div>` : '<div class="muted" style="margin-top:10px">暂无持仓，去<a href="/" data-link style="color:var(--accent)">市场</a>看看</div>'}</div>
    <div class="card pad"><h3>最近交易</h3><div class="feed">${ME.trades.map((t) => `<div class="fi"><span><span class="${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? '买入' : '卖出'}「${esc(t.outcome)}」${fmt(t.amt)}</span> · <a href="/m/${t.mid}" data-link class="muted">${esc(t.title)}</a></span><span class="muted small">${ago(t.t)}</span></div>`).join('') || '<div class="muted small">暂无</div>'}</div></div></div>`;
}
async function viewWallet(app) {
  await loadMe();
  if (!ME) { app.innerHTML = `<div class="card empty-state"><h2>还没有账户</h2><button class="btn btn-primary" data-act="join">免费领取 1,000 积分</button></div>`; return; }
  const today = new Date(now() + 8 * HOUR).toISOString().slice(0, 10);
  app.innerHTML = `<div class="stack"><div class="card wallet-hero"><span>积分余额</span><b class="num">${fmtInt(ME.balance)}</b>
    <div class="row"><button data-act="bonus" ${ME.lastBonus === today ? 'disabled' : ''}>${ME.lastBonus === today ? '今日已签到' : '签到领 100 积分'}</button><a class="btn" href="/portfolio" data-link style="background:rgba(255,255,255,.18);border:none;color:#fff">查看持仓</a></div>
    <div style="margin-top:14px;font-size:12px;opacity:.8">总资产 ${fmtInt(ME.net)} · 积分仅用于站内预测，不可充值、提现或兑换</div></div>
    <div class="card pad"><h3>积分流水</h3><div class="scroll"><table class="tbl"><tr><th>时间</th><th>说明</th><th class="r">变动</th><th class="r hide-m">余额</th></tr>
    ${ME.ledger.map((l) => `<tr><td class="muted" style="white-space:nowrap">${ago(l.t)}</td><td>${esc(l.text)}</td><td class="r num ${l.amt >= 0 ? 'up' : 'down'}">${signed(l.amt)}</td><td class="r num hide-m">${fmt(l.bal)}</td></tr>`).join('')}</table></div></div></div>`;
}
const NEWS_COLOR = { 热点: '#ef4444', 国际: '#0ea5e9', 科技: '#8b5cf6', 经济: '#0ea371', 娱乐: '#ec4899', 体育: '#3b82f6', 电竞: '#10b981', 加密货币: '#f59e0b' };
const newsChip = (c) => `<span class="nchip" style="color:${NEWS_COLOR[c] || 'var(--muted)'};background:color-mix(in srgb,${NEWS_COLOR[c] || '#64748b'} 12%,transparent)">${esc(c)}</span>`;
const mLink = (n) => n.mid ? `<a class="nmk" href="/m/${n.mid}/${encodeURIComponent(n.mslug || '')}" data-link>📊 去预测</a>` : '';
function newsTabs(on) {
  return `<div class="news-head"><h1>📰 新闻</h1><div class="seg"><a href="/news" data-link class="${on === 'm' ? 'on' : ''}">📊 新闻预测</a><a href="/news/feed" data-link class="${on === 'feed' ? 'on' : ''}">📰 新闻资讯</a></div></div>`;
}
const NEWSM_CATS = ['热点', '国际', '地缘政治', '科技', '经济', '娱乐', '其他'];
async function viewNewsMarkets(app) {
  const c = new URLSearchParams(location.search).get('c') || '';
  const qs = new URLSearchParams({ group: 'news', sort: UI.sort, status: UI.status, limit: 60 }); if (c) qs.set('cat', c);
  const L = await api('/api/markets?' + qs);
  app.innerHTML = `${newsTabs('m')}<div class="chips nchips">${['全部', ...NEWSM_CATS].map((x) => `<a href="/news${x === '全部' ? '' : '?c=' + encodeURIComponent(x)}" data-link class="fchip ${(c || '全部') === x ? 'on' : ''}">${x}</a>`).join('')}</div>
    <p class="muted small" style="margin:0 0 14px">每天从全球热点新闻中精选话题出题，可以预测几天到几个月后的结果。</p>
    ${L.items.length ? `<div class="grid">${L.items.map(card).join('')}</div>` : '<div class="card empty-state">这个分类暂时还没有预测，先去<a href="/news/feed" data-link style="color:var(--accent)">看看新闻资讯</a>吧</div>'}`;
}
async function viewArticle(app) {
  const n = INIT.article && INIT.article.id === R.id && !TOKEN ? INIT.article : await api('/api/news/' + R.id);
  INIT.article = null; CURART = n;
  setTimeout(renderArtSocial, 0);
  document.title = `${n.title} - ${SITE.name}`;
  app.innerHTML = `<nav class="back small"><a href="/news/feed" data-link>新闻资讯</a> › <a href="/news/feed/${encodeURIComponent(n.cat)}" data-link>${esc(n.cat)}</a></nav>
  <div class="home"><div class="home-main"><article class="card article">
    <div class="nmeta">${newsChip(n.cat)}<span>${esc(n.src)}</span><span>·</span><span>${dstr(n.t)}</span></div>
    <h1>${esc(n.title)}</h1>${n.orig ? `<div class="orig muted small">原标题：${esc(n.orig)}</div>` : ''}
    ${n.img ? `<div class="hero-img"><img src="${esc(n.img)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></div>` : ''}
    ${n.body ? `<p class="lead">${esc(n.lead)}</p><div class="abody">${n.body.map((b) => (b.h ? `<h2>${esc(b.h)}</h2>` : '') + `<p>${esc(b.text)}</p>`).join('')}</div>` : n.desc ? `<p class="lead">${esc(n.desc)}</p>` : ''}
    ${n.market ? `<div class="art-mk"><div class="small muted">这条新闻正在被预测</div>${card(n.market)}</div>` : ''}
    ${n.refs ? `<div class="refs"><b>参考报道</b>${n.refs.map((r) => `<a href="${esc(r.link)}" target="_blank" rel="nofollow noopener">${esc(r.src)}：${esc(r.title)}</a>`).join('')}<div class="muted small">本文由知几 AI 编辑根据以上公开报道中的事实整理撰写，观点与表述不代表原媒体。</div></div>` : ''}
    <div class="art-foot"><span class="muted small">${n.body ? '' : `以上为新闻摘要，完整报道版权归 ${esc(n.src)} 所有。`}</span><a class="btn" href="${esc(n.link)}" target="_blank" rel="nofollow noopener">阅读原始报道 ↗</a></div>
    <div id="art-actions"></div><div id="ad-article" class="ad-slot" style="margin-top:16px"></div>
  </article>
  <div class="card pad" id="art-cmts"></div></div>
  <aside class="home-side"><div id="ad-side" class="ad-slot"></div><div class="card pad side-list"><h3>📰 更多${esc(n.cat)}新闻</h3>${n.more.map((x) => `<a class="si" href="/n/${x.id}" data-link><span class="nthumb sm">${art(x.cat, 60)}${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span><div class="t">${esc(x.title)}</div></a>`).join('')}</div></aside></div>`;
}
let CURART = null;
function renderArtSocial() {
  const n = CURART; if (!n || !$('#art-actions')) return;
  $('#art-actions').innerHTML = `<div class="actbar">
    <button class="act ${n.liked ? 'on' : ''}" data-act="alike">👍 <span>${n.liked ? '已赞' : '点赞'}</span> <b>${n.likes || ''}</b></button>
    <button class="act" data-act="gocmt">💬 <span>评论</span> <b>${n.comments.length || ''}</b></button>
    <button class="act" data-act="share">🔗 <span>分享</span></button></div>`;
  $('#art-cmts').innerHTML = `<h3>💬 评论 <span class="muted small">${n.comments.length}</span></h3>
    <div class="cbox">${ME ? avatar(ME.name, 32) : '<span class="avatar" style="width:32px;height:32px;background:var(--line)">?</span>'}<div style="flex:1"><textarea id="acin" maxlength="500" placeholder="${ME ? '说说你的看法…' : '写下你的看法，发布时会自动为你创建免费账户'}"></textarea>
    <div class="row" style="justify-content:space-between;margin-top:8px"><span class="muted small">请友善发言，最多 500 字</span><button class="btn btn-primary" data-act="acmt">发布评论</button></div></div></div>
    <div class="clist">${n.comments.map((c) => `<div class="citem">${avatar(c.name, 32)}<div style="flex:1;min-width:0"><div class="who"><b>${esc(c.name)}</b><span class="muted small">${ago(c.t)}</span></div><div class="ctext">${esc(c.text)}</div>
      <button class="clike ${c.liked ? 'on' : ''}" data-clike="${c.id}">👍 ${c.likes || ''}</button></div></div>`).join('') || '<div class="empty-state small">还没有评论，来抢沙发吧</div>'}</div>`;
}
function openShare(title, url) {
  url = url || location.origin + location.pathname;
  if (navigator.share && matchMedia('(max-width:860px)').matches) { navigator.share({ title, url }).catch(() => {}); return; }
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  const links = [['微博', `https://service.weibo.com/share/share.php?url=${u}&title=${t}`], ['X', `https://twitter.com/intent/tweet?url=${u}&text=${t}`], ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ['Telegram', `https://t.me/share/url?url=${u}&text=${t}`], ['WhatsApp', `https://wa.me/?text=${t}%20${u}`], ['LINE', `https://social-plugins.line.me/lineit/share?url=${u}`]];
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal"><h3>分享给朋友</h3><p class="muted small" style="margin:0 0 12px">${esc(title)}</p>
    <div class="shares">${links.map(([nm, href]) => `<a href="${href}" target="_blank" rel="noopener">${nm}</a>`).join('')}</div>
    <div class="row" style="margin-top:14px"><input id="shurl" value="${esc(url)}" readonly style="flex:1"><button class="btn btn-primary" id="shcopy">复制链接</button></div>
    <div style="text-align:right;margin-top:12px"><button class="btn" id="shclose">关闭</button></div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.onclick = (e) => { if (e.target === bg) close(); };
  $('#shclose', bg).onclick = close;
  $('#shcopy', bg).onclick = async () => { try { await navigator.clipboard.writeText(url); } catch (e) { $('#shurl', bg).select(); document.execCommand('copy'); } toast('链接已复制'); close(); };
}
async function viewNews(app) {
  app.innerHTML = '<div class="card pad"><div class="skel" style="height:22px;width:40%"></div><div class="skel" style="height:300px;margin-top:14px"></div></div>';
  const d = await api('/api/news' + (R.cat ? '?cat=' + encodeURIComponent(R.cat) : ''));
  app.innerHTML = `${newsTabs('feed')}<div class="chips nchips">${['全部', ...NEWS_CATS].map((c) => `<a href="/news/feed${c === '全部' ? '' : '/' + encodeURIComponent(c)}" data-link class="fchip ${(R.cat || '全部') === c ? 'on' : ''}">${c}</a>`).join('')}</div>
  <div class="home"><div class="home-main"><div class="card pad"><div class="nlist">${d.items.map((n) => `<div class="nwi">
      <a class="nimg" href="/n/${n.id}" data-link><span class="nthumb">${art(n.cat, 112)}${n.img ? `<img src="${esc(n.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span></a><div class="nbody"><div class="nmeta">${newsChip(n.cat)}<span>${esc(n.src)}</span><span>·</span><span>${ago(n.t)}</span>${n.hot >= 6 ? '<span class="nhot">🔥 热</span>' : ''}${n.nl ? `<span>· 👍 ${n.nl}</span>` : ''}${n.nc ? `<span>· 💬 ${n.nc}</span>` : ''}</div>
      <a class="ntitle" href="/n/${n.id}" data-link>${n.full ? '<span class="fulltag">全文</span>' : ''}${esc(n.title)}</a>${n.desc ? `<p class="ndesc">${esc(n.desc)}</p>` : ''}${mLink(n)}</div></div>`).join('') || '<div class="empty-state">暂时没有新闻</div>'}</div></div></div>
  <aside class="home-side"><div class="card pad side-list"><h3>🔥 热度榜</h3>${d.hot.map((n, k) => `<div class="nrank"><b class="${k < 3 ? 'top' : ''}">${k + 1}</b><div><a href="/n/${n.id}" data-link>${esc(n.title)}</a><small class="muted">${esc(n.src)} · ${ago(n.t)}</small>${mLink(n)}</div></div>`).join('')}</div>
  <div class="card pad"><h3>关于新闻</h3><p class="small muted" style="margin:0">我们从全球媒体实时汇总热门新闻，每天精选少量最受关注的话题生成预测题。标题版权归原媒体所有。</p></div></aside></div>`;
}
async function viewLeaders(app) {
  const L = await api('/api/leaders');
  app.innerHTML = `<div class="card pad"><h2>排行榜</h2><div class="muted small" style="margin-bottom:8px">按总资产排名，每人起始 1,000 积分。</div>
    <table class="tbl"><tr><th>#</th><th>预测者</th><th class="r">总资产</th><th class="r">盈亏</th></tr>
    ${L.map((r) => `<tr class="${ME && r.name === ME.name ? 'me' : ''}"><td>${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</td><td>${avatar(r.name, 22)} ${esc(r.name)}</td><td class="r num">${fmtInt(r.net)}</td><td class="r num ${r.pnl >= 0 ? 'up' : 'down'}">${signed(r.pnl)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">还没有人上榜，快来成为第一名</td></tr>'}</table></div>`;
}
async function viewActivity(app) {
  const L = await api('/api/activity');
  app.innerHTML = `<div class="card pad"><h2>实时动态</h2><div class="feed" id="actfeed">${L.map(actRow).join('')}</div></div>`;
}
const actRow = (t) => `<div class="fi"><span><b>${esc(t.name)}</b> <span class="${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? '买入' : '卖出'}「${esc(t.outcome)}」${fmt(t.amt)}</span> · <a href="/m/${t.mid}" data-link class="muted">${esc(t.title)}</a></span><span class="muted small">${ago(t.t)}</span></div>`;
/* ---------- 广告位 ---------- */
let ADS = null;
async function loadAds() { if (!ADS) { try { ADS = await api('/api/ads'); } catch (e) { ADS = {}; } } return ADS; }
function adHTML(slot, cls) {
  const list = (ADS && ADS[slot]) || []; if (!list.length) return '';
  const a = list[Math.floor(Math.random() * list.length)];
  const internal = a.link && a.link.startsWith('/');
  return `<a class="adbox ${cls || ''}" href="${esc(a.link || '#')}" ${internal ? 'data-link' : 'target="_blank" rel="sponsored noopener"'} title="${esc(a.title)}"><img src="${esc(a.img)}" alt="${esc(a.title)}" loading="lazy" referrerpolicy="no-referrer"><span class="adtag">${a.house ? '推广' : '广告'}${a.sponsor ? ' · ' + esc(a.sponsor) : ''}</span></a>`;
}
async function placeAds() {
  await loadAds();
  const side = document.getElementById('ad-side'); if (side && !side.innerHTML) side.innerHTML = adHTML('side');
  const art2 = document.getElementById('ad-article'); if (art2 && !art2.innerHTML) art2.innerHTML = adHTML('article');
  const feed = document.getElementById('feed'); if (feed && !feed.querySelector('.adbox')) { const cards = feed.querySelectorAll('.c2'); if (cards.length >= 8) cards[7].insertAdjacentHTML('afterend', `<div class="adrow">${adHTML('home', 'wide')}</div>`); }
  const nl = document.querySelector('.nlist'); if (nl && !nl.querySelector('.adbox')) { const it = nl.querySelectorAll('.nwi'); if (it.length >= 6) it[5].insertAdjacentHTML('afterend', `<div class="adrow">${adHTML('feed', 'wide')}</div>`); }
}
/* ---------- 邀请返佣 ---------- */
async function viewInvite(app) {
  const rate = Math.round((SITE.refRate || 0.3) * 100), fee = +((SITE.fee || 0.01) * 100).toFixed(2), bonus = SITE.refBonus || 100;
  const rules = `<div class="card pad prose"><h3 style="margin-top:0">返佣规则</h3>
    <p>1. 每个账户都有专属邀请链接，好友通过链接领取积分即成为你邀请的用户。<br>2. 平台对每笔交易收取 <b>${fee}%</b> 手续费（虚拟积分）。你邀请的好友每交易一笔，手续费的 <b>${rate}%</b> 实时返给你，长期有效。<br>3. 好友累计交易满 50 积分，你额外获得 <b>${bonus}</b> 积分奖励（每位好友一次）。<br>4. 返佣和奖励都是虚拟积分，不可充值、提现或兑换。严禁用小号刷返佣，发现会清除相关积分。</p></div>`;
  await loadMe();
  if (!ME) { app.innerHTML = `<div class="invite-hero card"><div><h1>🎁 邀请好友，交易返佣 ${rate}%</h1><p>好友每笔交易手续费的 ${rate}% 实时返给你，好友首次交易再送 ${bonus} 积分。</p></div><button class="btn btn-primary" data-act="join">领取积分，获取我的邀请链接</button></div>${rules}`; return; }
  const d = await api('/api/invite');
  const link = location.origin + LPFX + '/?ref=' + d.code;
  app.innerHTML = `<div class="invite-hero card"><div><h1>🎁 邀请好友，交易返佣 ${rate}%</h1><p>把下面的链接发给朋友，他们每交易一笔你都有返佣。</p>
      <div class="row" style="margin-top:12px"><input id="invlink" readonly value="${esc(link)}" style="flex:1;min-width:220px"><button class="btn btn-primary" data-act="copyinv">复制链接</button><button class="btn" data-act="shareinv">分享</button></div></div></div>
    <div class="stats" style="margin:14px 0"><div class="card stat"><span>已邀请</span><b class="num">${d.invited}</b></div><div class="card stat"><span>有交易的好友</span><b class="num">${d.active}</b></div><div class="card stat"><span>好友累计交易量</span><b class="num">${fmt(d.volume)}</b></div><div class="card stat"><span>我获得的返佣</span><b class="num up">+${fmt(d.earned)}</b></div></div>
    <div class="card pad"><h3>我邀请的好友</h3>${d.list.length ? `<div class="scroll"><table class="tbl"><tr><th>好友</th><th>加入时间</th><th class="r">交易量</th><th class="r">给我带来的返佣</th><th class="r">状态</th></tr>${d.list.map((x) => `<tr><td>${avatar(x.name, 22)} ${esc(x.name)}</td><td class="muted">${dstr(x.joined)}</td><td class="r num">${fmt(x.volume)}</td><td class="r num up">+${fmt(x.commission)}</td><td class="r">${x.active ? '<span class="chip" style="color:var(--yes)">已交易</span>' : '<span class="chip">未交易</span>'}</td></tr>`).join('')}</table></div>` : '<div class="empty-state">还没有邀请到好友，复制上面的链接发给朋友吧</div>'}</div>${rules}`;
}
/* ---------- 赞助专题 ---------- */
async function viewTopic(app) {
  const d = await api('/api/topic/' + R.slug);
  document.title = d.title + ' - ' + SITE.name;
  app.innerHTML = `<div class="topic-hero" style="--tc:${esc(d.color)}">${d.banner ? `<img class="tbg" src="${esc(d.banner)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<div class="tin"><div class="tlabel">专题</div><h1>${esc(d.title)}</h1>${d.desc ? `<p>${esc(d.desc)}</p>` : ''}
      ${d.sponsor ? `<a class="sponsor" href="${esc(d.sponsor.link || '#')}" target="_blank" rel="sponsored noopener">${d.sponsor.logo ? `<img src="${esc(d.sponsor.logo)}" alt="" referrerpolicy="no-referrer">` : ''}<span>由 <b>${esc(d.sponsor.name)}</b> 赞助</span></a>` : ''}</div></div>
    <div class="sec-h"><h2>📊 专题预测 <small class="muted">${d.markets.length}</small></h2></div><div class="feed-grid">${d.markets.map(card).join('') || '<div class="card empty-state">专题题目即将上线</div>'}</div>
    ${d.news.length ? `<div class="sec-h" style="margin-top:22px"><h2>📰 相关新闻</h2></div><div class="ngrid">${d.news.map((n) => `<a class="card ncard" href="/n/${n.id}" data-link><div class="ncover">${n.img ? `<img src="${esc(n.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${art(n.cat, 400)}</div><div class="ncb"><div class="nct">${esc(n.title)}</div></div></a>`).join('')}</div>` : ''}`;
}
function viewAbout(app) {
  app.innerHTML = `<div class="card pad prose" style="max-width:780px;margin:0 auto"><h1>规则与说明</h1>
  <p>${esc(SITE.name)}预测市场是一个使用<b>虚拟积分</b>的预测平台。每个市场是一个关于未来的问题，价格代表市场认为该结果发生的概率。</p>
  <h2>怎么玩</h2><p>1. 免费领取 1,000 积分，每天签到再领 100。<br>2. 买入你认为会发生的结果，价格越低、猜中赚得越多。<br>3. 结果揭晓后，猜中的每 1 份得 1 积分，猜错归零。结算前也可以随时卖出。</p>
  <h2>价格从哪来</h2><p>平台使用自动做市商（LMSR）报价，任何时候都能成交。买的人越多，价格越高。</p>
  <h2>自动结算</h2><p>加密货币市场按交易所公开行情、体育与电竞市场按官方赛果自动结算；其他市场由运营人员按规则中写明的来源结算。</p>
  <h2>手续费与邀请返佣</h2><p>每笔交易收取 ${+((SITE.fee || 0.01) * 100).toFixed(2)}% 虚拟积分手续费，其中 ${Math.round((SITE.refRate || 0.3) * 100)}% 返给邀请人。详见<a href="/invite" data-link style="color:var(--accent)">邀请返佣</a>。</p>
  <h2 id="ads">广告与专题合作</h2><p>首页、新闻页和市场页提供少量广告位，也可以定制赞助专题页。合作请联系运营团队。</p>
  <h2>重要说明</h2><p>积分是虚拟的，不可充值、提现、兑换或转让，没有任何现金价值。本站仅供娱乐与交流，不构成任何投资建议。</p></div>`;
}

/* ---------- 事件 ---------- */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[data-link]');
  const t = e.target.closest('button,[data-act]');
  const ob = e.target.closest('[data-buy]');
  if (ob && !t) { e.preventDefault(); e.stopPropagation(); const [id, i] = ob.dataset.buy.split(':'); go(`/m/${id}?o=${i}`); return; }
  if (t && t.dataset.buy) { e.preventDefault(); e.stopPropagation(); const [id, i] = t.dataset.buy.split(':'); go(`/m/${id}?o=${i}`); return; }
  if (t && t.dataset.hero != null) { e.preventDefault(); e.stopPropagation(); UI.hero = +t.dataset.hero; heroT = 0; renderHero(); return; }
  if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && a.origin === location.origin) { e.preventDefault(); go(a.pathname + a.search); return; }
  if (!t) return;
  const d = t.dataset;
  if (d.pctf) { PC.tf = d.pctf; $$('[data-pctf]').forEach((b) => b.classList.toggle('on', b.dataset.pctf === PC.tf)); pcLoad(); return; }
  if (d.pctype) { PC.type = d.pctype; $$('[data-pctype]').forEach((b) => b.classList.toggle('on', b.dataset.pctype === PC.type)); pcDraw(); return; }
  if (d.sub != null) { UI.sub = +d.sub; $$('[data-sub]').forEach((b) => b.classList.toggle('on', b.dataset.sub === d.sub)); loadGrid(); return; }
  if (d.range) { UI.range = d.range; $$('[data-range]').forEach((b) => b.classList.toggle('on', b.dataset.range === UI.range)); liveMarket(); return; }
  if (d.side != null) { UI.sel = +d.side; $('#mv-trade').innerHTML = tradeHTML(); liveMarket(); return; }
  if (d.tab) { UI.tab = d.tab; $('#mv-trade').innerHTML = tradeHTML(); updatePreview(); return; }
  if (d.quick) { const el = $('#tamt'), bal = ME ? ME.balance : 1000; el.value = d.quick === 'max' ? Math.floor(bal) : Math.min(Math.floor(bal), (+el.value || 0) + +d.quick); UI.amt = el.value; updatePreview(); return; }
  if (d.qsh) { const x = myPos(CUR.id).find((y) => y.i === UI.sel); if (x) $('#tsh').value = d.qsh === '1' ? x.sh : (x.sh * d.qsh).toFixed(2); updatePreview(); return; }
  try {
    if (d.act === 'lang') {
      const bg = document.createElement('div'); bg.className = 'modal-bg';
      bg.innerHTML = `<div class="modal"><h3>🌐 Language</h3><div class="langs">${Object.entries(LANGS).map(([k, v]) => `<button class="${k === LANG ? 'on' : ''}" data-lang="${k}">${esc(v)}</button>`).join('')}</div></div>`;
      bg.onclick = (ev) => { const b = ev.target.closest('[data-lang]'); if (b) { try { localStorage.setItem('pm-lang', b.dataset.lang); } catch (x) { /* 忽略 */ } location.href = (b.dataset.lang === 'zh' ? '' : '/' + b.dataset.lang) + stripLang(location.pathname) + location.search; } else if (ev.target === bg) bg.remove(); };
      document.body.appendChild(bg); return;
    }
    if (d.act === 'copyinv') { const v = $('#invlink').value; try { await navigator.clipboard.writeText(v); } catch (x) { $('#invlink').select(); document.execCommand('copy'); } toast('邀请链接已复制'); return; }
    if (d.act === 'shareinv') return openShare(T('我在玩知几预测市场，免费领 1,000 积分一起来预测！'), $('#invlink').value);
    if (d.act === 'share') return openShare(R.name === 'market' && CUR ? CUR.title : CURART ? CURART.title : document.title);
    if (d.act === 'gocmt') { const el = $('#acin'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); } return; }
    if (d.act === 'alike') { await ensureUser(); CURART = await api('/api/news/like', { id: CURART.id }); renderArtSocial(); return; }
    if (d.act === 'acmt') { const v = $('#acin').value.trim(); if (v.length < 2) return toast('评论太短'); await ensureUser(); CURART = await api('/api/news/comment', { id: CURART.id, text: v }); renderArtSocial(); toast('评论已发布'); return; }
    if (d.clike) { await ensureUser(); CURART = await api('/api/news/clike', { id: CURART.id, cid: d.clike }); renderArtSocial(); return; }
    if (d.act === 'more') return loadFeed(true);
    if (d.topic != null) { FRONT.topic = d.topic || null; FRONT.offset = 0; $$('[data-topic]').forEach((b) => b.classList.toggle('on', (b.dataset.topic || null) === FRONT.topic)); return loadFeed(); }
    if (d.act === 'trade') return submitTrade();
    if (d.act === 'join') { await ensureUser(); route(); return; }
    if (d.act === 'bonus') { await ensureUser(); const r = await api('/api/bonus', {}); ME = r.me; header(); toast('签到成功 +100 积分'); if (R.name === 'wallet') route(); return; }
    if (d.act === 'comment') { const v = $('#cin').value.trim(); if (!v) return toast('写点什么吧'); await ensureUser(); const r = await api('/api/comment', { mid: CUR.id, text: v }); CUR.comments = r.comments; $('#cin').value = ''; liveMarket(); return; }
    if (d.act === 'rename') { const v = prompt(T('新的昵称（2–16 个字）'), ME.name); if (!v) return; const r = await api('/api/rename', { name: v }); ME = r.me; header(); route(); toast('昵称已修改'); return; }
  } catch (err) { toast(err.message); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'tamt') { UI.amt = e.target.value; updatePreview(); } else if (e.target.id === 'tsh') updatePreview(); });
document.addEventListener('change', (e) => { if (e.target.id === 'tsel') { UI.sel = +e.target.value; $('#mv-trade').innerHTML = tradeHTML(); liveMarket(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'cin') $('[data-act=comment]').click(); });

/* ---------- 实时推送 ---------- */
let heroT = 0;
function connect() {
  if (!window.EventSource) return;
  const es = new EventSource('/api/stream');
  es.onmessage = (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
    for (const u of d.markets || []) {
      u.p.forEach((v, i) => { $$(`[data-p="${u.id}:${i}"]`).forEach((el) => { const old = el.textContent; el.textContent = pct(v); if (old !== el.textContent) { el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth; el.classList.add(parseFloat(el.textContent) > parseFloat(old) ? 'flash-up' : 'flash-down'); } }); $$(`[data-c="${u.id}:${i}"]`).forEach((el) => (el.textContent = $(`[data-mid="${u.id}"] .vs`) ? pct(v) : cents(v))); });
      $$(`[data-bar="${u.id}"]`).forEach((el) => (el.style.width = u.p[0] * 100 + '%'));
      if (CUR && u.id === CUR.id && R.name === 'market' && now() - curLoadT > 4000) { curLoadT = now(); api('/api/market/' + CUR.id).then((m) => { if (CUR && m.id === CUR.id) { const trade = $('#mv-trade'); const st = CUR.status; CUR = m; if (st !== m.status) trade.innerHTML = tradeHTML(); liveMarket(); } }).catch(() => {}); }
    }
    if (d.prices && PC.m && document.getElementById('pc-cv')) { const sym = (PC.m.meta && PC.m.meta.sym) || PC.m.sym; const x = d.prices.find((y) => y.sym === sym); if (x) pcPush(x.price, x.t || now()); }
    if (d.prices && $('#prices')) { for (const x of d.prices) { const el = $(`[data-sym="${x.sym}"]`); if (el) { const b = el.querySelector('b'), old = b.textContent, nw = '$' + fmtPrice(x.price); if (old !== nw) { b.textContent = nw; el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth; el.classList.add(parseFloat(nw.replace(/[$,]/g, '')) >= parseFloat(old.replace(/[$,]/g, '')) ? 'flash-up' : 'flash-down'); } const c = el.querySelector('span:last-child'); c.textContent = (x.chg >= 0 ? '+' : '') + x.chg + '%'; c.className = x.chg >= 0 ? 'up' : 'down'; } } }
    if (d.trades && d.trades.length) {
      const af = $('#actfeed'); if (af) af.insertAdjacentHTML('afterbegin', d.trades.map(actRow).join(''));
      if (HOME && $('#tick')) { HOME.trades = [...d.trades, ...HOME.trades].slice(0, 20); if (Math.random() < 0.25) renderTicker(HOME.trades); }
    }
  };
}
setInterval(() => { if (R.name === 'home' && HOME && HOME.hero.length > 1 && ++heroT % 3 === 0) { UI.hero = (UI.hero + 1) % HOME.hero.length; renderHero(); } }, 4000);
setInterval(() => { if (R.name === 'home' || R.name === 'cat') api('/api/home').then((h) => { HOME = h; renderSide(h); }).catch(() => {}); }, 60000);

/* ---------- 启动 ---------- */
(async function start() {
  if (LANG !== 'zh') { try { Object.assign(TR.dict, await fetch('/api/i18n/' + LANG).then((r) => r.json())); } catch (e) { /* 忽略 */ } }
  shell();
  await loadMe();
  await route(false);
  connect();
})();
})();
