# 部署信息总览

> 当前生产地址：<https://lbmang.com/english/>
> 最后更新：2026-12-08

## 1. 服务器

| 项 | 值 |
| --- | --- |
| 云厂商 | 腾讯云 Lighthouse |
| 实例 | `lhins-3ukkhjnq` |
| 地域 | 成都 |
| 公网 IP | `1.14.45.21` |
| 系统 | Ubuntu |
| SSH 用户 | `ubuntu` |
| SSH Key | `~/.ssh/txy_ssh.pem` |
| 域名 | `lbmang.com` / `www.lbmang.com` |

服务器上已有另一个项目：

- 根路径 `/` 代理到 `127.0.0.1:3000`
- 容器名：`cloud-server`
- 本项目不占用 80/443，也不修改根路径配置。

## 2. 访问路径

前端使用 History API 路由，不使用 Hash：

```text
https://lbmang.com/english/             今日
https://lbmang.com/english/practice     练习
https://lbmang.com/english/story        故事
https://lbmang.com/english/history      历史
https://lbmang.com/english/review       复习
https://lbmang.com/english/settings     设置
```

API：

```text
https://lbmang.com/english/api/...
```

旧版 `#/practice` 链接会在首次加载时自动替换为 `/english/practice`。

## 3. 服务器目录

| 用途 | 路径 |
| --- | --- |
| 项目代码 | `/opt/talkfree` |
| 环境变量 | `/opt/talkfree/.env`，权限 `600` |
| 持久化目录 | `/opt/talkfree/data` |
| 图片任务临时目录 | `/opt/talkfree/data/server-tmp` |
| 容器内对应挂载 | `/app/server/tmp` |

代码目录由 `ubuntu` 用户维护。当前项目没有服务端数据库：

- 练习记录、故事、复习本：浏览器 IndexedDB
- 内置场景图和生成图：腾讯云 COS
- `data/` 预留给未来数据库与临时文件

## 4. Docker

| 项 | 值 |
| --- | --- |
| 当前镜像 | `talkfree:2026-12-08` |
| 上一版镜像 | `talkfree:2026-12-07` |
| 容器名 | `talkfree-app` |
| 重启策略 | `unless-stopped` |
| 网络 | 默认 bridge |
| 宿主端口 | `127.0.0.1:18088` |
| 容器端口 | `80` |
| 健康检查 | `healthy` |
| 挂载 | `/opt/talkfree/data/server-tmp:/app/server/tmp` |

容器内包含：

- Nginx：监听容器 `80`
- Node/Fastify：监听 `127.0.0.1:8787`
- supervisord：同时管理 Nginx 和 Node

容器只绑定 `127.0.0.1:18088`，不新增公网端口，不需要修改腾讯云安全组。

## 5. Nginx 配置

### 5.1 宿主机 Nginx

配置文件：

```text
/etc/nginx/conf.d/lbmang.conf
```

修改前备份：

```text
/etc/nginx/conf.d/lbmang.conf.bak-20261207183000
```

在已有的 `lbmang.com` 443 server block 中增加了：

```nginx
location = /english {
    return 301 /english/;
}

location /english/ {
    proxy_pass http://127.0.0.1:18088;
    proxy_http_version 1.1;

    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    proxy_read_timeout 600s;
    proxy_send_timeout 600s;
    client_max_body_size 20m;
}
```

原有的：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
}
```

保持不变。

宿主机 Nginx **不是 systemd 服务**，当前是独立 master 进程。重载方式：

```bash
sudo nginx -t && sudo nginx -s reload
```

不要使用 `systemctl reload nginx`。

### 5.2 容器内 Nginx

配置在镜像中：

```text
/etc/nginx/nginx.conf
/etc/nginx/conf.d/default.conf
/etc/nginx/security-headers.conf
```

关键行为：

```nginx
location /english/ {
    try_files $uri $uri/ /english/index.html;
}

