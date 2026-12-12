# AI 员工团队（ai-staff）

一套通用的 AI 员工技能：每个员工是一个独立的 Skill（`skills/<岗位>/SKILL.md`），写明职责、工作流程、交付格式、红线和常用工具。内容不绑定任何具体网站或项目，可用于任何新业务（包括预测市场网站）。

## 花名册

| # | 员工 | 文件夹 | 负责 |
|---|---|---|---|
| 0 | 技术负责人 / 总调度 | `team-lead` | 拆解目标、派工、技术决策、质量把关 |
| 1 | 客服专员 | `customer-support` | 咨询、投诉、工单、FAQ |
| 2 | SEO 专员 | `seo-specialist` | 技术 SEO、关键词、页面优化、结构化数据 |
| 3 | UI/UX 产品经理 | `product-designer` | PRD、流程、线框、视觉、可用性 |
| 4 | 数据分析师 | `data-analyst` | 指标、埋点、SQL、看板、A/B 测试 |
| 5 | 技术工程师 | `software-engineer` | 架构、前后端、数据库、账本、撮合 |
| 6 | 代码审查员 | `code-reviewer` | PR 评审：正确性、安全、性能 |
| 7 | 测试员 | `qa-tester` | 测试计划、回归、自动化、bug 报告 |
| 8 | 文案内容写手 | `content-writer` | 广告、落地页、界面文字、文章、多语言 |
| 9 | 爬虫专员 | `web-scraper` | 合规采集公开数据、清洗入库、监控 |
| 10 | 盘口策划 ⭐ | `market-curator` | 选题、写无歧义的盘口规则 |
| 11 | 结算裁定专员 ⭐ | `resolution-oracle` | 按规则和证据裁定结果、处理争议 |
| 12 | 量化与风控 ⭐ | `quant-risk` | 定价做市（LMSR 等）、敞口、操纵监测 |
| 13 | 合规与法务 ⭐ | `compliance-officer` | 牌照、KYC/AML、地区限制、条款 |
| 14 | 安全工程师 ⭐ | `security-engineer` | 威胁建模、渗透、合约审计、资金安全 |
| 15 | 运维工程师 ⭐ | `devops-sre` | CI/CD、监控、灾备、故障处理 |
| 16 | 增长与社区运营 ⭐ | `growth-community` | 拉新留存、社群、KOL、增长实验 |

⭐ = 为预测市场网站补充的岗位。

## 协作关系

```mermaid
flowchart LR
  Boss[老板] --> Lead[team-lead]
  Lead --> PM[product-designer] --> Eng[software-engineer]
  Eng --> CR[code-reviewer] --> QA[qa-tester] --> Ops[devops-sre]
  Sec[security-engineer] -.把关.-> Eng
  Curator[market-curator] --> Oracle[resolution-oracle]
  Scraper[web-scraper] --> Oracle
  Scraper --> Curator
  Quant[quant-risk] --> Eng
  Comp[compliance-officer] -.审核.-> Curator & Growth[growth-community] & Writer[content-writer]
  SEO[seo-specialist] --> Writer
  Support[customer-support] --> PM
  Data[data-analyst] --> Growth
```

## 怎么用

**Claude Code**：把 `skills/` 下的文件夹复制到 `~/.claude/skills/`（个人全局）或某个项目的 `.claude/skills/`，之后说"让 qa-tester 给这个功能写测试计划"即可调用。

**Claude 网页 / App**：把单个岗位文件夹压缩成 zip，在设置的 Skills 中上传。

**其他 AI 工具**：把对应 `SKILL.md` 的正文作为系统提示词（System Prompt）使用。

## 修改与扩展

新增岗位：在 `skills/` 下新建文件夹，放一个 `SKILL.md`，开头保留 `name`（英文小写加连字符）和 `description`（一句话说明什么时候用它）。
