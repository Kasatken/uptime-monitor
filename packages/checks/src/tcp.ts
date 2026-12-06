import net from 'node:net';
import type { TcpConfig } from '@vigil/shared';
import { describeNetworkError } from './network-errors.js';
import { type CheckOutcome, down, elapsedMs } from './outcome.js';

export async function runTcpCheck(config: TcpConfig, signal: AbortSignal): Promise<CheckOutcome> {
  const { host, port, timeoutMs, degradedAfterMs } = config;
  const startedAt = performance.now();

  try {
    await connect(host, port, AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]));
  } catch (error) {
    return down(describeNetworkError(error, timeoutMs));
  }

  const responseMs = elapsedMs(startedAt);
  if (degradedAfterMs && responseMs > degradedAfterMs) {
    return {
      status: 'degraded',
      responseMs,
      message: `Медленное подключение: ${responseMs} мс при пороге ${degradedAfterMs} мс`,
    };
  }
  return { status: 'up', responseMs };
}

function connect(host: string, port: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port, signal });
    socket.once('connect', () => {
      socket.destroy();
      resolve();
    });
    socket.once('error', (error) => {
      socket.destroy();
      reject(error);
    });
  });
}
