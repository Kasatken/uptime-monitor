import type { HttpConfig } from '@vigil/shared';
import { matchesStatusSpec } from './http-status.js';
import { describeNetworkError } from './network-errors.js';
import { type CheckOutcome, down, elapsedMs } from './outcome.js';

const USER_AGENT = 'VigilUptimeMonitor/1.0';
const SSL_WARNING_DAYS = 7;
const DAY_MS = 86_400_000;
export const MAX_BODY_BYTES = 1024 * 1024;

export interface HttpCheckOptions {
  /** Expiry of the site's TLS certificate; leave out to skip the certificate check. */
  certificateExpiry?: (url: string) => Promise<Date | null>;
}

export async function runHttpCheck(
  config: HttpConfig,
  signal: AbortSignal,
  options: HttpCheckOptions = {},
): Promise<CheckOutcome> {
  const { url, method, keyword, timeoutMs, expectedStatus, degradedAfterMs } = config;
  const startedAt = performance.now();

  let statusCode: number;
  let responseMs: number;
  let body = '';
  try {
    const response = await fetch(url, {
      method,
      redirect: 'follow',
      headers: { 'user-agent': USER_AGENT, accept: '*/*' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    // Response time = time to headers. Body download depends on page size, not server health.
    responseMs = elapsedMs(startedAt);
    statusCode = response.status;

    if (keyword && method === 'GET') body = await readText(response, MAX_BODY_BYTES);
    else await response.body?.cancel();
  } catch (error) {
    return down(describeNetworkError(error, timeoutMs));
  }

  const base = { responseMs, statusCode };
  if (!matchesStatusSpec(statusCode, expectedStatus)) {
    return {
      ...base,
      status: 'down',
      message: `Ожидался код ${expectedStatus}, получен ${statusCode}`,
    };
  }
  if (keyword && method === 'GET' && !body.includes(keyword)) {
    return { ...base, status: 'down', message: `На странице нет текста «${keyword}»` };
  }

  // undefined keeps the stored expiry: without a reader we know nothing about certificates
  let sslExpiresAt: Date | null | undefined;
  if (options.certificateExpiry) {
    sslExpiresAt = url.startsWith('https:') ? await options.certificateExpiry(url) : null;
  }
  const sslDaysLeft = sslExpiresAt
    ? Math.floor((sslExpiresAt.getTime() - Date.now()) / DAY_MS)
    : null;

  if (sslDaysLeft !== null && sslDaysLeft <= SSL_WARNING_DAYS) {
    return {
      ...base,
      status: 'degraded',
      sslExpiresAt,
      message: `SSL-сертификат истекает через ${Math.max(sslDaysLeft, 0)} дн.`,
    };
  }
  if (degradedAfterMs && responseMs > degradedAfterMs) {
    return {
      ...base,
      status: 'degraded',
      sslExpiresAt,
      message: `Медленный ответ: ${responseMs} мс при пороге ${degradedAfterMs} мс`,
    };
  }
  return { ...base, status: 'up', sslExpiresAt };
}

// The keyword search reads at most `limit` bytes, so a huge or endless page cannot eat the memory.
async function readText(response: Response, limit: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';

  const decoder = new TextDecoder();
  let text = '';
  let received = 0;
  while (received < limit) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    received += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return text;
}
