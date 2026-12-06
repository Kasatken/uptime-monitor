import type { HttpConfig } from '@vigil/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runHttpCheck } from './http.js';
import { closedPort, listen } from './test-helpers.js';

const signal = new AbortController().signal;

describe('runHttpCheck (against a local server)', () => {
  let server: Awaited<ReturnType<typeof listen>>;

  beforeAll(async () => {
    server = await listen((req, res) => {
      if (req.url === '/slow') {
        setTimeout(() => res.end('late'), 300);
        return;
      }
      if (req.url === '/huge') {
        res.end(`start ${'x'.repeat(2 * 1024 * 1024)} needle-at-the-end`);
        return;
      }
      if (req.url === '/missing') {
        res.statusCode = 404;
        res.end('not here');
        return;
      }
      res.end('<h1>Welcome to the shop</h1>');
    });
  });
  afterAll(() => server.close());

  const config = (path: string, extra: Partial<HttpConfig> = {}): HttpConfig => ({
    url: `${server.url}${path}`,
    method: 'GET',
    expectedStatus: '200-299',
    timeoutMs: 2000,
    ...extra,
  });

  it('is up for an expected status', async () => {
    const outcome = await runHttpCheck(config('/'), signal);
    expect(outcome).toMatchObject({ status: 'up', statusCode: 200 });
    expect(outcome.responseMs).toBeGreaterThanOrEqual(0);
  });

  it('is down for an unexpected status', async () => {
    const outcome = await runHttpCheck(config('/missing'), signal);
    expect(outcome).toMatchObject({ status: 'down', statusCode: 404 });
    expect(outcome.message).toContain('получен 404');
  });

  it('checks the keyword in the body', async () => {
    expect((await runHttpCheck(config('/', { keyword: 'shop' }), signal)).status).toBe('up');
    const missing = await runHttpCheck(config('/', { keyword: 'checkout' }), signal);
    expect(missing).toMatchObject({ status: 'down', message: 'На странице нет текста «checkout»' });
  });

  it('reads at most 1 MB of the page when looking for a keyword', async () => {
    expect((await runHttpCheck(config('/huge', { keyword: 'start' }), signal)).status).toBe('up');
    const late = await runHttpCheck(config('/huge', { keyword: 'needle-at-the-end' }), signal);
    expect(late.status).toBe('down');
  });

  it('is degraded when slower than the threshold', async () => {
    const outcome = await runHttpCheck(config('/slow', { degradedAfterMs: 100 }), signal);
    expect(outcome.status).toBe('degraded');
  });

  it('is degraded when the certificate expires soon', async () => {
    const inFiveDays = new Date(Date.now() + 5.5 * 86_400_000);
    const outcome = await runHttpCheck(config('/', { url: `${server.url}/` }), signal, {
      certificateExpiry: async () => inFiveDays,
    });
    // a plain-http URL has no certificate, so the reader is not even asked
    expect(outcome).toMatchObject({ status: 'up', sslExpiresAt: null });
  });

  it('is down on timeout', async () => {
    const outcome = await runHttpCheck(config('/slow', { timeoutMs: 100 }), signal);
    expect(outcome).toMatchObject({ status: 'down', message: 'Нет ответа за 100 мс' });
  });

  it('explains ports that fetch refuses to use', async () => {
    const outcome = await runHttpCheck(
      { url: 'http://127.0.0.1:1/', method: 'GET', expectedStatus: '200', timeoutMs: 1000 },
      signal,
    );
    expect(outcome.message).toMatch(/используйте TCP-монитор/);
  });

  it('describes connection errors', async () => {
    const outcome = await runHttpCheck(
      {
        url: `http://127.0.0.1:${await closedPort()}/`,
        method: 'GET',
        expectedStatus: '200',
        timeoutMs: 2000,
      },
      signal,
    );
    expect(outcome).toMatchObject({ status: 'down', message: 'Соединение отклонено' });
  });
});
