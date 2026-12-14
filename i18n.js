'use strict';
/*
 * 自动多语言：网站以简体中文为源语言，页面上出现的所有中文（界面文字、题目、选项、新闻、评论）
 * 都会自动交给 AI 翻译成其他 7 种语言，结果永久缓存，同一句话只翻译一次。
 * 数字会被替换成 {0} {1} 这样的占位符，所以「剩 3 小时」「剩 5 小时」共用一条翻译。
 */
const fs = require('fs');
const path = require('path');

const LANGS = {
  en: { name: 'English', locale: 'en', ai: 'English (US)' },
  tw: { name: '繁體中文', locale: 'zh-TW', ai: 'Traditional Chinese (as used in Taiwan and Hong Kong)' },
  es: { name: 'Español', locale: 'es', ai: 'Spanish (neutral Latin American)' },
  pt: { name: 'Português', locale: 'pt-BR', ai: 'Brazilian Portuguese' },
  id: { name: 'Bahasa Indonesia', locale: 'id', ai: 'Indonesian' },
  ja: { name: '日本語', locale: 'ja', ai: 'Japanese' },
  ko: { name: '한국어', locale: 'ko', ai: 'Korean' }
};
const HAN = /[㐀-鿿]/;
function norm(s) {
  const vals = [];
  const k = String(s).replace(/\s+/g, ' ').trim().replace(/\d+(?:[.,:]\d+)*/g, (m) => { vals.push(m); return '{' + (vals.length - 1) + '}'; });
  return { k, vals };
}
const fill = (t, vals) => t.replace(/\{(\d+)\}/g, (m, i) => (vals[+i] !== undefined ? vals[+i] : m));
const phCount = (s) => (s.match(/\{\d+\}/g) || []).length;

const PROMPT = (lang) => `You are a senior localization translator for "知几 / Zhiji", a prediction-market website where users predict real-world outcomes (crypto prices, football, NBA, esports, tech and entertainment news) using free virtual points.
Translate every Simplified Chinese string in the input array into ${lang}.
Accuracy rules (very important):
1. Translate the meaning exactly and completely: no additions, no omissions, no explanations. Keep the same tone (UI labels stay short; news text stays neutral and journalistic).
2. Placeholders like {0} {1} stand for numbers. Keep every placeholder exactly once, unchanged, moved to the grammatically correct position. Example: "剩 {0} 小时" -> English "{0}h left".
3. Keep emoji, symbols, $ amounts, %, URLs, ticker symbols (BTC, ETH) unchanged.
4. Use the official, commonly used name in the target language for people, teams, leagues, companies, games, films and places (e.g. 比特币 -> Bitcoin, 英超 -> Premier League, 英雄联盟 -> League of Legends). Do not invent names; if unsure, keep the original Latin spelling.
5. Prediction-market terms: 预测市场 = prediction market; 积分 = points (virtual, never money); 是/否 = Yes/No; 买入 = Buy; 卖出 = Sell; 份额 = shares; 持仓 = portfolio/positions; 结算 = resolve/settlement; 截止 = closes/closing; 成交/交易量 = volume; 概率 = chance/probability; 签到 = daily check-in; 排行榜 = leaderboard. Use the standard equivalents in the target language.
6. Strings that are only names, codes or already not Chinese: return them unchanged.
Output only JSON: {"t": [translations in the same order, same count]}`;

