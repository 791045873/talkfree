import { AppError } from './errors.js';

export function parseJsonLoose<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // fall through
      }
    }
    throw new AppError(502, 'invalid_json', 'AI 返回的内容格式异常，请再试一次。', true);
  }
}

export function stripWrappingQuotes(value: string): string {
  return value
    .trim()
    .replace(/^["'“”「『]+/, '')
    .replace(/["'“”」』]+$/, '')
    .trim();
}

export function clampString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}
