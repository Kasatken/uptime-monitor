import { type CheckOutcome, runDnsCheck, runHttpCheck, runTcpCheck } from '@vigil/checks';
import type { ProbeJobDto, ProbeResultInput } from '@vigil/shared';

export type RunCheck = (job: ProbeJobDto, signal: AbortSignal) => Promise<CheckOutcome>;

export const runJob: RunCheck = (job, signal) => {
  switch (job.type) {
    case 'http':
      return runHttpCheck(job.config, signal);
    case 'tcp':
      return runTcpCheck(job.config, signal);
    case 'dns':
      return runDnsCheck(job.config, signal);
  }
};

export interface ProbeApi {
  fetchJobs(): Promise<ProbeJobDto[]>;
  sendResults(results: ProbeResultInput[]): Promise<void>;
}

const MAX_BUFFERED_RESULTS = 500;

/**
 * Keeps one timer per job, the same way the server schedules its own checks, and
 * sends results in small batches. Results survive a lost connection to Vigil:
 * they stay buffered and go out with the next successful send.
 */
export class ProbeAgent {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly jobs = new Map<string, ProbeJobDto>();
  private buffer: ProbeResultInput[] = [];
  private readonly shutdown = new AbortController();

  constructor(
    private readonly api: ProbeApi,
    private readonly run: RunCheck = runJob,
  ) {}

  /** Applies a fresh job list: new jobs start, removed ones stop, changed ones restart. */
  sync(jobs: ProbeJobDto[]) {
    const incoming = new Map(jobs.map((job) => [job.monitorId, job]));

    for (const id of this.jobs.keys()) {
      if (!incoming.has(id)) this.stop(id);
    }
    for (const [id, job] of incoming) {
      const current = this.jobs.get(id);
      if (current && JSON.stringify(current) === JSON.stringify(job)) continue;
      this.stop(id);
      this.jobs.set(id, job);
      this.plan(job, Math.random() * Math.min(job.intervalSeconds * 1000, 10_000));
    }
  }

  async flush() {
    if (this.buffer.length === 0) return;
    const batch = this.buffer;
    this.buffer = [];
    try {
      await this.api.sendResults(batch);
    } catch (error) {
      this.buffer = [...batch, ...this.buffer].slice(-MAX_BUFFERED_RESULTS);
      throw error;
    }
  }

  get pendingResults() {
    return this.buffer.length;
  }

  get activeJobs() {
    return this.jobs.size;
  }

  stopAll() {
    this.shutdown.abort();
    for (const id of [...this.jobs.keys()]) this.stop(id);
  }

  private stop(id: string) {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.jobs.delete(id);
  }

  private plan(job: ProbeJobDto, delayMs: number) {
    const timer = setTimeout(async () => {
      const outcome = await this.run(job, this.shutdown.signal).catch(
        (): CheckOutcome => ({
          status: 'down',
          responseMs: null,
          message: 'Внутренняя ошибка проверки',
        }),
      );
      if (this.shutdown.signal.aborted) return;

      this.buffer.push({
        monitorId: job.monitorId,
        status: outcome.status,
        responseMs: outcome.responseMs,
        message: outcome.message?.slice(0, 300) ?? null,
        checkedAt: new Date().toISOString(),
      });
      if (this.buffer.length > MAX_BUFFERED_RESULTS) this.buffer.shift();

      if (this.timers.get(job.monitorId) === timer) this.plan(job, job.intervalSeconds * 1000);
    }, delayMs);
    this.timers.set(job.monitorId, timer);
  }
}
