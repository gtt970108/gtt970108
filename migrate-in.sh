#!/usr/bin/env bash
# 预测市场（知几）搬家脚本：在【新服务器】上运行
# 用法：bash migrate-in.sh 旧服务器IP 旧端口 管理员口令 [新对外端口，默认 80]
# 做的事：
#   1. 安装 Node.js、Nginx、curl（新服务器专用于预测市场）
#   2. 停用 Nginx 自带的默认欢迎页，让出 80 端口
#   3. 从旧服务器的后台导出接口拉取 config.json 和全部数据
#   4. 写入 /opt/prediction-market，再运行正式安装脚本
# 旧服务器只被读取，不会被修改。
set -euo pipefail
OLD_IP="${1:?缺少旧服务器 IP}"; OLD_PORT="${2:?缺少旧端口}"; TOKEN="${3:?缺少管理员口令}"; PORT="${4:-80}"
APP=/opt/prediction-market
[ "$(id -u)" -eq 0 ] || { echo "请用 root 运行"; exit 1; }

echo "==> A. 安装 Node.js / Nginx / curl"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs nginx curl ca-certificates openssl
node -v

if [ "$PORT" = "80" ] && [ -e /etc/nginx/sites-enabled/default ]; then
  echo "==> B. 停用 Nginx 默认欢迎页（让出 80 端口）"
  rm -f /etc/nginx/sites-enabled/default
  systemctl reload nginx
fi

echo "==> C. 从旧服务器拉取数据"
W=$(mktemp -d)
curl -fsS --max-time 300 -H "x-admin-token: $TOKEN" "http://$OLD_IP:$OLD_PORT/api/admin/export" -o "$W/bundle.json"
mkdir -p "$APP/data"
NEWURL="http://$(curl -fsS --max-time 10 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')$( [ "$PORT" = "80" ] || echo ":$PORT")"
BUNDLE="$W/bundle.json" APP="$APP" NEWURL="$NEWURL" node -e '
const fs=require("fs"),path=require("path");
const b=JSON.parse(fs.readFileSync(process.env.BUNDLE,"utf8")),app=process.env.APP;
const c=JSON.parse(b.config);
if(c.siteUrl){console.log("    网站地址："+c.siteUrl+" → "+process.env.NEWURL);c.siteUrl=process.env.NEWURL;}
fs.writeFileSync(path.join(app,"config.json"),JSON.stringify(c,null,2));
let n=0,bytes=0;
for(const [rel,b64] of Object.entries(b.files)){const p=path.join(app,"data",rel);if(!p.startsWith(path.join(app,"data")))continue;fs.mkdirSync(path.dirname(p),{recursive:true});const buf=Buffer.from(b64,"base64");fs.writeFileSync(p,buf);n++;bytes+=buf.length;}
console.log("    已写入 config.json 和 "+n+" 个数据文件，共 "+(bytes/1048576).toFixed(1)+" MB");
'
rm -rf "$W"

echo "==> D. 下载最新程序并安装"
S=$(mktemp -d); cd "$S"
curl -fsSL -o p.tgz https://github.com/gtt970108/gtt970108/archive/refs/heads/prediction-market.tar.gz
tar xzf p.tgz
bash gtt970108-prediction-market/install-server.sh "$PORT"
cd /; rm -rf "$S"
echo
echo "========== 搬家完成：$NEWURL =========="
