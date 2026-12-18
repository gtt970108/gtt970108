#!/usr/bin/env bash
# 预测市场（知几）—— 与 rstart 并存的安装脚本
# 只新增，不修改 rstart 的任何文件、端口、Nginx 站点。
# 用法：bash install-server.sh [DeepSeek API Key]   （带 Key 运行可直接写入或更新配置）
#   程序目录：/opt/prediction-market
#   系统服务：prediction-market.service
#   内部端口：127.0.0.1:3300
#   对外端口：8080（Nginx 独立站点 prediction-market）
set -euo pipefail

# 参数（顺序随意，全部是可选的）：
#   gemini | deepseek     选择 AI 服务商（默认 deepseek）
#   sk-xxxx               DeepSeek Key
#   hex-xxxx              十六进制编码的 Key（用于控制台无法输入大写字母时）
#   8080 这样的数字       对外端口（默认 8080）
PROVIDER=""; ARGKEY=""; ARGPORT=""; HEXKEY=""
for a in "$@"; do
  case "$a" in
    gemini|deepseek) PROVIDER="$a" ;;
    hex-*) HEXKEY="${a#hex-}" ;;
    [0-9]*) ARGPORT="$a" ;;
    *) ARGKEY="$a" ;;
  esac
done
APP=/opt/prediction-market
SERVICE=prediction-market
RUN_USER=predmarket
INNER_PORT=3300
# 没指定端口时沿用上次安装的端口（避免升级时把 80 改回 8080）
PREV_PORT=$(grep -oE "listen [0-9]+;" /etc/nginx/sites-available/prediction-market 2>/dev/null | head -1 | grep -oE "[0-9]+" || true)
PUBLIC_PORT=${ARGPORT:-${PREV_PORT:-8080}}
SRC="$(cd "$(dirname "$0")" && pwd)"

if [ "$(id -u)" -ne 0 ]; then echo "请用 root 运行"; exit 1; fi

echo "==> 1/6 检查端口是否空闲（避免和 rstart 冲突）"
for p in $INNER_PORT $PUBLIC_PORT; do
  [ "$p" = "$INNER_PORT" ] && ! command -v nginx >/dev/null && continue
  if ss -ltn | awk '{print $4}' | grep -qE "[:.]$p\$"; then
    if [ -f "/etc/systemd/system/$SERVICE.service" ]; then
      echo "    端口 $p 已被占用，但检测到预测市场已安装过，按升级处理"
    else
      echo "[停止] 端口 $p 已被其他程序占用，为避免影响 rstart，安装中止。"; exit 1
    fi
  fi
done

echo "==> 2/6 检查 Node.js 和 Nginx（已有则不重装）"
if ! command -v node >/dev/null; then
  apt-get update -y && DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
fi
NODE_MAJOR=$(node -v | sed 's/v\([0-9]*\).*/\1/')
if [ "$NODE_MAJOR" -lt 18 ]; then echo "[停止] Node.js 版本过低（需要 18+），当前 $(node -v)"; exit 1; fi
USE_NGINX=1
if ! command -v nginx >/dev/null; then
  USE_NGINX=0
  echo "    没有 Nginx：预测市场将直接监听 $PUBLIC_PORT 端口（不安装 Nginx，避免影响服务器上原有的网站）"
fi
NODE_BIN=$(command -v node)
if [ -n "$HEXKEY" ]; then ARGKEY=$(node -e 'process.stdout.write(Buffer.from(process.argv[1],"hex").toString())' "$HEXKEY"); fi

