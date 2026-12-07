import type { CorrectionResult, TopicDraft } from '../types';
import { getTtsBlob, putTtsBlob } from './db';
import { ttsCacheKey } from './utils';

const appBase = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;
const API_BASE = `${appBase}api`;

interface BackendErrorBody {
  error?: {
    code?: string;
    message?: string;
    retryable?: boolean;
  };
}

export class BackendError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly status: number;

  constructor(status: number, code: string, message: string, retryable = false) {
    super(message);
    this.name = 'BackendError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof BackendError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return '出了点问题，请稍后重试。';
}

async function backendFetch(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
    });
  } catch {
    throw new BackendError(0, 'network_error', '网络连接失败，请检查网络后重试。', true);
  }

  if (!response.ok) {
    let body: BackendErrorBody | null = null;
    try {
      body = (await response.json()) as BackendErrorBody;
    } catch {
      body = null;
    }
    throw new BackendError(
      response.status,
      body?.error?.code ?? 'request_failed',
      body?.error?.message ?? `请求失败（${response.status}）`,
      body?.error?.retryable ?? response.status >= 500,
    );
  }
  return response;
}

async function backendJson<T>(path: string, body: unknown, method = 'POST'): Promise<T> {
  const response = await backendFetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  return (await response.json()) as T;
}

export async function getAuthStatus(): Promise<boolean> {
  const response = await backendFetch('/auth/status');
  const data = (await response.json()) as { authenticated?: boolean };
  return data.authenticated === true;
}

export async function login(password: string): Promise<void> {
  await backendJson<{ ok: boolean }>('/auth/login', { password });
}

export async function logout(): Promise<void> {
  await backendJson<{ ok: boolean }>('/auth/logout', {});
}

export interface StoryHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export async function correctAndReplyStory(input: {
  history: StoryHistoryMessage[];
  utterance: string;
}): Promise<CorrectionResult> {
  return backendJson<CorrectionResult>('/story/correct-and-reply', input);
}

export async function correctAndReplyPractice(input: {
  topic: string;
  history: StoryHistoryMessage[];
  utterance: string;
  guidanceEnabled?: boolean;
  openingHints?: string[];
  previousHints?: string[];
}): Promise<CorrectionResult> {
  return backendJson<CorrectionResult>('/practice/correct-and-reply', input);
}

export async function generateTopicBatch(
  recentlyUsed: string[],
  queued: string[],
  count = 8,
): Promise<TopicDraft[]> {
  const data = await backendJson<{ topics: TopicDraft[] }>('/topics/batch', {
    recentlyUsed,
    queued,
    count,
  });
  return data.topics;
}

export async function generateCustomTopic(
  keyword: string,
  usedTitles: string[] = [],
): Promise<TopicDraft> {
  const data = await backendJson<{ topic: TopicDraft }>('/topics/custom', {
    keyword,
    usedTitles,
  });
  return data.topic;
}

export interface NextSceneExtraction {
  has_next_event: boolean;
  next_event_zh?: string;
  next_event_en?: string;
  characters?: string[];
  setting?: string;
  mood?: string;
}

export async function extractNextScene(input: {
  history: StoryHistoryMessage[];
  utterance?: string;
}): Promise<{
  extraction: NextSceneExtraction;
  meta?: unknown;
}> {
  return backendJson('/story/extract-next-scene', input);
}

export interface JobImage {
  url: string;
  key: string;
  width: number;
  height: number;
  mimeType: string;
  size: number;
}

export interface ImageJob {
  id: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  progress?: number;
  image?: JobImage;
  error?: { code: string; message: string; retryable: boolean };
  meta?: { provider: string; model: string; latencyMs: number };
}

export async function generateNextScene(input: {
  originalImageUrl: string;
  latestImageUrl?: string;
  threadId: string;
  sceneId: string;
  storySummary: string;
  nextEventEn: string;
}): Promise<{ jobId: string; status: string }> {
  const form = new FormData();
  form.append('original_image_url', input.originalImageUrl);
  if (input.latestImageUrl) {
    form.append('latest_image_url', input.latestImageUrl);
  }
  form.append('thread_id', input.threadId);
  form.append('scene_id', input.sceneId);
  form.append('story_summary', input.storySummary);
  form.append('next_event_en', input.nextEventEn);
  const response = await backendFetch('/story/generate-next-scene', {
    method: 'POST',
    body: form,
  });
  return (await response.json()) as { jobId: string; status: string };
}

export async function getImageJob(jobId: string): Promise<ImageJob> {
  const response = await backendFetch(`/jobs/${encodeURIComponent(jobId)}`);
  return (await response.json()) as ImageJob;
}

export async function transcribeStoryAudio(wav: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', wav, 'recording.wav');
  const response = await backendFetch('/audio/transcribe', {
    method: 'POST',
    body: form,
  });
  const data = (await response.json()) as { text?: string };
  return data.text?.trim() ?? '';
}

export async function getOrCreateStoryTtsBlob(text: string, voice: string): Promise<Blob> {
  const key = ttsCacheKey(text, voice);
  const cached = await getTtsBlob(key);
  if (cached) return cached;

  const response = await backendFetch('/audio/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });
  const blob = await response.blob();
  if (!blob.size) {
    throw new BackendError(502, 'missing_audio', 'TTS 没有返回音频，请稍后重试。', true);
  }
  await putTtsBlob(key, blob, { voice, text });
  return blob;
}

/** 话题练习沿用的别名，避免调用方再区分 story / practice。 */
export const transcribeAudio = transcribeStoryAudio;
export const getOrCreateTtsBlob = getOrCreateStoryTtsBlob;
