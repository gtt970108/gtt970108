'use strict';
/*
 * 自动出题数据源
 *  - 加密货币：币安公开行情（失败时用 OKX），自动出题、到点自动结算，不需要 AI
 *  - 足球：football-data.org（填 Key 后启用），赛前出“谁会赢”，赛后按比分自动结算
 *  - 电竞：PandaScore（填 Key 后启用），同上
 *  - 新闻：RSS 抓取 → 按热度（多家媒体同时报道）排序 → 只把最热的交给 AI 出题
 */
const { probs } = require('./engine');

const now = () => Date.now();
const HOUR = 3600e3, DAY = 864e5;
const BJ = 8 * HOUR; // 北京时间偏移
const bj = (t) => new Date(t + BJ);
const pad = (x) => String(x).padStart(2, '0');
const bjLabel = (t) => { const d = bj(t); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日 ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

async function getJSON(url, headers = {}, ms = 15000) {
  const r = await fetch(url, { headers: Object.assign({ 'User-Agent': 'Mozilla/5.0 (prediction-market)' }, headers), signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' 返回 ' + r.status);
  return r.json();
}

/* ======================= 加密货币 ======================= */
const COINS = [
  { sym: 'BTC', name: '比特币', step: 500, vol: 0.55 },
  { sym: 'ETH', name: '以太坊', step: 25, vol: 0.7 },
  { sym: 'SOL', name: 'SOL', step: 2, vol: 0.9 },
  { sym: 'BNB', name: 'BNB', step: 5, vol: 0.6 },
  { sym: 'XRP', name: 'XRP', step: 0.02, vol: 0.9 },
  { sym: 'DOGE', name: '狗狗币', step: 0.005, vol: 1.0 }
];
const fmtPrice = (x) => (x >= 100 ? Math.round(x).toLocaleString('en-US') : x >= 1 ? x.toFixed(2) : x.toFixed(4));
const roundTo = (x, s) => Math.round(Math.round(x / s) * s * 1e6) / 1e6;
// 正态分布累积函数（估算价格高于某值的概率，用于机器人公允价）
function ncdf(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
function probAbove(S, K, vol, msLeft) { const T = Math.max(msLeft, 60e3) / (365 * DAY); return ncdf(Math.log(S / K) / (vol * Math.sqrt(T))); }

class Crypto {
  constructor(engine, log) { this.e = engine; this.log = log; this.prices = {}; this.src = ''; this.err = ''; }
  async fetch() {
    const syms = COINS.map((c) => c.sym + 'USDT');
    try {
      const j = await getJSON('https://api.binance.com/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(syms)));
      for (const x of j) { const s = x.symbol.replace('USDT', ''); this.setPrice(s, +x.lastPrice, +x.priceChangePercent); }
      this.src = '币安'; this.err = '';
      return;
    } catch (e) { this.err = '币安：' + e.message; }
    try {
      for (const c of COINS) {
        const j = await getJSON('https://www.okx.com/api/v5/market/ticker?instId=' + c.sym + '-USDT');
        const d = j.data && j.data[0]; if (!d) continue;
        this.setPrice(c.sym, +d.last, d.open24h ? (d.last / d.open24h - 1) * 100 : 0);
      }
      this.src = 'OKX'; this.err = '';
    } catch (e) { this.err += '；OKX：' + e.message; }
  }
  setPrice(sym, price, chg) {
    if (!(price > 0)) return;
    const p = (this.prices[sym] = this.prices[sym] || { hist: [] });
    p.price = price; p.chg = +(+chg).toFixed(2); p.t = now();
    const h = p.hist; if (!h.length || now() - h[h.length - 1][0] > 5 * 60e3) h.push([now(), price]);
    while (h.length && now() - h[0][0] > DAY) h.shift();
  }
  // 每 2 秒拉一次最新成交价（轻量接口），保存最近 3 小时的逐笔走势，用于实时图
  async fast() {
    try {
      const j = await getJSON('https://api.binance.com/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(COINS.map((c) => c.sym + 'USDT'))));
      for (const x of j) this.live(x.symbol.replace('USDT', ''), +x.price);
    } catch (e) {
      if (!this._okxT || now() - this._okxT > 6000) { this._okxT = now(); for (const c of COINS) { try { const j = await getJSON('https://www.okx.com/api/v5/market/ticker?instId=' + c.sym + '-USDT'); const d = j.data && j.data[0]; if (d) this.live(c.sym, +d.last); } catch (x) { /* 忽略 */ } } }
    }
  }
  live(sym, price) {
    if (!(price > 0)) return; const P = this.prices[sym]; if (!P) return;
    P.price = price; P.t = now();
    const tk = (P.ticks = P.ticks || []); tk.push([now(), price]);
    while (tk.length && now() - tk[0][0] > 3 * HOUR) tk.shift();
  }
  // K 线：币安（备用 OKX），按周期缓存 20 秒
  async klines(sym, tf) {
    if (!this.coin(sym)) throw new Error('unknown coin');
    const P = this.prices[sym] || {};
    if (tf === 'live') return (P.ticks || []).filter((x) => now() - x[0] < 15 * 60e3).map((x) => [x[0], x[1], x[1], x[1], x[1]]);
    const conf = { '1h': ['1m', 60, '1m'], '1d': ['5m', 288, '5m'], '1w': ['1h', 168, '1H'], '1M': ['4h', 180, '4H'] }[tf]; if (!conf) throw new Error('bad tf');
    this._kc = this._kc || {}; const key = sym + tf, c = this._kc[key];
    if (c && now() - c.t < 20e3) return c.d;
    let d;
    try { d = (await getJSON(`https://api.binance.com/api/v3/klines?symbol=${sym}USDT&interval=${conf[0]}&limit=${conf[1]}`)).map((k) => [+k[0], +k[1], +k[2], +k[3], +k[4]]); }
    catch (e) { d = ((await getJSON(`https://www.okx.com/api/v5/market/candles?instId=${sym}-USDT&bar=${conf[2]}&limit=${Math.min(300, conf[1])}`)).data || []).map((k) => [+k[0], +k[1], +k[2], +k[3], +k[4]]).reverse(); }
    this._kc[key] = { t: now(), d }; return d;
  }
  coin(sym) { return COINS.find((c) => c.sym === sym); }

  // 每分钟：补齐自动市场、更新公允价、结算到期市场
  tick(settings) {
    if (settings.crypto === false) return;
    const t = now();
    const open = Object.values(this.e.db.markets).filter((m) => m.auto && m.auto.kind === 'crypto' && m.status !== 'resolved');
    const has = (key) => open.some((m) => m.auto.meta.key === key);
    const hourTop = Math.ceil((t + 1) / HOUR) * HOUR;
    for (const c of COINS) {
      const P = this.prices[c.sym]; if (!P || t - P.t > 10 * 60e3) continue;
      // 每小时：BTC、ETH
      if (['BTC', 'ETH'].includes(c.sym)) {
        const closeAt = hourTop - t > 20 * 60e3 ? hourTop : hourTop + HOUR;
        const key = c.sym + '-h-' + closeAt;
        if (!has(key)) this.make(c, P.price, closeAt, key, 'hour');
      }
      // 每天北京时间 20:00
      const d = bj(t); d.setUTCHours(20, 0, 0, 0);
      let daily = d.getTime() - BJ; if (daily - t < 6 * HOUR) daily += DAY;
      const keyD = c.sym + '-d-' + daily;
      if (!has(keyD)) this.make(c, P.price, daily, keyD, 'day');
      // 每周日 20:00 价格区间（BTC、ETH）
      if (['BTC', 'ETH'].includes(c.sym)) {
        const w = bj(t); const add = (7 - w.getUTCDay()) % 7; w.setUTCDate(w.getUTCDate() + add); w.setUTCHours(20, 0, 0, 0);
        let weekly = w.getTime() - BJ; if (weekly - t < DAY) weekly += 7 * DAY;
        const keyW = c.sym + '-w-' + weekly;
        if (!has(keyW)) this.makeRange(c, P.price, weekly, keyW);
      }
    }
    // 更新公允价（机器人参考）与实时价格显示，并结算
    for (const m of open) {
      const meta = m.auto.meta, P = this.prices[meta.sym], c = this.coin(meta.sym);
      if (!P || !c) continue;
      m.auto.live = { price: P.price, chg: P.chg };
      if (m.status === 'open' && t < m.closeAt) {
        if (meta.strike) { const pa = probAbove(P.price, meta.strike, c.vol, m.closeAt - t); m.truth = [Math.min(0.97, Math.max(0.03, pa)), 0]; m.truth[1] = 1 - m.truth[0]; }
        else if (meta.edges) {
          const cdf = meta.edges.map((k) => 1 - probAbove(P.price, k, c.vol, m.closeAt - t));
          const pr = []; for (let i = 0; i <= meta.edges.length; i++) pr.push((i === meta.edges.length ? 1 : cdf[i]) - (i === 0 ? 0 : cdf[i - 1]));
          m.truth = pr.map((x) => Math.max(0.02, x)); const s = m.truth.reduce((a, b) => a + b, 0); m.truth = m.truth.map((x) => x / s);
        }
      }
      if (t >= m.closeAt) {
        if (m.status === 'open') this.e.close(m, m.closeAt);
        if (P.t >= m.closeAt && P.t - m.closeAt < 10 * 60e3) {
          let w;
          if (meta.strike) w = P.price > meta.strike ? 0 : 1;
          else { w = meta.edges.findIndex((k) => P.price < k); if (w < 0) w = meta.edges.length; }
          this.e.resolve(m, w, `结算价 $${fmtPrice(P.price)}（${this.src}，${bjLabel(P.t)}）`);
          this.log(`[加密] 结算 ${m.title} → ${m.outcomes[w]}`);
        } else if (t - m.closeAt > 40 * 60e3) {
          this.e.resolve(m, -1, '截止后 40 分钟内没有取得行情数据，按成本退款');
        }
      }
    }
  }
  make(c, price, closeAt, key, kind) {
    const strike = roundTo(price, c.step);
    const when = kind === 'hour' ? `${bjLabel(closeAt)}` : `${bjLabel(closeAt)}`;
    const title = `${c.name}（${c.sym}）在 ${when} 会高于 $${fmtPrice(strike)} 吗？`;
    const m = this.e.createMarket({
      title, cat: '加密货币', p: 0.5, closeAt, b: kind === 'hour' ? 150 : 200, featured: c.sym === 'BTC' && kind === 'day',
      desc: `${c.name}当前价格约 $${fmtPrice(price)}。预测 ${when}（北京时间）的价格是否高于 $${fmtPrice(strike)}。`,
      rules: `以币安 ${c.sym}USDT 现货在 ${when}（北京时间）之后取得的第一笔成交价为准，高于 $${fmtPrice(strike)} 结算为“是”，否则为“否”。币安数据不可用时以 OKX 同时刻价格为准；截止后 40 分钟内仍无法取得价格则取消并按成本退款。`,
      source: '币安 / OKX 公开行情', auto: { kind: 'crypto', fair: true, meta: { key, sym: c.sym, strike, period: kind } }
    });
    this.log(`[加密] 新市场 ${m.title}`);
  }
  makeRange(c, price, closeAt, key) {
    const s = c.step * 4;
    const mid = roundTo(price, s);
    const edges = [mid - 2 * s, mid - s, mid, mid + s, mid + 2 * s].map((x) => roundTo(x, c.step));
    const f = fmtPrice;
    const outcomes = [`低于 $${f(edges[0])}`, `$${f(edges[0])}–${f(edges[1])}`, `$${f(edges[1])}–${f(edges[2])}`, `$${f(edges[2])}–${f(edges[3])}`, `$${f(edges[3])}–${f(edges[4])}`, `高于 $${f(edges[4])}`];
    const when = bjLabel(closeAt);
    this.e.createMarket({
      title: `${c.name}（${c.sym}）${when} 的价格会在哪个区间？`, cat: '加密货币', outcomes, closeAt, b: 260, featured: c.sym === 'BTC',
      desc: `${c.name}当前价格约 $${f(price)}。预测本周日 ${when}（北京时间）的价格区间。`,
      rules: `以币安 ${c.sym}USDT 现货在 ${when}（北京时间）之后取得的第一笔成交价为准，落在哪个区间就结算为哪个选项（区间含下限、不含上限）。截止后 40 分钟内仍无法取得价格则取消并按成本退款。`,
      source: '币安 / OKX 公开行情', auto: { kind: 'crypto', fair: true, meta: { key, sym: c.sym, edges } }
    });
    this.log(`[加密] 新区间市场 ${c.sym} ${when}`);
  }
}

/* ======================= 足球 football-data.org ======================= */
const COMP = { PL: '英超', PD: '西甲', SA: '意甲', BL1: '德甲', FL1: '法甲', CL: '欧冠', EL: '欧联', DED: '荷甲', PPL: '葡超', ELC: '英冠', WC: '世界杯', EC: '欧洲杯', CLI: '解放者杯', BSA: '巴甲' };
class Football {
  constructor(engine, log) { this.e = engine; this.log = log; this.err = ''; this.last = 0; }
  async run(settings) {
    const key = settings.footballKey; if (!key) { this.err = '未配置 Key'; return; }
    const d = (t) => new Date(t).toISOString().slice(0, 10);
    try {
      const j = await getJSON(`https://api.football-data.org/v4/matches?dateFrom=${d(now() - 2 * DAY)}&dateTo=${d(now() + 5 * DAY)}`, { 'X-Auth-Token': key });
      this.err = ''; this.last = now();
      let made = 0;
      const openCount = Object.values(this.e.db.markets).filter((m) => m.auto && m.auto.kind === 'football' && m.status === 'open').length;
      for (const x of j.matches || []) {
        const id = 'fd' + x.id, m = this.e.get(id);
        const home = x.homeTeam.shortName || x.homeTeam.name, away = x.awayTeam.shortName || x.awayTeam.name;
        if (!home || !away) continue;
        const ko = Date.parse(x.utcDate);
        if (!m) {
          if (!['SCHEDULED', 'TIMED'].includes(x.status)) continue;
          if (ko - now() < 30 * 60e3 || ko - now() > 5 * DAY) continue;
          if (openCount + made >= (settings.footballMax || 30)) continue;
          const comp = COMP[x.competition.code] || x.competition.name;
          this.e.createMarket({
            id, title: `${comp}：${home} vs ${away}，谁会赢？`, cat: '体育', outcomes: [`${home} 胜`, '平局', `${away} 胜`], p: [0.42, 0.27, 0.31], closeAt: ko, b: 260,
            featured: ['CL', 'PL', 'WC', 'EC'].includes(x.competition.code),
            desc: `${comp}${x.matchday ? ' 第 ' + x.matchday + ' 轮' : ''}，${home} 主场迎战 ${away}，开球时间 ${bjLabel(ko)}（北京时间）。开球后停止交易。`,
            rules: '以 90 分钟常规时间（含伤停补时，不含加时赛和点球）的比分为准。比赛延期超过 48 小时或取消，按成本退款。',
            source: 'football-data.org 官方赛果', auto: { kind: 'football', meta: { mid: x.id, comp, home, away, logos: [x.homeTeam.crest || '', x.awayTeam.crest || ''], emblem: (x.competition && x.competition.emblem) || '' } }
          });
          made++;
          continue;
        }
        if (m.auto.meta && !m.auto.meta.logos) { m.auto.meta.logos = [x.homeTeam.crest || '', x.awayTeam.crest || '']; m.auto.meta.emblem = (x.competition && x.competition.emblem) || ''; this.e.touch(); }
        if (m.status === 'resolved') continue;
        const ft = (x.score && (x.score.regularTime || x.score.fullTime)) || {};
        if (['IN_PLAY', 'PAUSED'].includes(x.status)) { m.auto.live = { score: `${ft.home ?? 0} - ${ft.away ?? 0}`, status: '进行中' }; if (m.status === 'open') this.e.close(m); }
        if (x.status === 'FINISHED' && ft.home != null) {
          const w = ft.home > ft.away ? 0 : ft.home === ft.away ? 1 : 2;
          m.auto.live = { score: `${ft.home} - ${ft.away}`, status: '已结束' };
          this.e.resolve(m, w, `常规时间比分 ${ft.home} - ${ft.away}`);
          this.log(`[足球] 结算 ${m.title} → ${m.outcomes[w]}`);
        } else if (['POSTPONED', 'CANCELLED', 'SUSPENDED'].includes(x.status) && now() - ko > 48 * HOUR) {
          this.e.resolve(m, -1, '比赛延期或取消，按成本退款');
        }
      }
      if (made) this.log(`[足球] 新增 ${made} 场`);
    } catch (e) { this.err = e.message; this.log('[足球] ' + e.message); }
  }
}

/* ======================= 电竞 PandaScore ======================= */
// 美国职业联赛（NBA / NFL / NHL）：ESPN 公开比分接口，无需 Key，自带队徽和实时比分
const ESPN_LEAGUES = [
  { key: 'nba', path: 'basketball/nba', name: 'NBA', zh: 'NBA 篮球' },
  { key: 'nfl', path: 'football/nfl', name: 'NFL', zh: 'NFL 橄榄球' },
  { key: 'nhl', path: 'hockey/nhl', name: 'NHL', zh: 'NHL 冰球' },
  { key: 'mlb', path: 'baseball/mlb', name: 'MLB', zh: 'MLB 棒球' }
];
const usYmd = (t) => new Date(t - 5 * HOUR).toISOString().slice(0, 10).replace(/-/g, ''); // 美东日期
// 已过截止仍未结算的比赛：按比赛当天日期再查一次（默认赛程页只显示最近一场赛事）
const pendingDates = (db, league) => [...new Set(Object.values(db.markets).filter((x) => x.auto && x.auto.kind === 'us' && x.auto.meta && x.auto.meta.league === league && x.status !== 'resolved' && now() > x.closeAt).map((x) => usYmd(x.closeAt)))].slice(0, 4);
class UsSports {
  constructor(engine, log) { this.e = engine; this.log = log; this.err = ''; this.last = 0; }
  // UFC：每场赛事的主赛（最后 5 场对决）各开一个「谁会赢」，比赛前 7 天内开盘
  async ufc(settings) {
    if (settings.ufc === false) return 0;
    let made = 0;
    const base = 'https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard', evs = [], seen = new Set();
    for (const u of [base].concat(pendingDates(this.e.db, 'UFC').map((d) => base + '?dates=' + d))) { const j = await getJSON(u).catch(() => ({})); for (const ev of j.events || []) if (!seen.has(ev.id)) { seen.add(ev.id); evs.push(ev); } }
    for (const ev of evs) {
      const cs = ev.competitions || [];
      cs.forEach((c, k) => {
        const main = k >= cs.length - 5, A = c.competitors && c.competitors[0], B = c.competitors && c.competitors[1];
        if (!A || !B) return;
        const id = 'ufc' + c.id, m = this.e.get(id), st = (c.status && c.status.type) || {}, start = Date.parse(c.date || ev.date);
        const nm = (x) => x.athlete.displayName, img = (x) => (x.athlete.headshot && x.athlete.headshot.href) || (x.athlete.flag && x.athlete.flag.href) || '';
        if (!m) {
          if (!main || st.state !== 'pre' || start - now() < 30 * 60e3 || start - now() > 35 * DAY) return;
          const isMainEvent = k === cs.length - 1;
          this.e.createMarket({ id, title: `UFC：${nm(A)} vs ${nm(B)}，谁会赢？`, cat: '体育', outcomes: [`${nm(A)} 胜`, `${nm(B)} 胜`], p: [0.5, 0.5], closeAt: start, b: 200, featured: isMainEvent,
            desc: `${ev.name}${isMainEvent ? ' 主赛' : ''}，${(c.type && c.type.abbreviation) || ''} 级别对决，开赛时间 ${bjLabel(start)}（北京时间）。`,
            rules: '以 UFC 官方判定结果为准（KO/TKO、降服、判定均算胜）。平局、无效比赛或比赛取消，按成本退款。', source: 'ESPN / UFC 官方',
            auto: { kind: 'us', meta: { league: 'UFC', evId: ev.id, home: nm(A), away: nm(B), logos: [img(A), img(B)], emblem: '' } } });
          made++; return;
        }
        if (m.status === 'resolved') return;
        if (st.state === 'in' && m.status === 'open') this.e.close(m);
        if (st.state === 'post' && st.completed) { const w = A.winner ? 0 : B.winner ? 1 : -1; this.e.resolve(m, w, w === -1 ? '平局或无效比赛，按成本退款' : 'UFC 官方结果'); this.log(`[UFC] 结算 ${m.title}`); }
        if (['STATUS_CANCELED', 'STATUS_POSTPONED'].includes(st.name)) this.e.resolve(m, -1, '比赛取消，按成本退款');
      });
    }
    return made;
  }
  // F1：每站正赛冠军（热门车手 + 其他车手），比赛前 7 天内开盘
  async f1(settings) {
    if (settings.f1 === false) return 0;
    let made = 0;
    const base = 'https://site.api.espn.com/apis/site/v2/sports/racing/f1/scoreboard', evs = [], seen = new Set();
    for (const u of [base].concat(pendingDates(this.e.db, 'F1').map((d) => base + '?dates=' + d))) { const j = await getJSON(u).catch(() => ({})); for (const ev of j.events || []) if (!seen.has(ev.id)) { seen.add(ev.id); evs.push(ev); } }
    const FAV = ['Max Verstappen', 'Lando Norris', 'Oscar Piastri', 'Charles Leclerc', 'George Russell', 'Lewis Hamilton'];
    for (const ev of evs) {
      const race = (ev.competitions || []).find((c) => /race/i.test((c.type && c.type.abbreviation) || '')) || (ev.competitions || []).slice(-1)[0];
      if (!race) continue;
      const id = 'f1' + race.id, m = this.e.get(id), st = (race.status && race.status.type) || {}, start = Date.parse(race.date || ev.date);
      if (!m) {
        if (st.state !== 'pre' || start - now() < 30 * 60e3 || start - now() > 14 * DAY) continue;
        const names = (race.competitors || []).map((x) => x.athlete && x.athlete.displayName).filter(Boolean);
        const favs = FAV.filter((n) => !names.length || names.includes(n)).slice(0, 6);
        this.e.createMarket({ id, title: `F1 ${ev.name}：谁会赢得正赛冠军？`, cat: '体育', outcomes: favs.concat(['其他车手']), p: favs.map(() => 0.85 / favs.length).concat([0.15]), closeAt: start, b: 260, featured: true,
          desc: `一级方程式 ${ev.name}，正赛发车时间 ${bjLabel(start)}（北京时间）。`, rules: '以国际汽联公布的正赛最终名次为准（含赛后判罚）。比赛取消按成本退款。', source: 'ESPN / FIA 官方',
          auto: { kind: 'us', meta: { league: 'F1', evId: ev.id, logos: null, emblem: '' } } });
        made++; continue;
      }
      if (m.status === 'resolved') continue;
      if (st.state === 'in' && m.status === 'open') this.e.close(m);
      if (st.state === 'post' && st.completed) {
        const win = (race.competitors || []).find((x) => x.winner) || (race.competitors || []).find((x) => x.order === 1);
        if (win) { const n = win.athlete.displayName; let w = m.outcomes.indexOf(n); if (w < 0) w = m.outcomes.length - 1; this.e.resolve(m, w, '冠军：' + n); this.log(`[F1] 结算 ${m.title} → ${n}`); }
      }
    }
    return made;
  }
  async run(settings) {
    if (settings.usSports === false) return;
    const ymd = (t) => new Date(t - 5 * HOUR).toISOString().slice(0, 10).replace(/-/g, ''); // 美东日期
    try {
      let made = 0;
      for (const L of ESPN_LEAGUES) {
        // 今天、明天开新盘；另外把已开赛未结算的比赛所在日期也查一遍（之前只查今明两天，跨日的比赛会一直挂着不结算）
        const ds = new Set([ymd(now() - 24 * HOUR), ymd(now()), ymd(now() + 24 * HOUR)]);
        for (const x of Object.values(this.e.db.markets)) if (x.auto && x.auto.kind === 'us' && x.auto.meta && x.auto.meta.path === L.path && x.status !== 'resolved' && now() > x.closeAt) ds.add(ymd(x.closeAt));
        for (const d of [...ds].slice(0, 6)) {
          const j = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/${L.path}/scoreboard?dates=${d}`);
          for (const ev of j.events || []) {
            const c = ev.competitions && ev.competitions[0]; if (!c) continue;
            const home = c.competitors.find((x) => x.homeAway === 'home'), away = c.competitors.find((x) => x.homeAway === 'away');
            if (!home || !away) continue;
            const id = 'es' + L.key + ev.id, m = this.e.get(id), st = ev.status && ev.status.type || {};
            const start = Date.parse(ev.date);
            const H = home.team.shortDisplayName || home.team.displayName, A = away.team.shortDisplayName || away.team.displayName;
            if (!m) {
              if (st.state !== 'pre' || start - now() < 20 * 60e3 || start - now() > 40 * HOUR) continue;
              const open = Object.values(this.e.db.markets).filter((x) => x.auto && x.auto.kind === 'us' && x.status === 'open').length;
              if (open >= (settings.usMax || 30)) continue;
              this.e.createMarket({
                id, title: `${L.name}：${A} @ ${H}，谁会赢？`, cat: '体育', outcomes: [`${H} 胜`, `${A} 胜`], p: [0.55, 0.45], closeAt: start, b: 240, featured: L.key === 'nba',
                desc: `${L.zh}，${A}（客）对阵 ${H}（主），开赛时间 ${bjLabel(start)}（北京时间）。开赛后停止交易。`,
                rules: '以官方最终比分为准（含加时）。比赛取消、延期超过 48 小时或以平局结束，按成本退款。',
                source: 'ESPN 官方比分', auto: { kind: 'us', meta: { league: L.name, evId: ev.id, path: L.path, home: H, away: A, logos: [home.team.logo || '', away.team.logo || ''], emblem: '' } }
              });
              made++;
              continue;
            }
            if (m.status === 'resolved') continue;
            const sc = `${home.score ?? 0} - ${away.score ?? 0}`;
            if (st.state === 'in') { m.auto.live = { score: sc, status: '进行中 ' + (st.shortDetail || '') }; if (m.status === 'open') this.e.close(m); this.e.touch(); }
            if (st.state === 'post' && st.completed) {
              m.auto.live = { score: sc, status: '已结束' };
              const w = home.winner ? 0 : away.winner ? 1 : -1;
              this.e.resolve(m, w, w === -1 ? '平局或无结果，按成本退款' : `比分 ${sc}（主-客）`);
              this.log(`[${L.name}] 结算 ${m.title} → ${w === -1 ? '退款' : m.outcomes[w]}`);
            }
            if (['STATUS_POSTPONED', 'STATUS_CANCELED'].includes(st.name) && now() - start > 48 * HOUR) this.e.resolve(m, -1, '比赛取消或延期，按成本退款');
          }
        }
      }
      made += await this.ufc(settings) + await this.f1(settings);
      this.err = ''; this.last = now();
      if (made) this.log(`[美职联赛] 新增 ${made} 场`);
    } catch (e) { this.err = e.message; this.log('[美职联赛] ' + e.message); }
  }
}

const GAME = { 'League of Legends': '英雄联盟', 'LoL': '英雄联盟', 'Counter-Strike': 'CS2', 'CS:GO': 'CS2', 'Dota 2': 'Dota 2', 'Valorant': '无畏契约', 'King of Glory': '王者荣耀', 'Mobile Legends: Bang Bang': '无尽对决', 'Rainbow 6 Siege': '彩虹六号' };
class Esports {
  constructor(engine, log) { this.e = engine; this.log = log; this.err = ''; this.last = 0; }
  async run(settings) {
    const key = settings.esportsKey; if (!key) { this.err = '未配置 Key'; return; }
    const H = { Authorization: 'Bearer ' + key, Accept: 'application/json' };
    try {
      const up = await getJSON('https://api.pandascore.co/matches/upcoming?sort=begin_at&per_page=100', H);
      this.err = ''; this.last = now();
      let made = 0;
      const openCount = Object.values(this.e.db.markets).filter((m) => m.auto && m.auto.kind === 'esports' && m.status === 'open').length;
      for (const x of up) {
        const id = 'ps' + x.id; if (this.e.get(id)) continue;
        if (!x.opponents || x.opponents.length !== 2) continue;
        const begin = Date.parse(x.begin_at || x.scheduled_at);
        if (!(begin - now() > 20 * 60e3 && begin - now() < 48 * HOUR)) continue;
        const tier = (x.tournament && x.tournament.tier) || '';
        if (tier && !(settings.esportsTier === 'all' ? ['s', 'a', 'b', 'c'] : ['s', 'a']).includes(tier)) continue;
        if (openCount + made >= (settings.esportsMax || 30)) continue;
        const A = x.opponents[0].opponent, B = x.opponents[1].opponent;
        const game = GAME[x.videogame && x.videogame.name] || (x.videogame && x.videogame.name) || '电竞';
        const league = [x.league && x.league.name, x.serie && x.serie.full_name].filter(Boolean).join(' ');
        this.e.createMarket({
          id, title: `${game} ${league}：${A.name} vs ${B.name}，谁会赢？`, cat: '电竞', outcomes: [`${A.name} 胜`, `${B.name} 胜`], p: [0.5, 0.5], closeAt: begin, b: 220,
          featured: tier === 's',
          desc: `${game} ${league}${x.number_of_games ? '，BO' + x.number_of_games : ''}。比赛开始时间 ${bjLabel(begin)}（北京时间），开赛后停止交易。`,
          rules: '以赛事官方公布的整场比赛胜者为准。比赛取消、弃权未进行或延期超过 48 小时，按成本退款。',
          source: 'PandaScore 赛事数据', auto: { kind: 'esports', meta: { id: x.id, A: A.id, B: B.id, game, league, logos: [A.image_url || '', B.image_url || ''], emblem: (x.league && x.league.image_url) || '' } }
        });
        made++;
      }
      // 结算：查询已开赛未结算的比赛
      const pending = Object.values(this.e.db.markets).filter((m) => m.auto && m.auto.kind === 'esports' && m.status !== 'resolved' && now() >= m.closeAt);
      for (let k = 0; k < pending.length; k += 50) {
        const ids = pending.slice(k, k + 50).map((m) => m.auto.meta.id).join(',');
        const res = await getJSON(`https://api.pandascore.co/matches?filter[id]=${ids}&per_page=50`, H);
        for (const x of res) {
          const m = this.e.get('ps' + x.id); if (!m) continue;
          if (x.status === 'running') { const r = (x.results || []).map((r) => r.score).join(' - '); m.auto.live = { score: r, status: '进行中' }; if (m.status === 'open') this.e.close(m); }
          if (x.status === 'finished' && x.winner_id) {
            const w = x.winner_id === m.auto.meta.A ? 0 : x.winner_id === m.auto.meta.B ? 1 : -1;
            m.auto.live = { score: (x.results || []).map((r) => r.score).join(' - '), status: '已结束' };
            this.e.resolve(m, w, w === -1 ? '无法确认胜者，按成本退款' : `比分 ${m.auto.live.score}`);
          } else if (x.status === 'canceled' || (x.forfeit && !x.winner_id) || (x.status !== 'finished' && now() - m.closeAt > 48 * HOUR)) {
            this.e.resolve(m, -1, '比赛取消或延期，按成本退款');
          }
        }
      }
      if (made) this.log(`[电竞] 新增 ${made} 场`);
    } catch (e) { this.err = e.message; this.log('[电竞] ' + e.message); }
  }
}

/* ======================= 新闻热度 ======================= */
function bigrams(s) { s = s.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase(); const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; }
function similar(a, b) { let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.max(1, Math.min(a.size, b.size)); }
// 热度 = 24 小时内有多少条相似标题（不同媒体报道同一件事）+ 头条加分 + 时效
const GRAMS = new WeakMap(); // 不写进 news.json，避免重启后缓存变成普通对象
function hotScore(item, pool) {
  const g = bigrams(item.title); let n = 0;
  for (const o of pool) { if (o === item) continue; let og = GRAMS.get(o); if (!og) { og = bigrams(o.title); GRAMS.set(o, og); } if (similar(g, og) >= 0.45) n++; }
  const ageH = (now() - item.t) / HOUR;
  return n * 3 + (item.top ? 4 : 0) + Math.max(0, 6 - ageH) * 0.5 + (item.catWeight || 0);
}

module.exports = { Crypto, Football, Esports, UsSports, hotScore, bigrams, similar, COINS, fmtPrice, bjLabel };
