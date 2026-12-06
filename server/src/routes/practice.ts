import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import {
  correctAndReplyPractice,
  generateCustomTopicService,
  generateTopicBatchService,
} from '../services/practice.js';

const HistoryMessage = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});

const PracticeBody = z.object({
  topic: z.string().min(1).max(4000),
  history: z.array(HistoryMessage).max(80).default([]),
  utterance: z.string().min(1),
  guidanceEnabled: z.boolean().optional(),
  openingHints: z.array(z.string()).max(10).optional(),
  previousHints: z.array(z.string()).max(30).optional(),
});

const BatchBody = z.object({
  recentlyUsed: z.array(z.string()).max(100).default([]),
  queued: z.array(z.string()).max(100).default([]),
  count: z.number().int().min(1).max(12).optional(),
});

const CustomBody = z.object({
  keyword: z.string().min(1).max(80),
  usedTitles: z.array(z.string()).max(100).default([]),
});

export async function registerPracticeRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/practice/correct-and-reply', async (request) => {
    const body = PracticeBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', '请求参数不完整。');
    }
    return correctAndReplyPractice(body.data);
  });

  app.post('/api/topics/batch', async (request) => {
    const body = BatchBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', '请求参数不完整。');
    }
    return generateTopicBatchService(body.data);
  });

  app.post('/api/topics/custom', async (request) => {
    const body = CustomBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', '请求参数不完整。');
    }
    return generateCustomTopicService(body.data);
  });
}
