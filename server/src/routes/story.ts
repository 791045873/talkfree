import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { correctAndReplyStory, extractNextScene } from '../services/story.js';
import { createImageJob } from '../services/jobs.js';
import { downloadImage, toDataUri } from '../services/image.js';

const HistoryMessage = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});

const CorrectBody = z.object({
  history: z.array(HistoryMessage).max(80).default([]),
  utterance: z.string().min(1),
});

const ExtractBody = z.object({
  history: z.array(HistoryMessage).max(80).default([]),
  utterance: z.string().optional(),
});

const MAX_REFERENCE_BYTES = 12 * 1024 * 1024;

export async function registerStoryRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/story/correct-and-reply', async (request) => {
    const body = CorrectBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', '请求参数不完整。');
    }
    return correctAndReplyStory(body.data);
  });

  app.post('/api/story/extract-next-scene', async (request) => {
    const body = ExtractBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', '请求参数不完整。');
    }
    return extractNextScene(body.data);
  });

  app.post('/api/story/generate-next-scene', async (request) => {
    const fields: Record<string, string> = {};
    let originalImage: { buffer: Buffer; mimetype: string } | undefined;
    let latestImage: { buffer: Buffer; mimetype: string } | undefined;

    for await (const part of request.parts()) {
      if (part.type === 'file') {
        if (part.fieldname !== 'original_image' && part.fieldname !== 'latest_image') {
          await part.toBuffer();
          continue;
        }
        const buffer = await part.toBuffer();
        if (buffer.byteLength > MAX_REFERENCE_BYTES) {
          throw new AppError(413, 'image_too_large', '参考图过大，请压缩后再试。');
        }
        if (!part.mimetype.startsWith('image/')) {
          throw new AppError(400, 'invalid_image', '参考图格式不正确。');
        }
        if (part.fieldname === 'original_image') {
          originalImage = { buffer, mimetype: part.mimetype };
        } else {
          latestImage = { buffer, mimetype: part.mimetype };
        }
      } else {
        fields[part.fieldname] = String(part.value ?? '');
      }
    }

    if (!originalImage) {
      const originalUrl = fields.original_image_url?.trim();
      if (originalUrl) {
        const downloaded = await downloadImage(originalUrl);
        originalImage = { buffer: downloaded.buffer, mimetype: downloaded.mimeType };
      }
    }
    if (!latestImage) {
      const latestUrl = fields.latest_image_url?.trim();
      if (latestUrl) {
        const downloaded = await downloadImage(latestUrl);
        latestImage = { buffer: downloaded.buffer, mimetype: downloaded.mimeType };
      }
    }
    if (!originalImage) {
      throw new AppError(400, 'missing_original_image', '缺少原图。');
    }
    const nextEventEn = fields.next_event_en?.trim();
    if (!nextEventEn) {
      throw new AppError(400, 'missing_next_event', '请先确认下一幕发生什么。');
    }

    const threadId = fields.thread_id?.trim() || randomUUID();
    const sceneId = fields.scene_id?.trim() || randomUUID();
    const storySummary = fields.story_summary?.trim() || '';
    const originalDataUri = toDataUri(originalImage.buffer, originalImage.mimetype);
    const latestDataUri = latestImage
      ? toDataUri(latestImage.buffer, latestImage.mimetype)
      : originalDataUri;

    const job = await createImageJob({
      threadId,
      sceneId,
      storySummary,
      nextEventEn,
      originalImage: originalDataUri,
      latestImage: latestDataUri,
    });

    return { jobId: job.id, status: job.status };
  });
}
