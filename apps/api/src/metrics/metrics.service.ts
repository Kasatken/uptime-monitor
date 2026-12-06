import { Injectable } from '@nestjs/common';
import { ChecksRepository } from '../checks/checks.repository.js';
import { hoursAgo } from '../common/time.js';
import { IncidentsRepository } from '../incidents/incidents.repository.js';
import { MonitorsRepository } from '../monitors/monitors.repository.js';
import { ProbesRepository } from '../probes/probes.repository.js';
import { type Metric, renderMetrics, type Sample } from './prometheus.js';

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

@Injectable()
export class MetricsService {
  constructor(
    private readonly monitors: MonitorsRepository,
    private readonly checks: ChecksRepository,
    private readonly incidents: IncidentsRepository,
    private readonly probes: ProbesRepository,
  ) {}

  async render(): Promise<string> {
    const monitors = (await this.monitors.findAll()).filter((m) => m.status !== 'paused');
    const ids = monitors.map((m) => m.id);
    const [uptime, regions, open, probes] = await Promise.all([
      this.checks.uptimeSince(ids, hoursAgo(24)),
      this.probes.regionsFor(ids),
      this.incidents.list({ filter: 'open', limit: 1000 }),
      this.probes.list(),
    ]);

    const metric = (name: string, help: string, samples: Sample[]): Metric => ({
      name,
      help,
      samples,
    });
    const labels = (m: (typeof monitors)[number]) => ({ id: m.id, name: m.name, type: m.type });
    const known = monitors.filter((m) => m.status !== 'pending');

    return renderMetrics([
      metric(
        'vigil_monitor_up',
        '1 if the monitor works (degraded included), 0 if it is down',
        known.map((m) => ({ labels: labels(m), value: m.status === 'down' ? 0 : 1 })),
      ),
      metric(
        'vigil_monitor_degraded',
        '1 if the monitor works but has a problem (slow, certificate or deadline soon)',
        known.map((m) => ({ labels: labels(m), value: m.status === 'degraded' ? 1 : 0 })),
      ),
      metric(
        'vigil_monitor_response_ms',
        'Last response time in milliseconds',
        monitors
          .filter((m) => m.lastResponseMs !== null)
          .map((m) => ({ labels: labels(m), value: m.lastResponseMs as number })),
      ),
      metric(
        'vigil_monitor_uptime_24h_ratio',
        'Share of successful checks over the last 24 hours',
        monitors
          .filter((m) => uptime.has(m.id))
          .map((m) => ({ labels: labels(m), value: uptime.get(m.id) as number })),
      ),
      metric(
        'vigil_monitor_cert_expiry_timestamp_seconds',
        'When the TLS certificate expires',
        monitors
          .filter((m) => m.sslExpiresAt)
          .map((m) => ({ labels: labels(m), value: seconds(m.sslExpiresAt as Date) })),
      ),
      metric(
        'vigil_monitor_due_timestamp_seconds',
        'Deadline monitors: the date being watched',
        monitors
          .filter((m) => m.dueAt)
          .map((m) => ({ labels: labels(m), value: seconds(m.dueAt as Date) })),
      ),
      metric(
        'vigil_region_up',
        '0 if a remote probe confirms the monitor is unreachable from its region',
        monitors.flatMap((m) =>
          (regions.get(m.id) ?? []).map((r) => ({
            labels: { ...labels(m), probe: r.probeName, region: r.region },
            value: r.confirmedDown ? 0 : 1,
          })),
        ),
      ),
      metric('vigil_incidents_open', 'Incidents that are not resolved yet', [
        { value: open.length },
      ]),
      metric(
        'vigil_probe_last_seen_timestamp_seconds',
        'When a remote probe last reported',
        probes
          .filter((p) => p.lastSeenAt)
          .map((p) => ({
            labels: { probe: p.name, region: p.region },
            value: seconds(p.lastSeenAt as Date),
          })),
      ),
    ]);
  }
}
