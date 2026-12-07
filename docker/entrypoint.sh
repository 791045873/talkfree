#!/bin/sh
set -eu

mkdir -p /app/server/tmp /var/log/nginx /var/log/supervisor /var/lib/nginx/tmp
chown -R nginx:nginx /usr/share/nginx/html || true

exec /usr/bin/supervisord -c /etc/supervisor/conf.d/talkfree.conf
