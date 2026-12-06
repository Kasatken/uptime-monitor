import type { ProbeResultInput } from '@vigil/shared';
import { describe, expect, it, vi } from 'vitest';
import type { MonitorRecord, ProbeRecord } from '../database/schema.js';
import { DomainEvent, type DomainEvents } from '../events/domain-events.js';
import type { ProbesRepository } from './probes.repository.js';
import { hashToken, ProbesService } from './probes.service.js';

const probe = { id: 'p1', name: 'Москва', region: 'ru' } as ProbeRecord;
const monitor = {
  id: 'm1',
  name: 'Нода',
  type: 'tcp',
  failureThreshold: 2,
  status: 'up',
} as MonitorRecord;

function setup() {
  const stored = new Map<string, Record<string, unknown>>();
  const repository = {
    eligibleMonitors: async () => [monitor],
    resultsForProbe: async () => [...stored.values()],
    upsertResult: async (row: Record<string, unknown>) =>
      void stored.set(row.monitorId as string, row),
    findByTokenHash: vi.fn(async () => null),
  };
  const emitted: string[] = [];
  const events = { emit: (name: string) => void emitted.push(name) };
  const service = new ProbesService(
    repository as unknown as ProbesRepository,
    events as unknown as DomainEvents,
  );
  return { service, emitted };
}

const result = (
  status: ProbeResultInput['status'],
  minute: number,
  monitorId = 'm1',
): ProbeResultInput => ({
  monitorId,
  status,
  responseMs: status === 'down' ? null : 30,
  message: status === 'down' ? 'Нет ответа за 5000 мс' : null,
  checkedAt: new Date(Date.UTC(2026, 11, 6, 12, minute)).toISOString(),
});

describe('ProbesService.recordResults', () => {
  it('confirms a regional outage only after the failure threshold', async () => {
    const { service, emitted } = setup();
    await service.recordResults(probe, [result('down', 0)]);
    expect(emitted).not.toContain(DomainEvent.RegionChanged);

    await service.recordResults(probe, [result('down', 1)]);
    expect(emitted.filter((e) => e === DomainEvent.RegionChanged)).toHaveLength(1);
  });

  it('reports the recovery once', async () => {
    const { service, emitted } = setup();
    await service.recordResults(probe, [
      result('down', 0),
      result('down', 1),
      result('up', 2),
      result('up', 3),
    ]);
    expect(emitted.filter((e) => e === DomainEvent.RegionChanged)).toHaveLength(2);
    expect(emitted.filter((e) => e === DomainEvent.RegionChecked)).toHaveLength(4);
  });

  it('ignores results for monitors the probe should not check', async () => {
    const { service, emitted } = setup();
    await service.recordResults(probe, [result('down', 0, 'm2')]);
    expect(emitted).toHaveLength(0);
  });
});

describe('probe tokens', () => {
  it('creates a token that is stored only as a hash', async () => {
    const created: Record<string, unknown>[] = [];
    const repository = {
      create: async (values: Record<string, unknown>) => {
        created.push(values);
        return { ...values, id: 'p1', lastSeenAt: null, createdAt: new Date() };
      },
    };
    const service = new ProbesService(
      repository as unknown as ProbesRepository,
      { emit: () => undefined } as unknown as DomainEvents,
    );
    const probeWithToken = await service.create({ name: 'Москва', region: 'ru' });

    expect(probeWithToken.token).toMatch(/^vgp_[\w-]{32}$/);
    expect(created[0]?.tokenHash).toBe(hashToken(probeWithToken.token));
    expect(JSON.stringify(created[0])).not.toContain(probeWithToken.token);
  });
});
