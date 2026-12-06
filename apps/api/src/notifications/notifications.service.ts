import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AppConfig } from '../config/app-config.js';
import type { MonitorRecord } from '../database/schema.js';
import {
  DomainEvent,
  type IncidentEvent,
  type MonitorStatusChangedEvent,
  type RegionEvent,
} from '../events/domain-events.js';
import { describeTarget } from '../monitors/monitor.mapper.js';
import { SilencesService } from '../silences/silences.service.js';
import { type Alert, NOTIFIERS, type Notifier } from './notifier.js';

// A slow site can flip between "up" and "degraded" every check; one warning per monitor per window is enough.
const WARNING_COOLDOWN_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly lastWarningAt = new Map<string, number>();

  constructor(
    @Inject(NOTIFIERS) private readonly notifiers: Notifier[],
    private readonly config: AppConfig,
    private readonly silences: SilencesService,
  ) {
    const names = notifiers.map((notifier) => notifier.name);
    this.logger.log(
      names.length ? `Alert channels: ${names.join(', ')}` : 'No alert channels configured',
    );
  }

  @OnEvent(DomainEvent.IncidentOpened)
  async handleIncidentOpened({ incident, monitor }: IncidentEvent) {
    await this.notify(monitor, { kind: 'down', cause: incident.cause });
  }

  @OnEvent(DomainEvent.IncidentResolved)
  async handleIncidentResolved({ incident, monitor }: IncidentEvent) {
    // Pausing a monitor also closes its incident – that's not a recovery worth a ping
    if (monitor.status === 'paused') return;
    await this.notify(monitor, {
      kind: 'recovered',
      cause: incident.cause,
      downtimeMs: (incident.resolvedAt ?? new Date()).getTime() - incident.startedAt.getTime(),
    });
  }

  /** SSL about to expire, slow responses, a deadline getting close. */
  @OnEvent(DomainEvent.MonitorStatusChanged)
  async handleStatusChanged({ monitor, previousStatus, cause }: MonitorStatusChangedEvent) {
    // down → degraded is a recovery, already announced by the resolved incident
    if (monitor.status !== 'degraded' || previousStatus === 'down') return;

    const now = Date.now();
    const last = this.lastWarningAt.get(monitor.id);
    if (last !== undefined && now - last < WARNING_COOLDOWN_MS) return;
    this.lastWarningAt.set(monitor.id, now);

    await this.notify(monitor, { kind: 'warning', cause });
  }

  /** Reachable from home but not from a region: the usual sign of an IP block. */
  @OnEvent(DomainEvent.RegionChanged)
  async handleRegionChanged({ monitor, region }: RegionEvent) {
    if (monitor.status === 'paused' || monitor.status === 'down') return;
    const label = `${region.probeName} (${region.region.toUpperCase()})`;
    await this.notify(
      monitor,
      region.confirmedDown
        ? { kind: 'region-down', cause: region.message, region: label }
        : { kind: 'region-recovered', cause: null, region: label },
    );
  }

  private async notify(
    monitor: MonitorRecord,
    alert: Pick<Alert, 'kind' | 'cause'> & Partial<Alert>,
  ) {
    if (await this.silences.isSilenced(monitor.id)) {
      this.logger.log(`Silenced: ${alert.kind} for ${monitor.name}`);
      return;
    }
    await this.dispatch({
      monitorName: monitor.name,
      target: describeTarget(monitor),
      link: `${this.config.appUrl}/admin/monitors/${monitor.id}`,
      ...alert,
    });
  }

  private async dispatch(alert: Alert) {
    const results = await Promise.allSettled(
      this.notifiers.map((notifier) => notifier.send(alert)),
    );
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.warn(`${this.notifiers[index]?.name} alert failed: ${String(result.reason)}`);
      }
    });
  }
}
