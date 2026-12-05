import { AppError } from '../lib/errors.js';
import { clampString } from '../lib/json.js';
import { deepseekJson } from '../providers/deepseek.js';
import {
  NEXT_SCENE_EXTRACTION_PROMPT,
  STORY_SYSTEM_PROMPT,
} from '../prompts/story.js';
import type {
  Correction,
  CorrectionType,
  NextSceneExtraction,
  StoryCorrectionResult,
} from '../types.js';

const VALID_TYPES: CorrectionType[] = ['grammar', 'word_choice', 'collocation', 'other'];

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

function normalizeCorrections(value: unknown): Correction[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 3)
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

export async function correctAndReplyStory(input: {
  history: HistoryMessage[];
  utterance: string;
}) {
  const utterance = input.utterance.trim();
  if (!utterance) {
    throw new AppError(400, 'empty_utterance', '先写一句想说的英文，再交给 AI。');
  }

  const result = await deepseekJson<Partial<StoryCorrectionResult>>(
    [
      { role: 'system', content: STORY_SYSTEM_PROMPT },
      ...sanitizeHistory(input.history),
      {
        role: 'user',
        content: JSON.stringify({ utterance }),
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
    meta: result.meta,
  };
}

export async function extractNextScene(input: {
  history: HistoryMessage[];
  utterance?: string;
}): Promise<{ extraction: NextSceneExtraction; meta: unknown }> {
  const result = await deepseekJson<Partial<NextSceneExtraction>>(
    [
      { role: 'system', content: NEXT_SCENE_EXTRACTION_PROMPT },
      ...sanitizeHistory(input.history),
      {
        role: 'user',
        content: JSON.stringify({
          task: 'extract_next_scene',
          ...(input.utterance ? { latest_utterance: input.utterance } : {}),
        }),
      },
    ],
    { maxTokens: 900 },
  );

  const data = result.data;
  const hasNext = data.has_next_event === true;
  return {
    extraction: {
      has_next_event: hasNext,
      next_event_zh: clampString(data.next_event_zh, 400) || undefined,
      next_event_en: clampString(data.next_event_en, 800) || undefined,
      characters: Array.isArray(data.characters)
        ? data.characters
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
            .slice(0, 6)
        : undefined,
      setting: clampString(data.setting, 300) || undefined,
      mood: clampString(data.mood, 200) || undefined,
    },
    meta: result.meta,
  };
}
