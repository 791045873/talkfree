export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    retryable = false,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return '服务暂时不可用，请稍后重试。';
}

export async function mapProviderError(
  response: Response,
  provider: string,
): Promise<never> {
  const raw = await response.text().catch(() => '');
  let detail = raw.slice(0, 300);
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: string };
      message?: string;
    };
    detail = parsed.error?.message ?? parsed.message ?? detail;
  } catch {
    // keep raw text
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(502, 'provider_auth_failed', `${provider} 鉴权失败，请检查服务端配置。`);
  }
  if (response.status === 429) {
    throw new AppError(429, 'provider_rate_limited', `${provider} 请求太频繁，请稍后重试。`, true);
  }
  if (response.status >= 500) {
    throw new AppError(502, 'provider_unavailable', `${provider} 服务暂时不可用，请稍后重试。`, true);
  }
  throw new AppError(
    502,
    'provider_error',
    `${provider} 请求失败${detail ? `：${detail}` : '。'}`,
    true,
  );
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  provider: string,
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new AppError(504, 'provider_timeout', `${provider} 请求超时，请重试。`, true);
    }
    throw new AppError(502, 'network_error', `连接 ${provider} 失败，请检查网络。`, true);
  }
}
