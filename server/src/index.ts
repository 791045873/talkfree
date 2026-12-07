import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { config } from './config.js';
import { registerAuth } from './auth.js';
import { AppError } from './lib/errors.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerModelRoutes } from './routes/models.js';
import { registerStoryRoutes } from './routes/story.js';
import { registerPracticeRoutes } from './routes/practice.js';
import { registerJobRoutes } from './routes/jobs.js';
import { registerAudioRoutes } from './routes/audio.js';

const app = Fastify({
  logger: {
    level: config.isProduction ? 'info' : 'debug',
  },
  bodyLimit: 2 * 1024 * 1024,
  trustProxy: true,
});

await app.register(multipart, {
  limits: {
    fileSize: config.limits.maxUploadBytes,
    files: 4,
    fields: 20,
  },
});

await registerAuth(app);

app.get('/api/health', async () => ({
  ok: true,
  service: 'talkfree-server',
  time: new Date().toISOString(),
}));

await app.register(registerAuthRoutes);
await app.register(registerModelRoutes);
await app.register(registerStoryRoutes);
await app.register(registerPracticeRoutes);
await app.register(registerJobRoutes);
await app.register(registerAudioRoutes);

const distCandidates = [
  resolve(process.cwd(), 'dist'),
  resolve(process.cwd(), '../dist'),
];
const distDir = distCandidates.find((candidate) => existsSync(resolve(candidate, 'index.html')));

if (distDir) {
  await app.register(fastifyStatic, {
    root: distDir,
    prefix: '/',
    wildcard: false,
  });

  app.setNotFoundHandler((request, reply) => {
    if (request.raw.url?.startsWith('/api/')) {
      return reply.status(404).send({
        error: { code: 'not_found', message: '接口不存在。', retryable: false },
      });
    }
    return reply.sendFile('index.html');
  });
}

app.setErrorHandler((error, request, reply) => {
  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        retryable: error.retryable,
      },
    });
  }
  if ((error as { statusCode?: number }).statusCode === 413) {
    return reply.status(413).send({
      error: {
        code: 'payload_too_large',
        message: '上传文件过大。',
        retryable: false,
      },
    });
  }
  request.log.error({ err: error }, 'unhandled request error');
  return reply.status(500).send({
    error: {
      code: 'internal_error',
      message: '服务暂时不可用，请稍后重试。',
      retryable: true,
    },
  });
});

try {
  await app.listen({ port: config.port, host: '0.0.0.0' });
  app.log.info(`talkfree-server listening on :${config.port}`);
  if (!config.isProduction && config.accessPassword === 'talkfree-dev') {
    app.log.warn('开发环境默认访问口令：talkfree-dev');
  }
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
