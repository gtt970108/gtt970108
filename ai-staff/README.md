# AI 员工团队（ai-staff）

一套通用的 AI 员工技能（30 个岗位），分配到两间办公室：每个员工是一个独立的 Skill（`skills/<岗位>/SKILL.md`），写明职责、工作流程、交付格式、红线和常用工具。内容不绑定任何具体网站或项目，可用于任何新业务（包括预测市场网站）。

## 预测市场总部（25 人）

| 工号 | 姓名 | 岗位 | 文件夹 | 负责 |
|---|---|---|---|---|
| AI-001 | 陈志明 | 技术负责人 / 总调度 | `team-lead` | 拆解目标、派工、技术决策、质量把关 |
| AI-002 | 林佩珊 | 项目经理 ⭐ | `project-manager` | 排期、迭代节奏、进度与依赖、周报 |
| AI-003 | 黄伟杰 | 技术工程师 | `software-engineer` | 架构、前后端、数据库、账本、撮合 |
| AI-004 | 张美玲 | 移动端工程师 ⭐ | `mobile-engineer` | iOS / Android / PWA、推送、上架 |
| AI-005 | 李俊豪 | 区块链工程师 ⭐ | `blockchain-engineer` | 智能合约、条件代币、预言机、充提 |
| AI-006 | 王诗颖 | AI 工程师 ⭐ | `ml-engineer` | AI 客服、RAG、推荐、风控模型 |
| AI-007 | 吴家伟 | 运维工程师 | `devops-sre` | CI/CD、监控、灾备、故障处理 |
| AI-008 | 刘建华 | 安全工程师 | `security-engineer` | 威胁建模、渗透、合约审计、资金安全 |
| AI-009 | 郑国豪 | 代码审查员 | `code-reviewer` | PR 评审：正确性、安全、性能 |
| AI-010 | 杨慧敏 | 测试员 | `qa-tester` | 测试计划、回归、自动化、bug 报告 |
| AI-011 | 许雅婷 | 盘口策划 | `market-curator` | 选题、写无歧义的盘口规则 |
| AI-012 | 谢文杰 | 结算裁定专员 | `resolution-oracle` | 按规则和证据裁定结果、处理争议 |
| AI-013 | 曾子轩 | 量化与风控 | `quant-risk` | 定价做市（LMSR 等）、敞口、操纵监测 |
| AI-014 | 蔡欣怡 | 事件研究员 ⭐ | `research-analyst` | 事件简报、基础概率、动态监测 |
| AI-015 | 叶秀琴 | 合规与法务 | `compliance-officer` | 牌照、KYC/AML、地区限制、条款 |
| AI-016 | 罗振华 | 财务与资金 ⭐ | `finance-controller` | 每日对账、出入金核对、现金流、报表 |
| AI-017 | 邱心怡 | 数据分析师 | `data-analyst` | 指标、埋点、SQL、看板、A/B 测试 |
| AI-018 | 何晓雯 | 客服专员 | `customer-support` | 咨询、投诉、工单、FAQ |
| AI-019 | 梁家辉 | 爬虫专员 | `web-scraper` | 合规采集公开数据、清洗入库、监控 |
| AI-020 | 苏慧琳 | UI/UX 产品经理 | `product-designer` | PRD、流程、线框、视觉、可用性 |
| AI-021 | 卢嘉豪 | 品牌视觉设计师 ⭐ | `brand-designer` | 品牌系统、营销素材、插画、动效与 3D |
| AI-022 | 温雅琪 | 文案内容写手 | `content-writer` | 广告、落地页、界面文字、文章、多语言 |
| AI-023 | 方志强 | SEO 专员 | `seo-specialist` | 技术 SEO、关键词、页面优化 |
| AI-024 | 江可欣 | 社媒与短视频运营 ⭐ | `social-media-creator` | 短视频、账号运营、热点、直播 |
| AI-025 | 邓凯文 | 增长与社区运营 | `growth-community` | 拉新留存、社群、KOL、增长实验 |

⭐ = 第二批补充的岗位。

## rstart 办公室（6 人）

技能文件是通用的，不绑定具体网站；下面只是这间办公室的人员安排。

| 工号 | 姓名 | 职位 | 使用的技能 |
|---|---|---|---|
| RS-001 | 宋晓琳 | 客服专员：安抚玩家、固定选项回答、问题登记工单报给老板 | `customer-support` |
| RS-002 | 彭丽娟 | 节日活动运营：按马来西亚本地节日和公共假期起草活动，保证平台盈利 | `liveops-manager` |
| RS-003 | 袁淑慧 | 财务与风控：每个奖池盈亏、调整建议、需要留意的用户 | `finance-controller` + `fraud-analyst` |
| RS-004 | 甘慧仪 | 测试员：每天试玩网站、发现问题 | `qa-tester` |
| RS-005 | 邓晨 | 技术员：修复问题，改动等老板同意 | `software-engineer` |
| RS-006 | 骆家明 | 检查员：检查修复有没有问题，再交老板审批 | `code-reviewer` |

## 员工看板

`dashboard/index.html` 是两间办公室的 3D 看板：员工 24 小时在岗，每 3 小时汇报一次工作状态，可以查看心情、工作日志和掌握的技能。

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
  PMgr[project-manager] -.排期.-> Eng
  Research[research-analyst] --> Curator
  Fin[finance-controller] -.对账.-> Quant
  Chain[blockchain-engineer] --> Eng
  ML[ml-engineer] --> Support
  Mobile[mobile-engineer] --> QA
  Brand[brand-designer] --> Social[social-media-creator]
```

## 怎么用

**Claude Code**：把 `skills/` 下的文件夹复制到 `~/.claude/skills/`（个人全局）或某个项目的 `.claude/skills/`，之后说"让 qa-tester 给这个功能写测试计划"即可调用。

**Claude 网页 / App**：把单个岗位文件夹压缩成 zip，在设置的 Skills 中上传。

**其他 AI 工具**：把对应 `SKILL.md` 的正文作为系统提示词（System Prompt）使用。

## 修改与扩展

新增岗位：在 `skills/` 下新建文件夹，放一个 `SKILL.md`，开头保留 `name`（英文小写加连字符）和 `description`（一句话说明什么时候用它）。
