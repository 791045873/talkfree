import { AppError } from '../lib/errors.js';
import { clampString, stripWrappingQuotes } from '../lib/json.js';
import { deepseekJson } from '../providers/deepseek.js';
import {
  BATCH_TOPIC_SYSTEM_PROMPT,
  CUSTOM_TOPIC_SYSTEM_PROMPT,
  buildBatchTopicUserPrompt,
  buildCorrectionSystemPrompt,
  buildCorrectionUserPrompt,
  buildCustomTopicUserPrompt,
} from '../prompts/practice.js';
import type {
  Correction,
  CorrectionType,
  PracticeCorrectionResult,
  TopicDraft,
} from '../types.js';

const VALID_TYPES: CorrectionType[] = ['grammar', 'word_choice', 'collocation', 'other'];
const OPENING_HINT_COUNT = 3;
const HINT_MAX_CHARS = 20;

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

function normalizeCorrections(value: unknown): Correction[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 4)
    .map((item) => {
      const raw = (item ?? {}) as Record<string, unknown>;
      const original = clampString(raw.original, 300);
      const corrected = clampString(raw.corrected, 300);
      const reason = clampString(raw.reason_zh, 240);
      const type = VALID_TYPES.includes(raw.type as CorrectionType)
        ? (raw.type as CorrectionType)
        : 'other';
      if (!original || !corrected) return null;
      return { original, corrected, reason_zh: reason, type } satisfies Correction;
    })
    .filter((item): item is Correction => item !== null);
}

function normalizeRoundHint(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const hint = stripWrappingQuotes(value);
  if (!hint) return undefined;
  if (hint.length > HINT_MAX_CHARS * 2) return undefined;
  if (/[A-Za-z]/.test(hint)) return undefined;
  return hint;
}

function normalizeHints(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const hints = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => stripWrappingQuotes(item))
    .filter(
      (item) =>
        item.length > 0 &&
        item.length <= HINT_MAX_CHARS * 2 &&
        !/[A-Za-z]/.test(item),
    );
  const unique = Array.from(new Set(hints)).slice(0, OPENING_HINT_COUNT);
  return unique.length > 0 ? unique : undefined;
}

function normalizeTagList(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,，]/)
      : [];
  const tags = raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(tags)).slice(0, 5);
}

function sanitizeHistory(history: HistoryMessage[]): HistoryMessage[] {
  return history
    .filter(
      (message) =>
        (message.role === 'user' || message.role === 'assistant') &&
        typeof message.content === 'string' &&
        message.content.trim().length > 0,
    )
    .slice(-40)
    .map((message) => ({ role: message.role, content: message.content.slice(0, 4000) }));
}

export async function correctAndReplyPractice(input: {
  topic: string;
  history: HistoryMessage[];
  utterance: string;
  guidanceEnabled?: boolean;
  openingHints?: string[];
  previousHints?: string[];
}) {
  const utterance = input.utterance.trim();
  if (!utterance) {
    throw new AppError(400, 'empty_utterance', '先写一句想说的英文，再交给 AI。');
  }

  const result = await deepseekJson<Partial<PracticeCorrectionResult>>(
    [
      {
        role: 'system',
        content: buildCorrectionSystemPrompt(input.topic, {
          guidanceEnabled: input.guidanceEnabled ?? true,
          openingHints: input.openingHints ?? [],
        }),
      },
      ...sanitizeHistory(input.history),
      {
        role: 'user',
        content: buildCorrectionUserPrompt({
          utterance,
          previousHints: input.previousHints ?? [],
        }),
      },
    ],
    { maxTokens: 1800 },
  );

  const replyText = clampString(result.data.reply_text, 1200);
  if (!replyText) {
    throw new AppError(502, 'missing_reply', 'AI 返回的回复不完整，请再说一次试试。', true);
  }

  return {
    corrections: normalizeCorrections(result.data.corrections),
    optimized_full_sentence:
      clampString(result.data.optimized_full_sentence, 1200) || utterance,
    reply_text: replyText,
    reply_translation_zh: clampString(result.data.reply_translation_zh, 1200) || undefined,
    next_hint_zh: normalizeRoundHint(result.data.next_hint_zh),
    meta: result.meta,
  };
}

export async function generateTopicBatchService(input: {
  recentlyUsed: string[];
  queued: string[];
  count?: number;
}) {
  const count = Math.max(1, Math.min(input.count ?? 8, 12));
  const result = await deepseekJson<{ topics?: unknown }>(
    [
      { role: 'system', content: BATCH_TOPIC_SYSTEM_PROMPT },
      {
        role: 'user',
        content: buildBatchTopicUserPrompt(
          count,
          input.recentlyUsed.slice(-60),
          input.queued.slice(-20),
        ),
      },
    ],
    { maxTokens: 4000, timeoutMs: 90_000 },
  );

  if (!Array.isArray(result.data.topics)) {
    throw new AppError(502, 'invalid_topic_batch', 'AI 返回的话题列表格式异常，请稍后重试。', true);
  }

  return {
    topics: result.data.topics
      .map(normalizeTopicDraft)
      .filter((item): item is TopicDraft => item !== null)
      .slice(0, count),
    meta: result.meta,
  };
}

export async function generateCustomTopicService(input: {
  keyword: string;
  usedTitles: string[];
}) {
  const keyword = input.keyword.trim();
  if (!keyword) {
    throw new AppError(400, 'empty_keyword', '先写一个想练的关键词。');
  }
  const result = await deepseekJson<Partial<TopicDraft>>(
    [
      { role: 'system', content: CUSTOM_TOPIC_SYSTEM_PROMPT },
      {
        role: 'user',
        content: buildCustomTopicUserPrompt(keyword, input.usedTitles.slice(-10)),
      },
    ],
    { maxTokens: 900, timeoutMs: 60_000 },
  );

  const parsed = result.data;
  if (!parsed.title_en || !parsed.title_zh || !parsed.prompt_zh) {
    throw new AppError(502, 'invalid_topic', '话题生成结果不完整，请换个关键词再试。', true);
  }

  return {
    topic: {
      scene_en: parsed.scene_en?.trim() || keyword,
      title_en: parsed.title_en.trim(),
      title_zh: parsed.title_zh.trim(),
      prompt_zh: parsed.prompt_zh.trim(),
      icebreaker_en: parsed.icebreaker_en?.trim() || '',
      icebreaker_zh: parsed.icebreaker_zh?.trim() || '',
      icebreaker_role: 'learner' as const,
      hints_zh: normalizeHints(parsed.hints_zh),
    } satisfies TopicDraft,
    meta: result.meta,
  };
}

function normalizeTopicDraft(value: unknown): TopicDraft | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<TopicDraft>;
  const title = typeof raw.title_en === 'string' ? raw.title_en.trim() : '';
  const titleZh = typeof raw.title_zh === 'string' ? raw.title_zh.trim() : '';
  const prompt = typeof raw.prompt_zh === 'string' ? raw.prompt_zh.trim() : '';
  if (!title || !titleZh || !prompt) return null;
  const scene = typeof raw.scene_en === 'string' ? raw.scene_en.trim() : '';
  return {
    scene_en: scene || title,
    title_en: title,
    title_zh: titleZh,
    prompt_zh: prompt,
    icebreaker_en: typeof raw.icebreaker_en === 'string' ? raw.icebreaker_en.trim() : '',
    icebreaker_zh: typeof raw.icebreaker_zh === 'string' ? raw.icebreaker_zh.trim() : '',
    icebreaker_role: 'learner',
    tags: normalizeTagList(raw.tags),
    hints_zh: normalizeHints(raw.hints_zh),
  };
}
