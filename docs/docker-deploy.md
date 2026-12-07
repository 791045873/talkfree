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
http://服务器IP:18088/
```

如果 `18088` 已被占用，换一个端口：

```bash
TALKFREE_HTTP_PORT=28088 docker compose up -d
```

或者写进 `.env`：

```env
TALKFREE_HTTP_PORT=18088
```

## 5. 可选：宿主机 Nginx 反代 + HTTPS

如果宿主机已有 Nginx，推荐把容器绑定到本机回环地址：

```env
TALKFREE_BIND_IP=127.0.0.1
TALKFREE_HTTP_PORT=18088
PUBLIC_ORIGIN=https://talkfree.example.com
```

宿主机 Nginx 增加一个独立 server block：

```nginx
server {
    listen 443 ssl http2;
    server_name talkfree.example.com;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:18088;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 下一幕图片生成可能接近 3 分钟
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
        client_max_body_size 20m;
    }
}
```

容器内 Nginx 仍然负责静态资源和 `/api` 反代，宿主机 Nginx 只做 TLS / 域名入口。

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
