# Docker 部署 · Nginx + Node 单镜像

> 目标：把当前项目打包成一个自包含镜像，镜像内同时包含 **Nginx + Node 服务**，不依赖宿主机 Nginx 配置，也不和服务器上已有项目冲突。

## 1. 镜像结构

```text
┌─────────────────────────────────────────────┐
│ talkfree:latest                             │
│                                             │
│  Nginx :80                                 │
│   ├─ /usr/share/nginx/html  ← 前端静态资源   │
│   └─ /api/ → 127.0.0.1:8787                 │
│                                             │
│  Node / Fastify :8787                      │
│   └─ DeepSeek / MiMo / Cobaba / COS         │
│                                             │
│  supervisord 管理 nginx + node              │
└─────────────────────────────────────────────┘
```

宿主机只负责把容器 `80` 端口映射到一个**独占端口**，例如 `18088`。

## 1.1 生产挂载路径

这个服务部署在域名下的 `/english/`：

- 前端静态资源：`/english/assets/...`
- 页面入口：`/english/`
- API：`/english/api/...`
- 本地词典：`/english/dict/...`

镜像构建时默认使用 `VITE_BASE_PATH=/english/`，容器内 Nginx 也按 `/english/` 配置。

## 1.2 服务器目录约定

- 代码：`/opt/talkfree`
- 环境变量：`/opt/talkfree/.env`（`chmod 600`）
- 持久化目录：`/opt/talkfree/data`
  - 当前项目没有服务端数据库；
  - 图片在腾讯云 COS，浏览器数据在 IndexedDB；
  - `data/server-tmp` 挂载到容器 `/app/server/tmp`，用于图片任务临时文件；
  - 未来如果增加 SQLite 等数据库，统一放到 `/opt/talkfree/data/db`。

## 2. 避免与已有项目冲突

- 容器内 Nginx 监听 `80`，但只在容器网络内，不直接占用宿主机 `80/443`。
- 宿主机默认映射到 `18088`，可通过 `TALKFREE_HTTP_PORT` 修改。
- 容器名固定为 `talkfree-app`，Compose 项目名为 `talkfree`。
- 默认网络为 `talkfree_default`，不会和已有项目共享。
- 不挂载宿主机 `/etc/nginx`，不修改宿主机 Nginx。
- 如果宿主机已有 Nginx，把 `TALKFREE_BIND_IP` 设为 `127.0.0.1`，再由宿主机 Nginx 反代到 `127.0.0.1:18088`。

## 3. 准备环境变量

根目录 `.env` 需要包含：

```env
mimo=...
deepseek=...
cobaba=...

TENCENT_COS_SECRET_ID=...
TENCENT_COS_SECRET_KEY=...
TENCENT_COS_REGION=...
TENCENT_COS_BUCKET=...

APP_ACCESS_PASSWORD=你的访问口令
SESSION_SECRET=一段长随机字符串

# 直接 HTTP 访问可以留空或设为实际地址
# 如果前面有宿主机 Nginx / 负载均衡做 HTTPS，建议设置：
# PUBLIC_ORIGIN=https://talkfree.example.com

# Docker 宿主机端口（可选）
TALKFREE_HTTP_PORT=18088
TALKFREE_BIND_IP=0.0.0.0
```

`.env` 不会被打进镜像；`.dockerignore` 已排除 `.env`。

生成 session secret：

```bash
openssl rand -hex 32
```

## 4. 构建与启动

```bash
docker compose build
docker compose up -d
```

查看状态：

```bash
docker compose ps
docker compose logs -f talkfree
```

健康检查：

```bash
curl http://127.0.0.1:18088/healthz
# ok
```

访问：

```text
http://服务器IP:18088/english/
```

如果 `18088` 已被占用，换一个端口：

```bash
TALKFREE_HTTP_PORT=28088 docker compose up -d
```

或者写进 `.env`：

```env
TALKFREE_HTTP_PORT=18088
```

## 5. 宿主机 Nginx 反代 + HTTPS（本服务器方案）

如果宿主机已有 Nginx，推荐把容器绑定到本机回环地址：

```env
TALKFREE_BIND_IP=127.0.0.1
TALKFREE_HTTP_PORT=18088
PUBLIC_ORIGIN=https://lbmang.com
```

在**已有的** `lbmang.com` 443 server block 中增加两个 location（不要新建同名 server block）：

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

    # 下一幕图片生成可能接近 3 分钟
    proxy_read_timeout 600s;
    proxy_send_timeout 600s;
    client_max_body_size 20m;
}
```

`proxy_pass` 不带 URI，保留 `/english/...` 路径，容器内 Nginx 再处理：

- `/english/` → 前端静态资源
- `/english/api/...` → Node `/api/...`

容器内 Nginx 仍然负责静态资源和 API 反代，宿主机 Nginx 只做 TLS / 域名入口。

## 6. 常用运维命令

```bash
# 查看日志
docker compose logs -f talkfree

