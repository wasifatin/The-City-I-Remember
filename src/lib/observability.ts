const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_OR_JWT_REGEX = /(Bearer\s+[A-Za-z0-9\-_.]+|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9._-]+)/gi;

const SENSITIVE_KEYS = new Set([
  'email',
  'useremail',
  'reply_email',
  'replyemail',
  'story',
  'storytext',
  'title',
  'password',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'cookie',
  'user_id',
  'userid',
]);

export interface ScrubbedErrorEvent {
  release: string;
  environment: string;
  route: string;
  name: string;
  message: string;
  context?: Record<string, unknown>;
  timestamp: string;
}

function scrubString(text: string): string {
  return text
    .replace(EMAIL_REGEX, '[redacted-email]')
    .replace(BEARER_OR_JWT_REGEX, '[redacted-token]');
}

/**
 * Recursively strips PII (emails, tokens, story text, titles, auth headers)
 * from any diagnostic object before emitting to error monitoring.
 */
export function scrubPii<T>(value: T, depth = 0): T {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubString(value) as T;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => scrubPii(item, depth + 1)) as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const normalized = k.toLowerCase();
      if (SENSITIVE_KEYS.has(normalized)) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrubPii(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}

function parseSentryDsn(dsn: string): { storeUrl: string; key: string } | null {
  try {
    const parsed = new URL(dsn);
    const key = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (!key || !projectId) return null;
    return {
      key,
      storeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/store/?sentry_key=${key}&sentry_version=7`,
    };
  } catch {
    return null;
  }
}

const reportedEvents: ScrubbedErrorEvent[] = [];

export function getRecordedScrubbedEvents(): readonly ScrubbedErrorEvent[] {
  return reportedEvents;
}

/**
 * Reports an unexpected client error with PII strictly scrubbed.
 * Uses VITE_SENTRY_DSN when configured and never includes memory prose or emails.
 */
export function reportClientError(
  error: unknown,
  context?: Record<string, unknown>
): ScrubbedErrorEvent {
  const errObj = error instanceof Error ? error : new Error(String(error ?? 'Unknown error'));
  const route =
    typeof window !== 'undefined' ? window.location.pathname : 'server';

  const event: ScrubbedErrorEvent = {
    release:
      (import.meta.env.VITE_APP_RELEASE as string | undefined) ?? 'the-city-i-remember@1.0.0',
    environment: import.meta.env.MODE ?? 'production',
    route,
    name: scrubString(errObj.name || 'Error'),
    message: scrubString(errObj.message || 'Unexpected error'),
    context: context ? scrubPii(context) : undefined,
    timestamp: new Date().toISOString(),
  };

  reportedEvents.push(event);
  if (reportedEvents.length > 50) reportedEvents.shift();

  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  const parsed = dsn ? parseSentryDsn(dsn) : null;
  if (parsed && typeof fetch !== 'undefined') {
    void fetch(parsed.storeUrl, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_id: crypto.randomUUID?.().replace(/-/g, '') ?? String(Date.now()),
        timestamp: event.timestamp,
        platform: 'javascript',
        release: event.release,
        environment: event.environment,
        level: 'error',
        exception: {
          values: [{ type: event.name, value: event.message }],
        },
        tags: { route: event.route },
        extra: event.context ?? {},
      }),
    }).catch(() => undefined);
  }

  return event;
}
