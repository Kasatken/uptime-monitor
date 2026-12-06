import { z } from 'zod';
import { CHECK_STATUSES, type CheckStatus } from './check.js';
import type { MonitorConfigMap } from './monitor.js';

/** Monitor types a remote probe can check; heartbeats and deadlines don't depend on where you look from. */
export const PROBE_CHECK_TYPES = ['http', 'tcp', 'dns'] as const;
export type ProbeCheckType = (typeof PROBE_CHECK_TYPES)[number];

export interface ProbeDto {
  id: string;
  name: string;
  region: string;
  lastSeenAt: string | null;
  createdAt: string;
}

/** Returned once on creation: the token is stored only as a hash. */
export interface CreatedProbeDto extends ProbeDto {
  token: string;
}

export const createProbeSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(60),
  region: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{2}$/, 'Двухбуквенный код страны, например ru'),
});
export type CreateProbeInput = z.output<typeof createProbeSchema>;

export type ProbeJobDto = {
  [K in ProbeCheckType]: {
    monitorId: string;
    type: K;
    config: MonitorConfigMap[K];
    intervalSeconds: number;
  };
}[ProbeCheckType];

export const probeResultSchema = z.object({
  monitorId: z.uuid(),
  status: z.enum(CHECK_STATUSES),
  responseMs: z.number().int().min(0).max(600_000).nullable(),
  message: z.string().max(300).nullable(),
  checkedAt: z.iso.datetime(),
});
export const probeResultsSchema = z.array(probeResultSchema).max(500);
export type ProbeResultInput = z.output<typeof probeResultSchema>;

export interface RegionalStatusDto {
  probeId: string;
  probeName: string;
  region: string;
  status: CheckStatus;
  /** Failed checks in a row; the region counts as down after the monitor's failure threshold. */
  failStreak: number;
  confirmedDown: boolean;
  responseMs: number | null;
  message: string | null;
  checkedAt: string;
}
