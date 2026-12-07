# ---------- Frontend build ----------
FROM node:22-alpine AS web-build
WORKDIR /app

ARG VITE_BASE_PATH=/english/
ENV VITE_BASE_PATH=${VITE_BASE_PATH}

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.ts tsconfig.json tailwind.config.js postcss.config.js ./
COPY src ./src
COPY public ./public
RUN npm run build

# ---------- Backend build ----------
FROM node:22-alpine AS server-build
WORKDIR /app/server

COPY server/package.json server/package-lock.json ./
RUN npm ci

COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build && npm prune --omit=dev

# ---------- Runtime: Nginx + Node ----------
FROM node:22-alpine AS runtime

ENV NODE_ENV=production \
    PORT=8787 \
    TZ=Asia/Shanghai

RUN apk add --no-cache nginx supervisor curl ca-certificates tzdata

WORKDIR /app

COPY --from=web-build /app/dist /usr/share/nginx/html/english
COPY --from=server-build /app/server/dist /app/server/dist
COPY --from=server-build /app/server/node_modules /app/server/node_modules
COPY server/package.json /app/server/package.json

COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY docker/supervisord.conf /etc/supervisor/conf.d/talkfree.conf
COPY docker/entrypoint.sh /usr/local/bin/talkfree-entrypoint

RUN rm -rf /etc/nginx/http.d /etc/nginx/sites-enabled /etc/nginx/sites-available \
    && chmod +x /usr/local/bin/talkfree-entrypoint \
    && mkdir -p /app/server/tmp /var/log/nginx /var/log/supervisor /var/lib/nginx/tmp \
    && chown -R nginx:nginx /usr/share/nginx/html /var/lib/nginx /var/log/nginx

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1/healthz || exit 1

ENTRYPOINT ["/usr/local/bin/talkfree-entrypoint"]
