import type { RegionalStatusDto } from '@vigil/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config/app-config.js';
import type { MonitorRecord } from '../database/schema.js';
import type { SilencesService } from '../silences/silences.service.js';
import { NotificationsService } from './notifications.service.js';
import type { Alert, Notifier } from './notifier.js';

const monitor = (status: MonitorRecord['status']) =>
  ({
    id: 'm1',
    name: 'Нода',
    status,
    type: 'tcp',
    config: { host: 'node.example.com', port: 443, timeoutMs: 5000 },
  }) as MonitorRecord;

function setup({ silenced = false } = {}) {
  const sent: Alert[] = [];
  const notifier: Notifier = { name: 'test', send: async (alert) => void sent.push(alert) };
  const silences = { isSilenced: vi.fn(async () => silenced) };
  const service = new NotificationsService(
    [notifier],
    { appUrl: 'https://vigil.test' } as AppConfig,
    silences as unknown as SilencesService,
  );
  return { service, sent };
}

const region = (confirmedDown: boolean): RegionalStatusDto => ({
  probeId: 'p1',
  probeName: 'Москва',
  region: 'ru',
  status: confirmedDown ? 'down' : 'up',
  failStreak: confirmedDown ? 2 : 0,
  confirmedDown,
  responseMs: null,
  message: confirmedDown ? 'Нет ответа за 5000 мс' : null,
  checkedAt: '2026-12-06T12:00:00Z',
});

describe('NotificationsService', () => {
  it('warns when a monitor becomes degraded, at most once per cooldown', async () => {
    const { service, sent } = setup();
    const event = {
      monitor: monitor('degraded'),
      previousStatus: 'up' as const,
      cause: 'SSL-сертификат истекает через 5 дн.',
    };
    await service.handleStatusChanged(event);
    await service.handleStatusChanged(event);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind: 'warning',
      cause: 'SSL-сертификат истекает через 5 дн.',
    });
  });

  it('does not warn on down → degraded, which is a recovery', async () => {
    const { service, sent } = setup();
    await service.handleStatusChanged({
      monitor: monitor('degraded'),
      previousStatus: 'down',
      cause: null,
    });
    expect(sent).toHaveLength(0);
  });

  it('reports a regional outage only while the monitor works from home', async () => {
    const { service, sent } = setup();
    await service.handleRegionChanged({ monitor: monitor('up'), region: region(true) });
    await service.handleRegionChanged({ monitor: monitor('down'), region: region(true) });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'region-down', region: 'Москва (RU)' });
  });

  it('stays quiet during a silence', async () => {
    const { service, sent } = setup({ silenced: true });
    await service.handleRegionChanged({ monitor: monitor('up'), region: region(true) });
    expect(sent).toHaveLength(0);
  });
});
