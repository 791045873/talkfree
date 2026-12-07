import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { config } from './config.js';
import { AppError } from './lib/errors.js';

const SESSION_COOKIE = 'talkfree_session';

const PUBLIC_PATHS = new Set([
  '/api/health',
  '/api/auth/login',
  '/api/auth/status',
  '/api/auth/logout',
]);

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;

function clientIp(request: FastifyRequest): string {
  return request.ip || 'unknown';
}

export function checkLoginRateLimit(request: FastifyRequest): void {
  const ip = clientIp(request);
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || record.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return;
  }
  record.count += 1;
  if (record.count > LOGIN_MAX_ATTEMPTS) {
    throw new AppError(429, 'login_rate_limited', '登录尝试太频繁，请 15 分钟后再试。', true);
  }
}

export function resetLoginRateLimit(request: FastifyRequest): void {
  loginAttempts.delete(clientIp(request));
}

export function setSessionCookie(reply: FastifyReply, secure: boolean): void {
  reply.setCookie(SESSION_COOKIE, 'ok', {
    signed: true,
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: config.sessionTtlDays * 24 * 60 * 60,
  });
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function isAuthenticated(request: FastifyRequest): boolean {
  const raw = request.cookies[SESSION_COOKIE];
  if (!raw) return false;
  const unsigned = request.unsignCookie(raw);
  return unsigned.valid && unsigned.value === 'ok';
}

function checkOrigin(request: FastifyRequest): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) return;
  const origin = request.headers.origin;
  if (!origin) return;

  const allowed = new Set<string>();
  if (config.publicOrigin) allowed.add(config.publicOrigin);
  const host = request.headers.host;
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (!config.isProduction) {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
  }
  if (!allowed.has(origin)) {
    throw new AppError(403, 'invalid_origin', '请求来源不被允许。');
  }
}

export async function registerAuth(app: FastifyInstance): Promise<void> {
  await app.register(cookie, { secret: config.sessionSecret });

  app.addHook('onRequest', async (request) => {
    checkOrigin(request);

    const url = request.raw.url?.split('?')[0] ?? '';
    if (!url.startsWith('/api/')) return;
    if (PUBLIC_PATHS.has(url)) return;
    if (!isAuthenticated(request)) {
      throw new AppError(401, 'unauthorized', '请先输入访问口令。');
    }
  });
}
