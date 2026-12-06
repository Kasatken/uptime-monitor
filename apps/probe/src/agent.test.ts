import type { ProbeJobDto, ProbeResultInput } from '@vigil/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProbeAgent, type ProbeApi, type RunCheck } from './agent.js';

const tcpJob = (monitorId: string, intervalSeconds = 60, port = 443): ProbeJobDto => ({
  monitorId,
  type: 'tcp',
  intervalSeconds,
  config: { host: 'node.example.com', port, timeoutMs: 5000 },
});

function setup() {
  const sent: ProbeResultInput[][] = [];
  let failSends = false;
  const api: ProbeApi = {
    fetchJobs: async () => [],
    sendResults: async (results) => {
      if (failSends) throw new Error('offline');
      sent.push(results);
    },
  };
  const run = vi.fn<RunCheck>(async () => ({ status: 'up', responseMs: 42 }));
  const agent = new ProbeAgent(api, run);
  return { agent, run, sent, setOffline: (value: boolean) => (failSends = value) };
}

describe('ProbeAgent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs every job on its own interval', async () => {
    const { agent, run } = setup();
    agent.sync([tcpJob('a', 60), tcpJob('b', 30)]);

    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    // a: 0 s and 60 s; b: 0 s, 30 s and 60 s
    expect(run).toHaveBeenCalledTimes(5);
  });

  it('stops removed jobs and restarts changed ones', async () => {
    const { agent, run } = setup();
    agent.sync([tcpJob('a'), tcpJob('b')]);
    await vi.advanceTimersByTimeAsync(0);

    agent.sync([tcpJob('a', 60, 8443)]);
    expect(agent.activeJobs).toBe(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(run.mock.calls.at(-1)?.[0]).toMatchObject({ monitorId: 'a', config: { port: 8443 } });
  });

  it('keeps results through a failed send and delivers them later', async () => {
    const { agent, sent, setOffline } = setup();
    agent.sync([tcpJob('a', 60)]);
    await vi.advanceTimersByTimeAsync(0);

    setOffline(true);
    await expect(agent.flush()).rejects.toThrow('offline');
    expect(agent.pendingResults).toBe(1);

    await vi.advanceTimersByTimeAsync(60_000);
    setOffline(false);
    await agent.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(2);
    expect(sent[0]?.[0]).toMatchObject({ monitorId: 'a', status: 'up', responseMs: 42 });
  });

  it('reports a crashing check as down instead of dying', async () => {
    const { agent, run, sent } = setup();
    run.mockRejectedValueOnce(new Error('bug'));
    agent.sync([tcpJob('a')]);
    await vi.advanceTimersByTimeAsync(0);
    await agent.flush();
    expect(sent[0]?.[0]).toMatchObject({ status: 'down', message: 'Внутренняя ошибка проверки' });
  });
});