class I18n {
  constructor(dir, chatJSON, log, cfgRef) {
    this.dir = path.join(dir, 'i18n'); fs.mkdirSync(this.dir, { recursive: true });
    this.chat = chatJSON; this.log = log; this.cfg = cfgRef;
    this.cache = {}; this.queue = {}; this.dirty = {}; this.fails = {};
    this.today = ''; this.calls = 0; this.busy = false;
    for (const l of Object.keys(LANGS)) {
      try { this.cache[l] = JSON.parse(fs.readFileSync(path.join(this.dir, l + '.json'), 'utf8')); } catch (e) { this.cache[l] = {}; }
      this.queue[l] = new Set();
    }
    setInterval(() => this.save(), 5000).unref();
    setInterval(() => this.work().catch((e) => this.log('[翻译] ' + e.message)), 4500).unref();
  }
  save() {
    for (const l of Object.keys(this.dirty)) {
      try { fs.writeFileSync(path.join(this.dir, l + '.json.tmp'), JSON.stringify(this.cache[l])); fs.renameSync(path.join(this.dir, l + '.json.tmp'), path.join(this.dir, l + '.json')); } catch (e) { this.log('[翻译保存] ' + e.message); }
    }
    this.dirty = {};
  }
  has(lang) { return !!LANGS[lang]; }
  // 整句翻译（命中缓存才返回），没有则加入队列
  tr(lang, s, enqueue = true) {
    if (!LANGS[lang] || !s || !HAN.test(s)) return null;
    const { k, vals } = norm(s);
    const t = this.cache[lang][k];
    if (t != null) return fill(t, vals);
    if (enqueue) this.add(lang, k);
    return null;
  }
  add(lang, k) { if (LANGS[lang] && k && HAN.test(k) && k.length <= 4000 && this.cache[lang][k] == null && (this.fails[lang + k] || 0) < 3) this.queue[lang].add(k); }
  addAll(s) { if (!s || !HAN.test(s)) return; const { k } = norm(s); for (const l of Object.keys(LANGS)) this.add(l, k); }
  lookup(lang, keys) { const out = {}; for (const k of keys) { const t = this.cache[lang][k]; if (t != null) out[k] = t; } return out; }
  dict(lang, maxLen = 160) { const out = {}; const c = this.cache[lang] || {}; for (const k in c) if (k.length <= maxLen) out[k] = c[k]; return out; }
  stats() { const o = {}; for (const l of Object.keys(LANGS)) o[l] = { done: Object.keys(this.cache[l]).length, queued: this.queue[l].size }; return { langs: o, callsToday: this.calls }; }
  async work() {
    if (this.busy || !this.cfg().llm.apiKey || this.cfg().i18n === false) return;
    const d = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    if (d !== this.today) { this.today = d; this.calls = 0; }
    if (this.calls >= (+this.cfg().i18nDailyCalls || 800)) return;
    // 轮流处理各语言：短句 40 条一批，长段落单独翻译
    const lang = Object.keys(LANGS).sort((a, b) => this.queue[b].size - this.queue[a].size)[0];
    const q = this.queue[lang]; if (!q.size) return;
    const batch = []; let chars = 0;
    for (const k of q) { if (batch.length && (batch.length >= 40 || chars + k.length > 3500)) break; batch.push(k); chars += k.length; if (k.length > 600) break; }
    for (const k of batch) q.delete(k);
    this.busy = true; this.calls++;
    try {
      const a = await this.chat(PROMPT(LANGS[lang].ai), JSON.stringify(batch), 120000);
      const t = Array.isArray(a.t) ? a.t : Array.isArray(a.items) ? a.items : [];
      let ok = 0;
      batch.forEach((k, i) => {
        const v = typeof t[i] === 'string' ? t[i].trim() : '';
        if (v && phCount(v) === phCount(k) && !(!['tw', 'ja'].includes(lang) && HAN.test(v))) { this.cache[lang][k] = v; ok++; }
        else { this.fails[lang + k] = (this.fails[lang + k] || 0) + 1; if (this.fails[lang + k] < 3) q.add(k); }
      });
      if (ok) this.dirty[lang] = 1;
    } catch (e) {
      for (const k of batch) q.add(k);
      this.log('[翻译] ' + LANGS[lang].name + ' ' + e.message);
      await new Promise((r) => setTimeout(r, 15000));
    } finally { this.busy = false; }
  }
}
module.exports = { I18n, LANGS, norm, fill, HAN };
