import { config } from '../config.js';
import { AppError, fetchWithTimeout, mapProviderError } from '../lib/errors.js';

interface CobabaTask {
  id?: string;
  status?: 'running' | 'succeeded' | 'failed' | 'violation';
  progress?: number;
  results?: Array<{ url?: string }>;
  error?: string;
  code?: string;
  message?: string;
}

async function readTask(response: Response): Promise<CobabaTask> {
  const raw = await response.text();
  let parsed: CobabaTask = {};
  try {
    parsed = raw ? (JSON.parse(raw) as CobabaTask) : {};
  } catch {
    parsed = { message: raw.slice(0, 300) };
  }

  if (!response.ok) {
    if (parsed.status === 'violation') {
      throw new AppError(422, 'content_policy', '这个画面无法生成，请换一种说法。');
    }
    if (parsed.status === 'failed') {
      throw new AppError(502, 'image_generation_failed', '图片生成失败，请重试。', true);
    }
    if (response.status === 400) {
      throw new AppError(
        502,
        'image_request_failed',
        `图片生成请求失败${parsed.error || parsed.message ? `：${parsed.error ?? parsed.message}` : ''}`,
        true,
      );
    }
    await mapProviderError(response, 'Cobaba');
  }
  return parsed;
}

export interface CobabaSubmitResult {
  taskId: string;
  status: string;
}

export async function submitCobabaImage(input: {
  prompt: string;
  images: string[];
}): Promise<CobabaSubmitResult> {
  const response = await fetchWithTimeout(
    `${config.cobaba.baseUrl}/api/generate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.cobaba.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.cobaba.model,
        prompt: input.prompt,
        images: input.images,
        aspectRatio: config.cobaba.aspectRatio,
        quality: config.cobaba.quality,
        replyType: 'async',
      }),
    },
    60_000,
    'Cobaba',
  );

  const task = await readTask(response);
  if (!task.id) {
    throw new AppError(502, 'missing_task_id', '图片生成没有返回任务 ID，请重试。', true);
  }
  return { taskId: task.id, status: task.status ?? 'running' };
}

export interface CobabaPollResult {
  status: 'running' | 'succeeded' | 'failed' | 'violation';
  progress?: number;
  imageUrl?: string;
  error?: string;
}

export async function pollCobabaImage(taskId: string): Promise<CobabaPollResult> {
  const response = await fetchWithTimeout(
    `${config.cobaba.baseUrl}/api/result?id=${encodeURIComponent(taskId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${config.cobaba.apiKey}`,
      },
    },
    30_000,
    'Cobaba',
  );

  const task = await readTask(response);
  if (task.status === 'succeeded') {
    const url = task.results?.[0]?.url;
    if (!url) {
      throw new AppError(502, 'missing_image_url', '图片生成成功但没有返回图片地址。', true);
    }
    return { status: 'succeeded', progress: task.progress, imageUrl: url };
  }
  if (task.status === 'violation') {
    return { status: 'violation', progress: task.progress, error: task.error };
  }
  if (task.status === 'failed') {
    return { status: 'failed', progress: task.progress, error: task.error };
  }
  return { status: 'running', progress: task.progress };
}
