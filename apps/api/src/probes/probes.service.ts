import { createHash, randomBytes } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreatedProbeDto,
  CreateProbeInput,
  ProbeDto,
  ProbeJobDto,
  ProbeResultInput,
} from '@vigil/shared';
import type { ProbeRecord } from '../database/schema.js';
import { DomainEvent, DomainEvents } from '../events/domain-events.js';
import { ProbesRepository, toRegionalStatus } from './probes.repository.js';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const toProbeDto = (probe: ProbeRecord): ProbeDto => ({
  id: probe.id,
  name: probe.name,
  region: probe.region,
  lastSeenAt: probe.lastSeenAt?.toISOString() ?? null,
  createdAt: probe.createdAt.toISOString(),
});

const LAST_SEEN_WRITE_EVERY_MS = 30_000;

@Injectable()
export class ProbesService {
  constructor(
    private readonly probes: ProbesRepository,
    private readonly events: DomainEvents,
  ) {}

  async list(): Promise<ProbeDto[]> {
    return (await this.probes.list()).map(toProbeDto);
  }

  async create(input: CreateProbeInput): Promise<CreatedProbeDto> {
    // The token is shown once; only its hash is stored, like a password
    const token = `vgp_${randomBytes(24).toString('base64url')}`;
    const probe = await this.probes.create({ ...input, tokenHash: hashToken(token) });
    this.events.emit(DomainEvent.ProbesChanged, null);
    return { ...toProbeDto(probe), token };
  }

  async remove(id: string) {
    if (!(await this.probes.remove(id))) throw new NotFoundException('Точка проверки не найдена');
    this.events.emit(DomainEvent.ProbesChanged, null);
  }

  /** The token is 192 random bits, so looking it up by hash leaks nothing useful. */
  async authenticate(token: string): Promise<ProbeRecord | null> {
    const probe = await this.probes.findByTokenHash(hashToken(token));
    if (!probe) return null;
    const now = new Date();
    if (
      !probe.lastSeenAt ||
      now.getTime() - probe.lastSeenAt.getTime() > LAST_SEEN_WRITE_EVERY_MS
    ) {
      await this.probes.touch(probe.id, now);
    }
    return probe;
  }

  async jobs(): Promise<ProbeJobDto[]> {
    const monitors = await this.probes.eligibleMonitors();
    return monitors.map(
      (monitor) =>
        ({
          monitorId: monitor.id,
          type: monitor.type,
          config: monitor.config,
          intervalSeconds: monitor.intervalSeconds,
        }) as ProbeJobDto,
    );
  }

  /**
   * A region counts as down after as many failures in a row as the monitor needs
   * locally, so one lost packet in Moscow doesn't look like a block.
   */
  async recordResults(probe: ProbeRecord, results: ProbeResultInput[]) {
    const monitors = new Map((await this.probes.eligibleMonitors()).map((m) => [m.id, m]));
    const previous = new Map(
      (await this.probes.resultsForProbe(probe.id)).map((r) => [r.monitorId, r]),
    );
    const ordered = [...results].sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));

    for (const result of ordered) {
      const monitor = monitors.get(result.monitorId);
      if (!monitor) continue;

      const before = previous.get(monitor.id);
      const failStreak = result.status === 'down' ? (before?.failStreak ?? 0) + 1 : 0;
      const row = {
        probeId: probe.id,
        monitorId: monitor.id,
        status: result.status,
        responseMs: result.responseMs,
        message: result.message,
        failStreak,
        confirmedDown: failStreak >= monitor.failureThreshold,
        checkedAt: new Date(result.checkedAt),
      };
      await this.probes.upsertResult(row);
      previous.set(monitor.id, row);

      const region = toRegionalStatus(row, probe);
      this.events.emit(DomainEvent.RegionChecked, { monitor, region });
      if ((before?.confirmedDown ?? false) !== row.confirmedDown) {
        this.events.emit(DomainEvent.RegionChanged, { monitor, region });
      }
    }
  }
}
