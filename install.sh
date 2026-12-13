#!/usr/bin/env bash
# 知几 · 一键安装脚本（Ubuntu 22.04 / 24.04）
# 用法：在解压后的目录里执行  bash install.sh
set -euo pipefail

APP=/opt/zhiji
SRC="$(cd "$(dirname "$0")" && pwd)"

if [ "$(id -u)" -ne 0 ]; then echo "请用 root 用户运行"; exit 1; fi

echo "==> 1/5 安装 Node.js 和 Nginx"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y nodejs nginx openssl curl
NODE_MAJOR=$(node -v | sed 's/v\([0-9]*\).*/\1/')
if [ "$NODE_MAJOR" -lt 18 ]; then echo "Node.js 版本过低（需要 18 以上），当前 $(node -v)"; exit 1; fi

echo "==> 2/5 复制程序到 $APP"
mkdir -p "$APP/data" "$APP/public"
cp "$SRC/server.js" "$APP/server.js"
cp "$SRC/public/index.html" "$APP/public/index.html"

echo "==> 3/5 生成配置"
if [ ! -f "$APP/config.json" ]; then
  TOKEN=$(openssl rand -hex 16)
  KEY="${DEEPSEEK_API_KEY:-}"
  if [ -z "$KEY" ] && [ -t 0 ]; then
    read -r -p "请输入 DeepSeek API Key（没有可直接回车，以后再填）: " KEY || true
  fi
  cat > "$APP/config.json" <<EOF
{
  "adminToken": "$TOKEN",
  "fetchIntervalMin": 10,
  "maxAnalyzePerCycle": 12,
  "autoApproveLow": false,
  "llm": { "baseUrl": "https://api.deepseek.com", "model": "deepseek-chat", "apiKey": "$KEY" }
}
EOF
  chmod 600 "$APP/config.json"
else
  echo "    已存在 config.json，保留原配置"
fi

id -u zhiji >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin -d "$APP" zhiji
chown -R zhiji:zhiji "$APP"

echo "==> 4/5 设置开机自启"
cat > /etc/systemd/system/zhiji.service <<EOF
[Unit]
Description=Zhiji prediction market
After=network-online.target
Wants=network-online.target

[Service]
User=zhiji
WorkingDirectory=$APP
ExecStart=$(command -v node) $APP/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable zhiji
systemctl restart zhiji

echo "==> 5/5 配置 Nginx（80 端口）"
cat > /etc/nginx/sites-available/zhiji <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
EOF
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/zhiji /etc/nginx/sites-enabled/zhiji
nginx -t
systemctl enable nginx
systemctl restart nginx

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null
fi

sleep 2
IP=$(curl -s -4 --max-time 5 https://api.ipify.org || hostname -I | awk '{print $1}')
TOKEN=$(grep -o '"adminToken": *"[^"]*"' "$APP/config.json" | sed 's/.*"\([^"]*\)"$/\1/')
echo
echo "================ 安装完成 ================"
echo "网站地址：   http://$IP"
echo "管理员口令： $TOKEN   （打开“新闻出题”页面登录审核用，请保存好）"
echo "查看运行状态：systemctl status zhiji"
echo "查看日志：    journalctl -u zhiji -f"
echo "修改配置：    nano $APP/config.json  然后  systemctl restart zhiji"
echo "=========================================="
