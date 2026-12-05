import type { FastifyInstance } from 'fastify';
import { AppError } from '../lib/errors.js';
import { getImageJob } from '../services/jobs.js';

export async function registerJobRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/jobs/:id', async (request) => {
    const params = request.params as { id?: string };
    if (!params.id) {
      throw new AppError(400, 'missing_job_id', '缺少任务 ID。');
    }
    const job = await getImageJob(params.id);
    if (!job) {
      throw new AppError(404, 'job_not_found', '任务不存在或已过期，请重新生成。');
    }
    return job;
  });
}
