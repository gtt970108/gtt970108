'use strict';
/*
 * 预测市场核心：市场、用户、交易、结算、机器人活跃度
 * 所有数据由服务器统一管理（虚拟积分，不可充值、提现或兑换）
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const START_BALANCE = 1000;
const DAILY_BONUS = 100;
const BOT_NAMES = ['量化小王', '北极狐', '慢慢来', '逆向者', '数据控', '村口老李', '链上观察员', '夜猫子'];

const now = () => Date.now();
const uid = (n = 6) => crypto.randomBytes(n).toString('hex');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------------- LMSR 自动做市商 ---------------- */
function probs(m) {
  const mx = Math.max(...m.q);
  const ex = m.q.map((x) => Math.exp((x - mx) / m.b));
  const s = ex.reduce((a, c) => a + c, 0);
  return ex.map((e) => e / s);
}
// 花 X 积分买入第 i 个结果得到的份额
function sharesFor(m, i, X) { const p = probs(m)[i]; return m.b * Math.log((Math.exp(X / m.b) - 1 + p) / p); }
// 卖出 sh 份拿回的积分
function proceedsFor(m, i, sh) { const p = probs(m)[i]; return -m.b * Math.log(1 - p + p * Math.exp(-sh / m.b)); }

function slugText(title) {
  return String(title).replace(/[？?！!，,。.：:；;、“”"'‘’（）()【】\[\]{}<>《》\/\\|#%&+=]/g, ' ').trim().replace(/\s+/g, '-').slice(0, 48);
}

function lgOf(m) {
  const k = m.auto && m.auto.kind, mt = (m.auto && m.auto.meta) || {};
  if (k === 'football') return mt.comp || '足球';
  if (k === 'us') return mt.league || '体育';
  if (k === 'esports') return mt.game || '电竞';
  if (k === 'crypto') return mt.sym || '加密货币';
  return m.cat;
}
class Engine {
  constructor(dir) {
    this.file = path.join(dir, 'db.json');
    this.conf = { fee: 0.01, ref: 0.3, bonus: 100 };
    this.db = { users: {}, markets: {}, pos: {}, trades: [], ledger: {}, settings: {}, meta: {} };
    try { Object.assign(this.db, JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch (e) { /* 首次运行 */ }
    this.dirty = false;
    this.listeners = new Set();
    this.recent = []; // 最近成交（实时推送用）
    this.ensureBots();
    setInterval(() => this.flush(), 3000).unref();
  }

  /* ---------- 存储 ---------- */
  touch() { this.dirty = true; }
  flush(force) {
    if (!this.dirty && !force) return;
    this.dirty = false;
    try {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.db));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('[保存失败]', e.message); }
  }

  /* ---------- 用户 ---------- */
  ensureBots() {
    BOT_NAMES.forEach((name, k) => {
      const id = 'bot' + k;
      if (!this.db.users[id]) this.db.users[id] = { id, name, bot: true, balance: 5000, created: now() };
    });
  }
  createUser(ref) {
    const id = 'u' + uid(5);
    const token = uid(24);
    const u = { id, name: '用户' + id.slice(-4).toUpperCase(), token, balance: START_BALANCE, created: now(), lastBonus: '' };
    const inv = ref && this.db.users[ref];
    if (inv && !inv.bot) u.ref = inv.id;
    this.db.users[id] = u;
    this.led(id, '注册奖励', START_BALANCE);
    this.touch();
    return u;
  }
  byToken(token) {
    if (!token) return null;
    if (!this._tokIdx || this._tokIdxN !== Object.keys(this.db.users).length) {
      this._tokIdx = new Map(Object.values(this.db.users).filter((u) => u.token).map((u) => [u.token, u.id]));
      this._tokIdxN = Object.keys(this.db.users).length;
    }
    const id = this._tokIdx.get(token);
    return id ? this.db.users[id] : null;
  }
  rename(u, name) {
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (name.length < 2) throw new Error('昵称至少 2 个字');
    if (Object.values(this.db.users).some((x) => x.id !== u.id && x.name === name)) throw new Error('这个昵称已被使用');
    u.name = name; this.touch();
  }
  bonus(u) {
    const d = new Date(now() + 8 * 3600e3).toISOString().slice(0, 10);
    if (u.lastBonus === d) throw new Error('今天已经签到过了');
    u.lastBonus = d; u.balance += DAILY_BONUS; this.led(u.id, '每日签到', DAILY_BONUS); this.touch();
  }
  led(id, text, amt, merge) {
    if (!this.db.users[id] || this.db.users[id].bot || Math.abs(amt) < 0.005) return;
    const L = (this.db.ledger[id] = this.db.ledger[id] || []);
    // 同类小额流水（如邀请返佣）一小时内合并成一条
    if (merge && L[0] && L[0].text === text && now() - L[0].t < 3600e3) { L[0].amt = Math.round((L[0].amt + amt) * 100) / 100; L[0].bal = Math.round(this.db.users[id].balance * 100) / 100; L[0].t = now(); return; }
    L.unshift({ t: now(), text, amt: Math.round(amt * 100) / 100, bal: Math.round(this.db.users[id].balance * 100) / 100 });
    if (L.length > 200) L.length = 200;
  }

  /* ---------- 市场 ---------- */
  createMarket(d) {
    const outcomes = d.outcomes && d.outcomes.length > 2 ? d.outcomes : (d.outcomes || ['是', '否']);
    const n = outcomes.length;
    let p = Array.isArray(d.p) ? d.p.slice() : (n === 2 ? [d.p ?? 0.5, 1 - (d.p ?? 0.5)] : outcomes.map(() => 1 / n));
    p = p.map((x) => clamp(Number(x) || 1 / n, 0.02, 0.98));
    const s = p.reduce((a, c) => a + c, 0); p = p.map((x) => x / s);
    const b = d.b || (n > 2 ? 220 : 180);
    const id = d.id || uid(4);
    const t = now();
    const m = {
      id, slug: slugText(d.title), title: String(d.title).slice(0, 100), desc: d.desc || '', cat: d.cat || '其他',
      type: n === 2 && outcomes[0] === '是' ? 'binary' : 'multi', outcomes, b,
      q: p.map((x) => b * Math.log(x)), truth: p.slice(), volume: 0, traders: 0,
      status: 'open', winner: null, createdAt: t, closeAt: d.closeAt, resolvedAt: null,
      rules: d.rules || '', source: d.source || '', auto: d.auto || null, featured: !!d.featured,
      hist: [[t, ...p.map((x) => +x.toFixed(4))]], comments: [], news: d.news || []
    };
    this.db.markets[id] = m;
    this.touch();
    this.emit({ type: 'market', id });
    return m;
  }
  get(id) { return this.db.markets[id]; }
  tradable(m, t = now()) { return m && m.status === 'open' && t < m.closeAt; }
  pushHist(m, t) {
    const p = probs(m).map((x) => +x.toFixed(4));
    const h = m.hist, last = h[h.length - 1];
    if (last && h.length > 1 && t - last[0] < 60e3) h[h.length - 1] = [t, ...p]; else h.push([t, ...p]);
    if (h.length > 600) m.hist = [...h.slice(0, -300).filter((_, k) => k % 2 === 0), ...h.slice(-300)];
  }
  posOf(uidv, mid) { return (this.db.pos[uidv] && this.db.pos[uidv][mid]) || null; }

  /* ---------- 手续费与邀请返佣（全部是虚拟积分） ---------- */
  feeOf(u, amt) { return u.bot ? 0 : Math.round(amt * (this.conf.fee || 0) * 100) / 100; }
  payFee(u, fee, vol) {
    u.vol = (u.vol || 0) + vol; u.fees = (u.fees || 0) + fee;
    const inv = u.ref && this.db.users[u.ref];
    if (!inv) return;
    const c = Math.round(fee * (this.conf.ref || 0) * 100) / 100;
    if (c > 0) { inv.balance += c; inv.refEarned = (inv.refEarned || 0) + c; u.refGiven = (u.refGiven || 0) + c; this.led(inv.id, '邀请返佣', c, true); }
    // 被邀请人累计交易满 50 积分：邀请人获得一次性奖励
    if (!u.refBonusDone && u.vol >= 50 && this.conf.bonus > 0) { u.refBonusDone = 1; inv.balance += this.conf.bonus; inv.refEarned = (inv.refEarned || 0) + this.conf.bonus; this.led(inv.id, `邀请奖励 · ${u.name} 完成首次交易`, this.conf.bonus); }
  }
  buy(u, m, i, X, t = now()) {
    X = Math.round(Number(X) * 100) / 100;
    if (!this.tradable(m, t)) throw new Error('这个市场已停止交易');
    if (!(i >= 0 && i < m.outcomes.length)) throw new Error('选项不正确');
    if (!(X >= 1)) throw new Error('最少买 1 积分');
    if (X > u.balance + 1e-9) throw new Error('积分不足');
    if (X > 100000) throw new Error('单笔太大');
    const fee = this.feeOf(u, X), net = X - fee;
    const sh = sharesFor(m, i, net);
    const avg = X / sh;
    m.q[i] += sh; m.volume += X;
    u.balance -= X;
    if (!u.bot) this.payFee(u, fee, X);
    const P = (this.db.pos[u.id] = this.db.pos[u.id] || {});
    const pm = (P[m.id] = P[m.id] || {});
    if (!pm[i]) { pm[i] = { sh: 0, cost: 0 }; m.traders = (m.traders || 0) + (Object.keys(pm).length === 1 ? 1 : 0); }
    pm[i].sh += sh; pm[i].cost += X;
    this.pushHist(m, t);
    this.led(u.id, `买入「${m.outcomes[i]}」· ${m.title}`, -X);
    this.logTrade({ t, uid: u.id, name: u.name, bot: !!u.bot, mid: m.id, i, side: 'buy', amt: X, sh, avg, fee });
    return { shares: sh, avg, cost: X, fee };
  }
  sell(u, m, i, sh, t = now()) {
    if (!this.tradable(m, t)) throw new Error('这个市场已停止交易');
    const pm = this.posOf(u.id, m.id);
    const p = pm && pm[i];
    if (!p || p.sh <= 0) throw new Error('你没有持有这个选项');
    sh = Number(sh);
    if (!(sh > 0)) throw new Error('请输入份额');
    if (Math.abs(sh - p.sh) < 1e-3) sh = p.sh;
    if (sh > p.sh + 1e-6) throw new Error('持有份额不足');
    const gross = proceedsFor(m, i, sh), fee = this.feeOf(u, gross), got = gross - fee;
    m.q[i] -= sh; m.volume += gross;
    u.balance += got;
    if (!u.bot) this.payFee(u, fee, gross);
    p.cost *= 1 - sh / p.sh; p.sh -= sh;
    if (p.sh < 1e-6) delete pm[i];
    if (!Object.keys(pm).length) delete this.db.pos[u.id][m.id];
    this.pushHist(m, t);
    this.led(u.id, `卖出「${m.outcomes[i]}」· ${m.title}`, got);
    this.logTrade({ t, uid: u.id, name: u.name, bot: !!u.bot, mid: m.id, i, side: 'sell', amt: got, sh, avg: got / sh, fee });
    return { got, avg: got / sh, fee };
  }
  logTrade(tr) {
    tr.amt = Math.round(tr.amt * 100) / 100;
    this.db.trades.unshift(tr);
    if (this.db.trades.length > 5000) this.db.trades.length = 4000;
    this.recent.unshift(tr); if (this.recent.length > 50) this.recent.length = 50;
    this.touch();
    this.emit({ type: 'trade', trade: this.pubTrade(tr), mid: tr.mid });
  }
  pubTrade(tr) { const m = this.get(tr.mid); return { t: tr.t, name: tr.name, bot: tr.bot, mid: tr.mid, title: m ? m.title : '', outcome: m ? m.outcomes[tr.i] : '', side: tr.side, amt: tr.amt }; }

  close(m, t = now()) { if (m.status === 'open') { m.status = 'closed'; m.closeAt = Math.min(m.closeAt, t); this.touch(); this.emit({ type: 'market', id: m.id }); } }
  // w = 结果下标；-1 = 取消并按成本退款
  resolve(m, w, note) {
    if (m.status === 'resolved') return;
    for (const uidv of Object.keys(this.db.pos)) {
      const pm = this.db.pos[uidv][m.id]; if (!pm) continue;
      let pay = 0;
      for (const i in pm) pay += w === -1 ? pm[i].cost : (+i === w ? pm[i].sh : 0);
      const u = this.db.users[uidv];
      if (u) { u.balance += pay; if (pay > 0) this.led(uidv, `${w === -1 ? '市场取消退款' : '结算派彩'} · ${m.title}`, pay); }
      delete this.db.pos[uidv][m.id];
    }
    m.status = 'resolved'; m.winner = w; m.resolvedAt = now(); m.resolveNote = note || '';
    if (w >= 0) m.hist.push([now(), ...m.outcomes.map((_, k) => (k === w ? 1 : 0))]);
    this.touch();
    this.emit({ type: 'market', id: m.id });
  }

  /* ---------- 统计 ---------- */
  vol24(m) { const t = now() - 864e5; let v = 0; for (const tr of this.db.trades) { if (tr.t < t) break; if (tr.mid === m.id) v += tr.amt; } return v; }
  change24(m, i) {
    const p = probs(m)[i], t = now() - 864e5; let old = m.hist[0];
    for (const h of m.hist) { if (h[0] <= t) old = h; else break; }
    return p - old[i + 1];
  }
  holders(m) { let n = 0; for (const k in this.db.pos) if (this.db.pos[k][m.id]) n++; return n; }
  netWorth(uidv) {
    const u = this.db.users[uidv]; if (!u) return 0;
    let v = u.balance; const P = this.db.pos[uidv] || {};
    for (const mid in P) { const m = this.get(mid); if (!m) continue; const p = probs(m); for (const i in P[mid]) v += P[mid][i].sh * p[i]; }
    return v;
  }

  /* ---------- 对外数据 ---------- */
  summary(m, light) {
    const p = probs(m);
    const lead = m.type === 'binary' ? 0 : p.indexOf(Math.max(...p));
    const o = {
      id: m.id, slug: m.slug, title: m.title, cat: m.cat, type: m.type, outcomes: m.outcomes,
      p: p.map((x) => +x.toFixed(4)), status: m.status, winner: m.winner, closeAt: m.closeAt, createdAt: m.createdAt,
      volume: Math.round(m.volume), vol24: Math.round(this.vol24(m)), holders: this.holders(m), chg: +this.change24(m, lead).toFixed(4),
      lead, auto: m.auto ? m.auto.kind : null, logos: m.auto && m.auto.meta && m.auto.meta.logos ? m.auto.meta.logos : undefined, emblem: m.auto && m.auto.meta && m.auto.meta.emblem ? m.auto.meta.emblem : undefined, sym: m.auto && m.auto.kind === 'crypto' ? m.auto.meta.sym : undefined, img: m.auto && m.auto.meta && m.auto.meta.img ? m.auto.meta.img : undefined, featured: !!m.featured, live: m.auto && m.auto.live ? m.auto.live : undefined, lg: lgOf(m), sub: m.auto && m.auto.kind === 'esports' ? m.auto.meta.league : undefined
    };
    if (!light) Object.assign(o, { b: m.b, q: m.q, rules: m.rules, source: m.source, desc: m.desc, hist: m.hist, comments: m.comments.slice(0, 50), news: (m.news || []).slice(0, 20), resolvedAt: m.resolvedAt, resolveNote: m.resolveNote, meta: m.auto ? m.auto.meta : null });
    return o;
  }

  /* ---------- 实时推送 ---------- */
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(ev) { for (const fn of this.listeners) { try { fn(ev); } catch (e) { /* 忽略断开的连接 */ } } }

  /* ---------- 机器人：保持市场活跃 ---------- */
  botStep() {
    const t = now();
    const open = Object.values(this.db.markets).filter((m) => this.tradable(m, t));
    if (!open.length) return;
    // 热门（成交多、刚上线、即将截止）的市场被交易得更频繁
    const weights = open.map((m) => 1 + Math.min(5, m.volume / 2000) + (t - m.createdAt < 3 * 3600e3 ? 2 : 0) + (m.closeAt - t < 2 * 3600e3 ? 2 : 0) + (m.featured ? 2 : 0));
    let r = Math.random() * weights.reduce((a, c) => a + c, 0), m = open[0];
    for (let k = 0; k < open.length; k++) { r -= weights[k]; if (r <= 0) { m = open[k]; break; } }
    const bots = Object.values(this.db.users).filter((u) => u.bot);
    const bot = bots[Math.floor(Math.random() * bots.length)];
    if (bot.balance < 200) bot.balance += 2000; // 机器人只用于制造流动性，余额自动补充
    if (!m.truth || m.truth.length !== m.outcomes.length) m.truth = probs(m);
    if (!m.truth0 || m.truth0.length !== m.outcomes.length) m.truth0 = m.truth.slice();
    if (!(m.auto && m.auto.fair)) { // 没有外部公允价时：真实概率小幅随机漂移，并缓慢回归初始判断，避免越漂越离谱
      m.truth = m.truth.map((x, i) => clamp(x + (m.truth0[i] - x) * 0.02 + (Math.random() - 0.5) * 0.006, 0.03, 0.97));
      const s = m.truth.reduce((a, c) => a + c, 0); m.truth = m.truth.map((x) => x / s);
    }
    const p = probs(m);
    const pm = this.posOf(bot.id, m.id);
    try {
      // 找出价格偏离公允价最多的选项：偏高的卖、偏低的买，每次只推动一小部分差距，让走势平稳
      let hi = -1, hv = 0, lo = 0, lv = -9;
      for (let i = 0; i < p.length; i++) { const g = m.truth[i] - p[i]; if (g > lv) { lv = g; lo = i; } if (-g > hv && pm && pm[i] && pm[i].sh > 1) { hv = -g; hi = i; } }
      if (hi >= 0 && hv > 0.015 && Math.random() < 0.4) {
        const sh = Math.min(pm[hi].sh * (0.1 + Math.random() * 0.3), m.b * hv * 0.6);
        if (sh > 0.5) { this.sell(bot, m, hi, sh, t); return; }
      }
      const gap = Math.max(0, lv);
      // 偏差很小时只做零星小单（提供成交量），偏差大时按差距的 20%~50% 推动
      const amt = gap < 0.008 ? 1 + Math.random() * Math.min(8, m.b * 0.02) : Math.min(m.b * 0.25, m.b * gap * (0.2 + Math.random() * 0.3) + Math.random() * 4);
      const pick = gap < 0.008 ? Math.floor(Math.random() * p.length) : lo;
      this.buy(bot, m, pick, Math.max(1, Math.round(amt * 10) / 10), t);
    } catch (e) { /* 忽略 */ }
  }
}

module.exports = { lgOf, Engine, probs, sharesFor, proceedsFor, slugText, START_BALANCE };
