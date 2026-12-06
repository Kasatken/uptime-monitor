import { describe, expect, it } from 'vitest';
import { runTcpCheck } from './tcp.js';
import { closedPort, listen } from './test-helpers.js';

const signal = new AbortController().signal;

describe('runTcpCheck', () => {
  it('connects to an open port', async () => {
    const server = await listen();
    const outcome = await runTcpCheck(
      { host: '127.0.0.1', port: server.port, timeoutMs: 2000 },
      signal,
    );
    await server.close();
    expect(outcome.status).toBe('up');
  });

  it('reports a refused connection', async () => {
    const outcome = await runTcpCheck(
      { host: '127.0.0.1', port: await closedPort(), timeoutMs: 2000 },
      signal,
    );
    expect(outcome).toMatchObject({ status: 'down', message: 'Соединение отклонено' });
  });
});
