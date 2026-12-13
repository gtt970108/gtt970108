# 预测市场（知几）

> 这是预测市场项目，与 rstart 网站无关，二者分开部署、互不影响。

与 rstart 同一台服务器时，请用 `bash install-server.sh`（独立目录 /opt/prediction-market、独立服务 prediction-market、对外端口 8080）。
单独的新服务器可以用 `bash install.sh`。

```
知几预测市场 · 服务器部署包

包含：
  server.js        服务端（抓新闻、AI 出题、审核接口、网站页面），无需安装额外依赖
  public/index.html 网站页面
  install.sh       一键安装脚本（Ubuntu 22.04 / 24.04）

安装：
  1. 把 zhiji-deploy.zip 上传到服务器 /root/
  2. 执行：
       apt-get install -y unzip
       cd /root && unzip -o zhiji-deploy.zip && cd zhiji && bash install.sh
  3. 安装完成后屏幕会显示网站地址和管理员口令

常用命令：
  systemctl status zhiji      查看运行状态
  journalctl -u zhiji -f      查看实时日志
  nano /opt/zhiji/config.json 修改配置（填 AI Key、调整抓取频率、新闻源、敏感词）
  systemctl restart zhiji     修改配置后重启生效

配置项（/opt/zhiji/config.json）：
  llm.apiKey          大模型 API Key（默认 DeepSeek）
  llm.baseUrl/model   换别家兼容 OpenAI 格式的接口时修改
  fetchIntervalMin    抓取间隔（分钟）
  maxAnalyzePerCycle  每轮最多交给 AI 分析几条，用来控制费用
  autoApproveLow      低风险题是否自动上线
  feeds               新闻源列表 [{ "name": "...", "cat": "科技", "url": "RSS 地址" }]
  blacklist           敏感词列表，命中即过滤

说明：
  - 只保存和显示新闻标题、来源与原文链接，不转载正文。
  - 当前版本题目全站同步；交易使用虚拟积分，暂存于各用户浏览器。
```
