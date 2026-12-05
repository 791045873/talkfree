import { config } from '../config.js';
import { AppError, fetchWithTimeout, mapProviderError } from '../lib/errors.js';
import { parseJsonLoose } from '../lib/json.js';
import type { ChatUsage } from '../types.js';

interface DeepSeekMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface DeepSeekResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ text?: string }>;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
    prompt_cache_hit_tokens?: number;
  };
}

function extractContent(data: DeepSeekResponse): string {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function usageOf(data: DeepSeekResponse): ChatUsage {
  return {
    inputTokens: Math.max(0, data.usage?.prompt_tokens ?? 0),
    outputTokens: Math.max(0, data.usage?.completion_tokens ?? 0),
    cachedInputTokens: Math.max(
      0,
      data.usage?.prompt_tokens_details?.cached_tokens ??
        data.usage?.prompt_cache_hit_tokens ??
        0,
    ),
  };
}

export interface DeepSeekJsonResult<T> {
  data: T;
  meta: {
    provider: 'deepseek';
    model: string;
    latencyMs: number;
    usage: ChatUsage;
  };
}

export async function deepseekJson<T>(
  messages: DeepSeekMessage[],
  options: { maxTokens?: number; timeoutMs?: number } = {},
): Promise<DeepSeekJsonResult<T>> {
  const startedAt = Date.now();
  const response = await fetchWithTimeout(
    `${config.deepseek.baseUrl}/chat/completions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.deepseek.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.deepseek.model,
        messages,
        stream: false,
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        max_tokens: options.maxTokens ?? 1800,
      }),
    },
    options.timeoutMs ?? 90_000,
    'DeepSeek',
  );

  if (!response.ok) await mapProviderError(response, 'DeepSeek');

  const payload = (await response.json()) as DeepSeekResponse;
  const content = extractContent(payload);
  if (!content) {
    throw new AppError(502, 'empty_response', 'AI 返回了空响应，请稍后重试。', true);
  }

  return {
    data: parseJsonLoose<T>(content),
    meta: {
      provider: 'deepseek',
      model: config.deepseek.model,
      latencyMs: Date.now() - startedAt,
      usage: usageOf(payload),
    },
  };
}
