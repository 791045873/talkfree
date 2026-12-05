import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { AppError } from '../lib/errors.js';
import { pollCobabaImage, submitCobabaImage } from '../providers/cobaba.js';
import { buildNextSceneImagePrompt } from '../prompts/story.js';
import { cosKeyForStoryScene, uploadCosBuffer } from './cos.js';
import { downloadImage, normalizeGeneratedImage } from './image.js';
import type { ImageJob } from '../types.js';

interface JobContext {
  threadId: string;
  sceneId: string;
  prompt: string;
  startedAt: number;
}

const jobs = new Map<string, ImageJob>();
const contexts = new Map<string, JobContext>();
const polling = new Set<string>();
const DAY_MS = 24 * 60 * 60 * 1000;
let imageCountDate = '';
let imageCount = 0;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function assertImageQuota(): void {
  const today = todayKey();
  if (imageCountDate !== today) {
    imageCountDate = today;
    imageCount = 0;
  }
  if (imageCount >= config.limits.maxImageGenerationsPerDay) {
    throw new AppError(
      429,
      'image_quota_exceeded',
      '今天的下一幕生成次数已用完，明天再试。',
    );
  }
}

export function countImageGeneration(): void {
  const today = todayKey();
  if (imageCountDate !== today) {
    imageCountDate = today;
    imageCount = 0;
  }
  imageCount += 1;
}

export async function createImageJob(input: {
  threadId: string;
  sceneId: string;
  storySummary: string;
  nextEventEn: string;
  originalImage: string;
  latestImage?: string;
}): Promise<ImageJob> {
  assertImageQuota();

  const prompt = buildNextSceneImagePrompt({
    storySummary: input.storySummary,
    nextEventEn: input.nextEventEn,
  });
  const images = [input.originalImage];
  if (input.latestImage && input.latestImage !== input.originalImage) {
    images.push(input.latestImage);
  }

  const startedAt = Date.now();
  const task = await submitCobabaImage({ prompt, images });
  const now = Date.now();
  const job: ImageJob = {
    id: randomUUID(),
    status: 'running',
    createdAt: now,
    updatedAt: now,
    cobabaTaskId: task.taskId,
    prompt,
  };
  jobs.set(job.id, job);
  contexts.set(job.id, {
    threadId: input.threadId,
    sceneId: input.sceneId,
    prompt,
    startedAt,
  });
  countImageGeneration();
  return publicJob(job);
}

export async function getImageJob(id: string): Promise<ImageJob | null> {
  const job = jobs.get(id);
  if (!job) return null;
  if (job.status === 'running' || job.status === 'pending') {
    await refreshJob(job);
  }
  return publicJob(job);
}

async function refreshJob(job: ImageJob): Promise<void> {
  if (polling.has(job.id) || !job.cobabaTaskId) return;
  polling.add(job.id);
  try {
    const result = await pollCobabaImage(job.cobabaTaskId);
    job.updatedAt = Date.now();

    if (result.status === 'running') {
      job.status = 'running';
      job.progress = result.progress;
      return;
    }
    if (result.status === 'violation') {
      job.status = 'failed';
      job.error = {
        code: 'content_policy',
        message: '这个画面无法生成，请换一种说法。',
        retryable: false,
      };
      return;
    }
    if (result.status === 'failed') {
      job.status = 'failed';
      job.error = {
        code: 'image_generation_failed',
        message: '图片生成失败，请重试。',
        retryable: true,
      };
      return;
    }

    if (!result.imageUrl) {
      throw new AppError(502, 'missing_image_url', '图片生成成功但没有返回图片地址。', true);
    }

    const downloaded = await downloadImage(result.imageUrl);
    const normalized = await normalizeGeneratedImage(downloaded.buffer);
    const context = contexts.get(job.id);
    if (!context) {
      throw new AppError(500, 'job_context_missing', '图片任务上下文丢失，请重试。', true);
    }
    const key = cosKeyForStoryScene(context.threadId, context.sceneId);
    const url = await uploadCosBuffer(normalized.buffer, key, normalized.mimeType);

    job.status = 'done';
    job.progress = 100;
    job.image = {
      url,
      key,
      width: normalized.width,
      height: normalized.height,
      mimeType: normalized.mimeType,
      size: normalized.size,
    };
    job.meta = {
      provider: 'cobaba',
      model: config.cobaba.model,
      latencyMs: Date.now() - context.startedAt,
    };
  } catch (error) {
    if (error instanceof AppError && error.retryable) {
      job.updatedAt = Date.now();
      return;
    }
    job.status = 'failed';
    job.updatedAt = Date.now();
    job.error = {
      code: error instanceof AppError ? error.code : 'image_generation_failed',
      message: error instanceof Error ? error.message : '图片生成失败，请重试。',
      retryable: true,
    };
  } finally {
    polling.delete(job.id);
  }
}

function publicJob(job: ImageJob): ImageJob {
  return {
    id: job.id,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    progress: job.progress,
    image: job.image,
    error: job.error,
    meta: job.meta,
  };
}

// 单人使用：内存任务保留 1 小时；服务重启会丢失进行中的任务。
const cleanupTimer = setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [id, job] of jobs) {
    if (job.updatedAt < cutoff && job.status !== 'running' && job.status !== 'pending') {
      jobs.delete(id);
      contexts.delete(id);
    }
  }
}, 10 * 60 * 1000);
cleanupTimer.unref();
