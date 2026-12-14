#!/usr/bin/env bash
# 卸载预测市场（知几）：只删除预测市场自己的服务、Nginx 站点、目录和用户，不动服务器上的其他网站。
set -uo pipefail
SERVICE=prediction-market
if [ "$(id -u)" -ne 0 ]; then echo "请用 root 运行"; exit 1; fi
echo "==> 停止并删除服务 $SERVICE"
systemctl disable --now "$SERVICE" 2>/dev/null
rm -f "/etc/systemd/system/$SERVICE.service"
systemctl daemon-reload
if [ -e "/etc/nginx/sites-enabled/$SERVICE" ] || [ -e "/etc/nginx/sites-available/$SERVICE" ]; then
  echo "==> 删除预测市场的 Nginx 站点"
  rm -f "/etc/nginx/sites-enabled/$SERVICE" "/etc/nginx/sites-available/$SERVICE"
  nginx -t && systemctl reload nginx
fi
echo "==> 删除程序目录和运行用户"
rm -rf /opt/prediction-market
id -u predmarket >/dev/null 2>&1 && userdel predmarket
echo "==> 完成。其他服务状态："
for s in rstart rstart-test nginx; do printf '  %s: %s\n' "$s" "$(systemctl is-active $s 2>/dev/null)"; done
