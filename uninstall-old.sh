#!/usr/bin/env bash
# 从【旧服务器】上卸载预测市场（知几）。
# 只删除预测市场自己的东西，下面列出的路径以外一概不碰：
#   服务  prediction-market.service
#   Nginx /etc/nginx/sites-{enabled,available}/prediction-market
#   程序  /opt/prediction-market
#   用户  predmarket
#   命令  /usr/local/bin/pmup
#   临时  /tmp/pmup2
#   防火墙 8080 放行规则（仅当 8080 已没有任何程序在用）
# 不卸载 Node.js / Nginx（rstart 也在用），不动 rstart 的任何文件、服务、站点。
set -u
[ "$(id -u)" -eq 0 ] || { echo "请用 root 运行"; exit 1; }

echo "== 卸载前：rstart 状态 $(systemctl is-active rstart 2>/dev/null)"

echo "== 1. 停止并删除预测市场服务"
systemctl stop prediction-market 2>/dev/null
systemctl disable prediction-market 2>/dev/null
rm -f /etc/systemd/system/prediction-market.service
systemctl daemon-reload

echo "== 2. 删除预测市场的 Nginx 站点"
rm -f /etc/nginx/sites-enabled/prediction-market /etc/nginx/sites-available/prediction-market
if nginx -t 2>/dev/null; then systemctl reload nginx; echo "   Nginx 配置正常，已重新加载"; else echo "   [注意] nginx -t 未通过，未重新加载，请检查"; nginx -t; fi

echo "== 3. 删除程序目录、专用用户、升级命令"
rm -rf /opt/prediction-market
id predmarket >/dev/null 2>&1 && userdel predmarket
rm -f /usr/local/bin/pmup
rm -rf /tmp/pmup2

echo "== 4. 防火墙"
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  if ss -ltn | awk '{print $4}' | grep -qE "[:.]8080\$"; then
    echo "   8080 仍有其他程序在用，保留放行规则"
  else
    ufw delete allow 8080/tcp >/dev/null 2>&1 && echo "   已移除 8080 放行规则"
  fi
else
  echo "   未启用 ufw，跳过"
fi

echo
echo "========== 卸载完成，检查结果 =========="
echo "预测市场服务：$(systemctl is-active prediction-market 2>/dev/null || true)（inactive 即已删除）"
echo "/opt/prediction-market：$([ -e /opt/prediction-market ] && echo 仍存在 || echo 已删除)"
echo "rstart 状态：$(systemctl is-active rstart 2>/dev/null)"
echo "Nginx 状态：$(systemctl is-active nginx 2>/dev/null)"
echo "现有 Nginx 站点：$(ls /etc/nginx/sites-enabled/ 2>/dev/null | tr '\n' ' ')"
echo "/opt 下剩余：$(ls /opt | tr '\n' ' ')"
rm -f "$0"