# 重启
docker compose restart talkfree

# 停止
docker compose down

# 更新代码后重建
git pull
docker compose build --no-cache
docker compose up -d

# 查看镜像大小
docker images talkfree
```

## 7. 数据与持久化

- 对话、故事、复习本、TTS 缓存仍在浏览器 IndexedDB。
- 生成图片和内置场景图在腾讯云 COS。
- 容器本身无状态，不需要挂载数据卷。
- 删除容器不会删除用户浏览器数据或 COS 图片。

## 8. 常见问题

### 端口被占用

```text
ports are not available: exposing port TCP 0.0.0.0:18088
```

换端口：

```bash
TALKFREE_HTTP_PORT=28088 docker compose up -d
```

### 登录后马上掉线

- 通过 HTTPS 访问时，确认 `PUBLIC_ORIGIN=https://你的域名`。
- 通过 HTTP 直接访问时，Cookie 会自动使用非 Secure 模式，不需要额外配置。

### 图片生成超时

- 容器内 Nginx 和可选宿主机 Nginx 的 `proxy_read_timeout` 都已设置为 600 秒。
- 如果外层还有云负载均衡，也需要把超时调大。

### 查看 Nginx 是否正常

```bash
docker compose exec talkfree nginx -t
curl http://127.0.0.1:18088/healthz
```

---

## 9. 当前服务器部署（lbmang.com）

已按以下方式部署：

| 项 | 值 |
| --- | --- |
| 对外地址 | `https://lbmang.com/english/` |
| 代码目录 | `/opt/talkfree` |
| 环境变量 | `/opt/talkfree/.env`（`chmod 600`） |
| 持久化目录 | `/opt/talkfree/data` |
| 图片临时目录 | `/opt/talkfree/data/server-tmp` → 容器 `/app/server/tmp` |
| 镜像 | `talkfree:2026-12-07` |
| 容器 | `talkfree-app` |
| 容器监听 | `127.0.0.1:18088 → 容器 80` |
| 宿主机 Nginx | `lbmang.com` 443 server block 内增加 `/english/` location |
| 现有项目 | 根路径 `/` 仍代理到 `127.0.0.1:3000`，不受影响 |

当前项目没有服务端数据库：练习记录、故事、复习本在浏览器 IndexedDB；图片在腾讯云 COS。`/opt/talkfree/data` 预留为未来数据库和临时文件目录。

宿主机 Nginx 变更前会备份为：

```text
/etc/nginx/conf.d/lbmang.conf.bak-YYYYMMDDHHMMSS
```

检查：

```bash
curl -I https://lbmang.com/english/
curl https://lbmang.com/english/api/health
```

### 9.1 本服务器更新方式

这台服务器无法直连 Docker Hub，且没有 `docker compose` 插件。更新时在本地构建并传输镜像：

```bash
# 本地构建
docker compose build

# 传到服务器并加载
docker save talkfree:latest | gzip -1 | \
  ssh -i ~/.ssh/txy_ssh.pem ubuntu@1.14.45.21 'gunzip | docker load'

# 服务器上重打 tag / 重建容器
ssh -i ~/.ssh/txy_ssh.pem ubuntu@1.14.45.21 '
  docker tag talkfree:latest talkfree:2026-12-07 &&
  docker rm -f talkfree-app &&
  docker run -d --name talkfree-app --restart unless-stopped --init \
    --stop-timeout 20 \
    --env-file /opt/talkfree/.env \
    -e NODE_ENV=production -e PORT=8787 -e TZ=Asia/Shanghai \
    -e PUBLIC_ORIGIN=https://lbmang.com \
    -p 127.0.0.1:18088:80 \
    -v /opt/talkfree/data/server-tmp:/app/server/tmp \
    talkfree:2026-12-07
'
```

宿主机 Nginx 当前不是 systemd 服务，重载使用：

```bash
sudo nginx -t && sudo nginx -s reload
```

## 10. History 路由（无 Hash）

前端已从 Hash 路由改为 History API：

```text
/english/             今日
/english/practice     练习
/english/story        故事
/english/history      历史
/english/review       复习
/english/settings     设置
```

刷新深层链接时，请求会先到容器内 Nginx：

```nginx
location /english/ {
    try_files $uri $uri/ /english/index.html;
}
```

因此 `/english/practice` 等路径会回退到 `index.html`，由前端路由接管。

**Nginx 不需要额外调整**：

- 容器内 Nginx 已有 `try_files` SPA 回退；
- 宿主机 Nginx 的 `/english/` location 使用 `proxy_pass` 保留路径；
- `/english/api/...` 仍然单独代理到 Node。

旧版 `#/practice` 之类的链接会在首次加载时自动替换成 `/english/practice`。
