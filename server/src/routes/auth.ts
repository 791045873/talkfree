import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import {
  checkLoginRateLimit,
  clearSessionCookie,
  isAuthenticated,
  resetLoginRateLimit,
  setSessionCookie,
} from '../auth.js';
import { AppError } from '../lib/errors.js';

const LoginBody = z.object({
  password: z.string().min(1),
});

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/auth/status', async (request) => {
    return { authenticated: isAuthenticated(request) };
  });

  app.post('/api/auth/login', async (request, reply) => {
    checkLoginRateLimit(request);
    const body = LoginBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', '请输入访问口令。');
    }
    if (body.data.password !== config.accessPassword) {
      throw new AppError(401, 'invalid_password', '访问口令不正确。');
    }
    resetLoginRateLimit(request);
    setSessionCookie(reply, request.protocol === 'https');
    return { ok: true };
  });

  app.post('/api/auth/logout', async (_request, reply) => {
    clearSessionCookie(reply);
    return { ok: true };
  });
}
