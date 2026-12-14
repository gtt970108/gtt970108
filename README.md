# 知几 · 预测市场（虚拟积分版）

> 本分支只放预测市场，与 rstart / rstart 盲盒无关。全站使用虚拟积分：不可充值、提现或兑换。

## 功能
- 前台：首页（推荐轮播、实时行情、成交滚动、涨跌榜、即将截止、新上线）、分类页、市场详情（走势图、订单簿、持有人、讨论、相关新闻、规则）、买入/卖出、持仓、钱包与签到、排行榜、实时动态。手机与电脑自适应，SSE 实时推送。
- 自动出题：
  - 加密货币：币安公开行情（备用 OKX），每小时 / 每天 20:00 / 每周日 20:00 自动开盘并自动结算。
  - 足球：football-data.org（免费 Key），赛前 48 小时内开盘，赛果自动结算。
  - 电竞：PandaScore（免费 Key），顶级赛事自动开盘与结算。
  - 热点新闻：Google 新闻 RSS 按热度排序，交给 AI 出题，后台审核后上线。
- SEO：每个市场服务端渲染的独立网址 `/m/<id>/<标题>`、分类页 `/c/<分类>`、`sitemap.xml`、`robots.txt`、Open Graph、JSON-LD（含 SportsEvent）。
- 后台：`/admin`（管理员口令登录，不在前台出现）——概览、AI 出题审核与修改、市场管理（结算/停止/推荐/隐藏）、手动出题、数据源 Key 与设置。

## 安装 / 升级
```
bash install-server.sh gemini hex-<Key的十六进制>     # 首次
bash install-server.sh                                 # 升级，保留配置和数据
```
程序目录 `/opt/prediction-market`，服务名 `prediction-market`，对外端口 8080。卸载：`bash uninstall-server.sh`。
