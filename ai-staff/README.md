# AI 员工团队（ai-staff）

一套通用的 AI 员工技能（30 个岗位），分配到两间办公室：每个员工是一个独立的 Skill（`skills/<岗位>/SKILL.md`），写明职责、工作流程、交付格式、红线和常用工具。内容不绑定任何具体网站或项目，可用于任何新业务（包括预测市场网站）。

## 两间办公室分开管理

| 办公室 | 员工名单与分工 |
|---|---|
| 预测市场总部（25 人） | [offices/prediction-market/README.md](offices/prediction-market/README.md) |
| rstart 办公室（6 人） | [offices/rstart/README.md](offices/rstart/README.md) |

两边的员工、工号（AI-xxx / RS-xxx）和汇报完全分开，互不混用。`skills/` 里的技能文件是通用的，不绑定任何网站。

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
