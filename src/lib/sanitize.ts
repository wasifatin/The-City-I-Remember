const CONTROL_AND_BIDI_REGEX =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Strips invisible control/bidirectional override characters and normalizes
 * whitespace on user-provided plain text before validation, persistence, or export.
 */
export function sanitizePlainText(input: string, maxLength?: number): string {
  const cleaned = (input ?? '')
    .replace(CONTROL_AND_BIDI_REGEX, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

  if (typeof maxLength === 'number' && maxLength > 0 && cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength).trimEnd();
  }
  return cleaned;
}

/**
 * Escapes HTML/SVG special characters when rendering dynamic text inside
 * server/edge metadata templates or SVG OpenGraph cards.
 */
export function escapeHtmlForMeta(input: string): string {
  return sanitizePlainText(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Retries transient async operations (e.g. photo uploads on slow mobile networks)
 * with capped exponential backoff.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  attempts = 3,
  baseDelayMs = 450
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (i === attempts - 1) break;
      const delay = baseDelayMs * Math.pow(2, i);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}
