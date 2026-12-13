#!/usr/bin/env bash
# 预测市场（知几）—— 与 rstart 并存的安装脚本
# 只新增，不修改 rstart 的任何文件、端口、Nginx 站点。
# 用法：bash install-server.sh [DeepSeek API Key]   （带 Key 运行可直接写入或更新配置）
#   程序目录：/opt/prediction-market
#   系统服务：prediction-market.service
#   内部端口：127.0.0.1:3300
#   对外端口：8080（Nginx 独立站点 prediction-market）
set -euo pipefail

APP=/opt/prediction-market
SERVICE=prediction-market
RUN_USER=predmarket
INNER_PORT=3300
PUBLIC_PORT=8080
SRC="$(cd "$(dirname "$0")" && pwd)"

if [ "$(id -u)" -ne 0 ]; then echo "请用 root 运行"; exit 1; fi

echo "==> 1/6 检查端口是否空闲（避免和 rstart 冲突）"
for p in $INNER_PORT $PUBLIC_PORT; do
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
if ! command -v nginx >/dev/null; then echo "[停止] 没有找到 Nginx"; exit 1; fi
NODE_BIN=$(command -v node)

echo "==> 3/6 复制程序到 $APP"
mkdir -p "$APP/data" "$APP/public"
cp "$SRC/server.js" "$APP/server.js"
cp "$SRC/public/index.html" "$APP/public/index.html"

echo "==> 4/6 生成配置（已存在则保留）"
if [ ! -f "$APP/config.json" ]; then
  TOKEN=$(openssl rand -hex 16)
  KEY="${1:-${DEEPSEEK_API_KEY:-}}"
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
NEWKEY="${1:-}" node -e '
const fs=require("fs"),f=process.argv[1],c=JSON.parse(fs.readFileSync(f,"utf8"));
c.llm=c.llm||{};
if(process.env.NEWKEY)c.llm.apiKey=process.env.NEWKEY;
if(!c.llm.model||c.llm.model==="deepseek-chat")c.llm.model="deepseek-flash";
if(!c.llm.extraBody&&/deepseek/.test(c.llm.baseUrl||"https://api.deepseek.com"))c.llm.extraBody={thinking:{type:"disabled"}};
fs.writeFileSync(f,JSON.stringify(c,null,2));
console.log("    AI 模型："+c.llm.model+"，Key："+(c.llm.apiKey?"已配置":"未配置"));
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

echo "==> 6/6 新增独立 Nginx 站点（端口 $PUBLIC_PORT，不改 rstart）"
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

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow "$PUBLIC_PORT/tcp" >/dev/null && echo "    防火墙已放行 $PUBLIC_PORT"
fi

sleep 2
IP=$(curl -s -4 --max-time 5 https://api.ipify.org || hostname -I | awk '{print $1}')
TOKEN=$(grep -o '"adminToken": *"[^"]*"' "$APP/config.json" | sed 's/.*"\([^"]*\)"$/\1/')
echo
echo "========== 预测市场安装完成（与 rstart 独立）=========="
echo "网站地址：   http://$IP:$PUBLIC_PORT"
echo "管理员口令： $TOKEN"
echo "运行状态：   systemctl status $SERVICE"
echo "实时日志：   journalctl -u $SERVICE -f"
echo "配置文件：   $APP/config.json"
echo "rstart 状态：$(systemctl is-active rstart 2>/dev/null || echo 未知)"
echo "======================================================="
