import type { MonitorDto } from './monitor.js';
import type { RegionalStatusDto } from './probe.js';

export const CHECK_STATUSES = ['up', 'degraded', 'down'] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export interface CheckDto {
  id: number;
  monitorId: string;
  status: CheckStatus;
  responseMs: number | null;
  statusCode: number | null;
  message: string | null;
  checkedAt: string;
}

export type CheckPointDto = Pick<CheckDto, 'status' | 'responseMs' | 'checkedAt'>;

/** Checks of a short time span rolled into one chart point. `from` and `to` are its first and last check. */
export interface ResponseBucketDto {
  from: string;
  to: string;
  medianMs: number | null;
  p95Ms: number | null;
  checks: number;
  failed: number;
}

export type MonitorSummaryDto = MonitorDto & {
  uptime24h: number | null;
  recentChecks: CheckPointDto[];
  regions: RegionalStatusDto[];
};

export interface DailyUptimeDto {
  day: string;
  uptime: number | null;
  totalChecks: number;
  avgResponseMs: number | null;
}

export const UPTIME_WINDOWS = ['24h', '7d', '30d', '90d'] as const;
export type UptimeWindow = (typeof UPTIME_WINDOWS)[number];

export interface MonitorStatsDto {
  uptime: Record<UptimeWindow, number | null>;
  avgResponseMs24h: number | null;
  p95ResponseMs24h: number | null;
  days: DailyUptimeDto[];
}
