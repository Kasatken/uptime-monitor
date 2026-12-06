import { describe, expect, it } from 'vitest';
import { HeartbeatChecker } from './heartbeat.checker.js';
import { monitorOf } from './test-monitor.js';

describe('HeartbeatChecker', () => {
  const checker = new HeartbeatChecker();
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  it('reports nothing before the first ping is due', async () => {
    const monitor = monitorOf('heartbeat', { graceSeconds: 60 }, { createdAt: minutesAgo(1) });
    expect(await checker.check(monitor)).toBeNull();
  });

  it('is up when the last ping is recent', async () => {
    const monitor = monitorOf(
      'heartbeat',
      { graceSeconds: 60 },
      { lastHeartbeatAt: minutesAgo(1) },
    );
    expect(await checker.check(monitor)).toMatchObject({ status: 'up' });
  });

  it('is down when pings stop', async () => {
    const monitor = monitorOf(
      'heartbeat',
      { graceSeconds: 60 },
      { lastHeartbeatAt: minutesAgo(10), intervalSeconds: 300 },
    );
    expect(await checker.check(monitor)).toMatchObject({
      status: 'down',
      message: 'Нет сигнала уже 10 мин',
    });
  });

  it('is down when the job never pinged at all', async () => {
    const monitor = monitorOf('heartbeat', { graceSeconds: 0 }, { createdAt: minutesAgo(5) });
    expect(await checker.check(monitor)).toMatchObject({
      message: 'Сигнал ещё ни разу не приходил',
    });
  });
});
