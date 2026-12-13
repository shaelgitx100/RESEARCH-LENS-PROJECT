export interface RetryOptions {
  attempts: number;
  baseDelayMs: number;
  maxDelayMs?: number;
  maxBudgetMs?: number;
  shouldRetry: (error: unknown) => boolean;
  onFailure?: (error: unknown, attempt: number) => void;
  onRetry?: (error: unknown, nextAttempt: number, delayMs: number) => void;
}

export function extractRetryAfterMs(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const err = error as {
    retryAfter?: unknown;
    headers?: Record<string, unknown>;
    response?: { headers?: Record<string, unknown> | { get?: (name: string) => string | null } };
  };
  const raw =
    err.retryAfter ??
    err.headers?.['retry-after'] ??
    (typeof (err.response?.headers as { get?: (n: string) => string | null } | undefined)?.get === 'function'
      ? (err.response!.headers as { get: (n: string) => string | null }).get('retry-after')
      : (err.response?.headers as Record<string, unknown> | undefined)?.['retry-after']);

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw * 1000;
  }
  if (typeof raw === 'string') {
    const seconds = Number(raw);
    if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
    const dateMs = Date.parse(raw);
    if (Number.isFinite(dateMs) && dateMs > Date.now()) return dateMs - Date.now();
  }
  return undefined;
}

export function retryDelayMs(baseDelayMs: number, failedAttempt: number, maxDelayMs = 15_000): number {
  const exponential = Math.max(0, baseDelayMs) * (2 ** Math.max(0, failedAttempt - 1));
  const capped = Math.min(maxDelayMs, exponential);
  // Add +/- 30% jitter to avoid thundering-herd retries.
  const jitterFactor = 0.7 + Math.random() * 0.6;
  return Math.round(capped * jitterFactor);
}

export async function retryWithBackoff<T>(operation: () => Promise<T>, options: RetryOptions): Promise<T> {
  const attempts = Math.max(1, Math.floor(options.attempts));
  const startedAt = Date.now();
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      options.onFailure?.(error, attempt);
      if (!options.shouldRetry(error) || attempt === attempts) throw error;

      const retryAfter = extractRetryAfterMs(error);
      const computed = retryDelayMs(options.baseDelayMs, attempt, options.maxDelayMs ?? 15_000);
      const delayMs = retryAfter ? Math.min(options.maxDelayMs ?? 15_000, Math.max(computed, retryAfter)) : computed;

      if (options.maxBudgetMs !== undefined) {
        const elapsed = Date.now() - startedAt;
        const remaining = options.maxBudgetMs - elapsed;
        // Do not sleep if the retry delay would exhaust the remaining budget.
        if (remaining <= delayMs + 500) {
          throw error;
        }
      }

      options.onRetry?.(error, attempt + 1, delayMs);
      if (delayMs > 0) await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