echo "==> 3/6 复制程序到 $APP"
mkdir -p "$APP/data" "$APP/public"
[ -f "$APP/data/news.json" ] && [ ! -f "$APP/data/news.v1.bak" ] && cp "$APP/data/news.json" "$APP/data/news.v1.bak"
cp "$SRC/server.js" "$SRC/engine.js" "$SRC/sources.js" "$SRC/i18n.js" "$APP/"
rm -f "$APP/public/index.html"
cp "$SRC"/public/* "$APP/public/"

echo "==> 4/6 生成配置（已存在则保留）"
if [ ! -f "$APP/config.json" ]; then
  TOKEN=$(openssl rand -hex 16)
  KEY="${ARGKEY:-${DEEPSEEK_API_KEY:-}}"
  if [ -z "$KEY" ] && [ -t 0 ]; then
    read -r -p "请输入 DeepSeek API Key（没有直接回车，以后再填）: " KEY || true
  fi
  cat > "$APP/config.json" <<EOF
{
  "port": $INNER_PORT,
  "host": "127.0.0.1",
  "adminToken": "$TOKEN",
  "fetchIntervalMin": 10,
  "maxAnalyzePerCycle": 12,
  "autoApproveLow": false,
  "llm": { "baseUrl": "https://api.deepseek.com", "model": "deepseek-flash", "apiKey": "$KEY", "extraBody": { "thinking": { "type": "disabled" } } }
}
EOF
fi
# 已有配置：用参数更新 Key，并把旧模型名升级为 deepseek-flash
NEWKEY="$ARGKEY" PROVIDER="$PROVIDER" USE_NGINX="$USE_NGINX" PUBLIC_PORT="$PUBLIC_PORT" INNER_PORT="$INNER_PORT" node -e '
const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f,"utf8"));
c.llm=c.llm||{};
if(process.env.NEWKEY)c.llm.apiKey=process.env.NEWKEY;
if(process.env.PROVIDER==="gemini"){c.llm.baseUrl="https://generativelanguage.googleapis.com/v1beta/openai";c.llm.model="gemini-3.5-flash-lite";delete c.llm.extraBody;c.fetchIntervalMin=30;c.maxAnalyzePerCycle=5;}
if(process.env.PROVIDER==="deepseek"){c.llm.baseUrl="https://api.deepseek.com";c.llm.model="deepseek-flash";c.llm.extraBody={thinking:{type:"disabled"}};}
if(process.env.USE_NGINX==="0"){c.host="0.0.0.0";c.port=+process.env.PUBLIC_PORT;}else{c.host="127.0.0.1";c.port=+process.env.INNER_PORT;}
if(!c.llm.model||c.llm.model==="deepseek-chat")c.llm.model="deepseek-flash";
if(!c.llm.extraBody&&/deepseek/.test(c.llm.baseUrl||"https://api.deepseek.com"))c.llm.extraBody={thinking:{type:"disabled"}};
fs.writeFileSync(f,JSON.stringify(c,null,2));
console.log("    监听："+c.host+":"+c.port+"，AI 模型："+c.llm.model+"，Key："+(c.llm.apiKey?"已配置":"未配置"));
' "$APP/config.json"
id -u "$RUN_USER" >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin -d "$APP" "$RUN_USER"
chown -R "$RUN_USER:$RUN_USER" "$APP"
chmod 600 "$APP/config.json"

echo "==> 5/6 注册系统服务 $SERVICE"
cat > "/etc/systemd/system/$SERVICE.service" <<EOF
[Unit]
Description=Prediction market (zhiji) - separate from rstart
After=network-online.target
Wants=network-online.target

[Service]
User=$RUN_USER
WorkingDirectory=$APP
ExecStart=$NODE_BIN $APP/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
systemctl restart "$SERVICE"

if [ "$USE_NGINX" = "1" ]; then
echo "==> 6/6 新增独立 Nginx 站点（端口 $PUBLIC_PORT，不改原有网站）"
cat > "/etc/nginx/sites-available/$SERVICE" <<EOF
# 预测市场（知几）——与 rstart 无关
server {
    listen $PUBLIC_PORT;
    listen [::]:$PUBLIC_PORT;
    server_name _;
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:$INNER_PORT;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    }
    location /api/stream {
        proxy_pass http://127.0.0.1:$INNER_PORT;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 1h;
    }
}
EOF
ln -sf "/etc/nginx/sites-available/$SERVICE" "/etc/nginx/sites-enabled/$SERVICE"
if nginx -t; then
  systemctl reload nginx
else
  echo "[撤回] Nginx 配置检查不通过，已移除预测市场站点，rstart 不受影响"
  rm -f "/etc/nginx/sites-enabled/$SERVICE"
  exit 1
fi
else
echo "==> 6/6 不使用 Nginx，预测市场直接监听 $PUBLIC_PORT"
fi

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow "$PUBLIC_PORT/tcp" >/dev/null && echo "    防火墙已放行 $PUBLIC_PORT"
fi

# 以后升级只需输入：pmup
cat > /usr/local/bin/pmup <<'PMUP'
#!/bin/bash
set -e
D=$(mktemp -d)
cd "$D"
curl -fsSL -o p.tgz https://github.com/gtt970108/gtt970108/archive/refs/heads/prediction-market.tar.gz
tar xzf p.tgz
cd gtt970108-prediction-market
bash install-server.sh "$@"
cd /
rm -rf "$D"
PMUP
chmod 755 /usr/local/bin/pmup

sleep 2
IP=$(curl -s -4 --max-time 5 https://api.ipify.org || hostname -I | awk '{print $1}')
TOKEN=$(grep -o '"adminToken": *"[^"]*"' "$APP/config.json" | sed 's/.*"\([^"]*\)"$/\1/')
echo
echo "========== 预测市场安装完成（与 rstart 独立）=========="
echo "网站地址：   http://$IP:$PUBLIC_PORT"
echo "运营后台：   http://$IP:$PUBLIC_PORT/admin"
echo "管理员口令： $TOKEN"
echo "运行状态：   systemctl status $SERVICE"
echo "实时日志：   journalctl -u $SERVICE -f"
echo "配置文件：   $APP/config.json"
systemctl list-units --type=service --state=running --no-pager --plain 2>/dev/null | awk '{print $1}' | grep -v -e '^systemd' -e prediction-market | head -n 40 | tr '\n' ' ' | sed 's/^/其他在运行的服务：/'; echo
echo "======================================================="