location /english/api/ {
    proxy_pass http://127.0.0.1:8787/api/;
}
```

因此：

- 前端静态资源：`/english/assets/...`
- 本地词典：`/english/dict/...`
- 深层链接刷新会回退到 `/english/index.html`
- API 转发到 Node 的 `/api/...`

### 5.3 是否需要再改 Nginx？

- 部署新版本应用：**不需要**改宿主机 Nginx。
- 仅切换 Hash 路由到 History 路由：**不需要**改 Nginx，现有 `try_files` 已支持。
- 如果以后改挂载路径（例如 `/english` 改成别的）：需要同时修改：
  1. `VITE_BASE_PATH`
  2. 容器内 Nginx 的 `location`
  3. 宿主机 Nginx 的 `/english/` location

## 6. 环境变量

服务端读取的变量名：

```text
mimo
deepseek
cobaba
TENCENT_COS_SECRET_ID
TENCENT_COS_SECRET_KEY
TENCENT_COS_REGION
TENCENT_COS_BUCKET
APP_ACCESS_PASSWORD
SESSION_SECRET
PUBLIC_ORIGIN
```

当前生产环境：

```env
PUBLIC_ORIGIN=https://lbmang.com
NODE_ENV=production
PORT=8787
TZ=Asia/Shanghai
```

`.env` 不进入镜像，不打日志，不提交 git。

## 7. 构建与更新

服务器无法直连 Docker Hub，且没有 `docker compose` 插件，因此更新流程是：

```bash
# 本地构建
docker compose build

# 传输镜像
docker save talkfree:latest | gzip -1 | \
  ssh -i ~/.ssh/txy_ssh.pem ubuntu@1.14.45.21 'gunzip | docker load'

# 服务器上打 tag、重建容器
ssh -i ~/.ssh/txy_ssh.pem ubuntu@1.14.45.21 '
  docker tag talkfree:latest talkfree:2026-12-08 &&
  docker rm -f talkfree-app &&
  docker run -d --name talkfree-app --restart unless-stopped --init \
    --stop-timeout 20 \
    --env-file /opt/talkfree/.env \
    -e NODE_ENV=production -e PORT=8787 -e TZ=Asia/Shanghai \
    -e PUBLIC_ORIGIN=https://lbmang.com \
    -p 127.0.0.1:18088:80 \
    -v /opt/talkfree/data/server-tmp:/app/server/tmp \
    talkfree:2026-12-08
'
```

更新代码目录：

```bash
rsync -az --delete \
  --exclude '.git' --exclude 'node_modules' --exclude 'dist' \
  --exclude 'server/node_modules' --exclude 'server/dist' \
  --exclude '.env' --exclude 'data' --exclude 'assets' --exclude 'docs' \
  -e "ssh -i ~/.ssh/txy_ssh.pem" \
  ./ ubuntu@1.14.45.21:/opt/talkfree/
```

当前服务器上的源码目录已同步到最新版本。

## 8. 验证

```bash
curl -I https://lbmang.com/english/
curl https://lbmang.com/english/api/health
curl -I https://lbmang.com/english/practice
curl -I https://lbmang.com/
```

当前结果：

- `https://lbmang.com/` → 200
- `https://lbmang.com/english/` → 200
- `https://lbmang.com/english/practice` → 200
- `/english/api/health` → 200
- 登录、Cookie、`/english/api/models` 正常
- 容器健康状态：`healthy`

## 9. 回滚

上一版镜像保留为：

```text
talkfree:2026-12-07
```

回滚时把上面的 `docker run` 镜像改成旧 tag 即可。

## 10. 重要注意事项

1. 宿主机 Nginx 不是 systemd 管理，重载用 `sudo nginx -s reload`。
2. 不要删除 `/etc/nginx/conf.d/lbmang.conf.bak-20261207183000`，它是本次修改前的备份。
3. 容器只监听 `127.0.0.1:18088`，公网只通过宿主机 Nginx 的 443 暴露。
4. 现有项目根路径 `/` → `127.0.0.1:3000`，不要覆盖。
5. 当前没有服务端数据库；若未来增加数据库，使用 `/opt/talkfree/data/db`。
