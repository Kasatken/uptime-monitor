import { z } from 'zod';

export const MONITOR_TYPES = ['http', 'tcp', 'dns', 'heartbeat', 'deadline'] as const;
export type MonitorType = (typeof MONITOR_TYPES)[number];

export const MONITOR_STATUSES = ['pending', 'up', 'degraded', 'down', 'paused'] as const;
export type MonitorStatus = (typeof MONITOR_STATUSES)[number];

export const INTERVAL_PRESETS = [30, 60, 300, 600, 1800, 3600] as const;

const timeoutMs = z
  .number({ error: 'Укажите число' })
  .int()
  .min(1_000, 'Не меньше 1000 мс')
  .max(30_000, 'Не больше 30 000 мс');
const degradedAfterMs = z.number().int().min(50).max(30_000).optional();

const ipAddress = z.union([z.ipv4(), z.ipv6()]);
export const isIpAddress = (value: string) => ipAddress.safeParse(value).success;

export const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

const STATUS_SPEC = /^\s*\d{3}(\s*-\s*\d{3})?(\s*,\s*\d{3}(\s*-\s*\d{3})?)*\s*$/;

export const httpConfigSchema = z.object({
  url: z.url({
    protocol: /^https?$/,
    error: 'Введите полный адрес, начиная с http:// или https://',
  }),
  method: z.enum(['GET', 'HEAD']).default('GET'),
  expectedStatus: z
    .string()
    .regex(STATUS_SPEC, 'Коды или диапазоны через запятую, например 200-299, 301')
    .default('200-299'),
  keyword: z.string().trim().max(200).optional(),
  timeoutMs: timeoutMs.default(10_000),
  degradedAfterMs,
});

export const tcpConfigSchema = z.object({
  host: z.string().trim().min(1, 'Укажите хост').max(253),
  port: z
    .number({ error: 'Укажите порт' })
    .int()
    .min(1, 'Порт от 1 до 65535')
    .max(65_535, 'Порт от 1 до 65535'),
  timeoutMs: timeoutMs.default(5_000),
  degradedAfterMs,
});

export const dnsConfigSchema = z.object({
  hostname: z
    .string()
    .trim()
    .toLowerCase()
    .regex(HOSTNAME, 'Введите домен, например node.example.com'),
  recordType: z.enum(['A', 'AAAA']).default('A'),
  expected: z
    .string()
    .trim()
    .max(500)
    .optional()
    .refine(
      (value) => !value || value.split(',').every((ip) => isIpAddress(ip.trim())),
      'IP-адреса через запятую, например 84.32.188.233',
    ),
  resolver: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isIpAddress(value), 'IP-адрес DNS-сервера, например 1.1.1.1'),
  timeoutMs: timeoutMs.default(5_000),
});

export const DEADLINE_REPEATS = ['none', 'monthly', 'yearly'] as const;

export const deadlineConfigSchema = z
  .object({
    source: z.enum(['date', 'domain']).default('date'),
    date: z.string().optional(),
    repeat: z.enum(DEADLINE_REPEATS).default('none'),
    domain: z.string().trim().toLowerCase().optional(),
    warnDays: z
      .number({ error: 'Укажите число' })
      .int()
      .min(1, 'От 1 до 90')
      .max(90, 'От 1 до 90')
      .default(7),
    alertDays: z
      .number({ error: 'Укажите число' })
      .int()
      .min(0, 'От 0 до 30')
      .max(30, 'От 0 до 30')
      .default(2),
  })
  .superRefine((config, ctx) => {
    if (config.source === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(config.date ?? '')) {
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'Укажите дату' });
    }
    if (config.source === 'domain' && !HOSTNAME.test(config.domain ?? '')) {
      ctx.addIssue({
        code: 'custom',
        path: ['domain'],
        message: 'Введите домен, например example.com',
      });
    }
    if (config.alertDays >= config.warnDays) {
      ctx.addIssue({
        code: 'custom',
        path: ['alertDays'],
        message: 'Тревога должна быть позже предупреждения',
      });
    }
  });

export const heartbeatConfigSchema = z.object({
  graceSeconds: z.number().int().min(0).max(86_400).default(60),
});

export type HttpConfig = z.output<typeof httpConfigSchema>;
export type TcpConfig = z.output<typeof tcpConfigSchema>;
export type HeartbeatConfig = z.output<typeof heartbeatConfigSchema>;
export type DnsConfig = z.output<typeof dnsConfigSchema>;
export type DeadlineConfig = z.output<typeof deadlineConfigSchema>;

export interface MonitorConfigMap {
  http: HttpConfig;
  tcp: TcpConfig;
  dns: DnsConfig;
  heartbeat: HeartbeatConfig;
  deadline: DeadlineConfig;
}
export type MonitorConfig = MonitorConfigMap[MonitorType];

export const monitorConfigSchemas = {
  http: httpConfigSchema,
  tcp: tcpConfigSchema,
  dns: dnsConfigSchema,
  heartbeat: heartbeatConfigSchema,
  deadline: deadlineConfigSchema,
} satisfies Record<MonitorType, z.ZodType>;

/*
 * Fields are declared without defaults on purpose: in zod 4 a `.default()` also fires
 * inside `.partial()`, which would silently reset values on PATCH.
 */
const monitorFields = {
  name: z.string().trim().min(1, 'Введите название').max(80),
  intervalSeconds: z.number().int().min(20, 'Минимальный интервал — 20 секунд').max(86_400),
  failureThreshold: z
    .number({ error: 'Укажите число' })
    .int()
    .min(1, 'От 1 до 10')
    .max(10, 'От 1 до 10'),
  isPublic: z.boolean(),
  publicName: z.string().trim().max(80).nullable(),
};

const createBase = z.object({
  ...monitorFields,
  failureThreshold: monitorFields.failureThreshold.default(2),
  isPublic: monitorFields.isPublic.default(false),
  publicName: monitorFields.publicName.optional(),
});

export const createMonitorSchema = z.discriminatedUnion('type', [
  createBase.extend({ type: z.literal('http'), config: httpConfigSchema }),
  createBase.extend({ type: z.literal('tcp'), config: tcpConfigSchema }),
  createBase.extend({ type: z.literal('dns'), config: dnsConfigSchema }),
  createBase.extend({ type: z.literal('heartbeat'), config: heartbeatConfigSchema }),
  createBase.extend({ type: z.literal('deadline'), config: deadlineConfigSchema }),
]);
export type CreateMonitorInput = z.output<typeof createMonitorSchema>;
export type CreateMonitorFormValues = z.input<typeof createMonitorSchema>;

export const updateMonitorSchema = z
  .object(monitorFields)
  .partial()
  .extend({ config: z.record(z.string(), z.unknown()).optional() });
export type UpdateMonitorInput = z.output<typeof updateMonitorSchema>;

interface MonitorDtoBase {
  id: string;
  name: string;
  intervalSeconds: number;
  failureThreshold: number;
  isPublic: boolean;
  publicName: string | null;
  status: MonitorStatus;
  lastCheckedAt: string | null;
  lastResponseMs: number | null;
  lastMessage: string | null;
  sslExpiresAt: string | null;
  dueAt: string | null;
  heartbeatToken: string | null;
  lastHeartbeatAt: string | null;
  createdAt: string;
}

/** `type` and `config` together, so narrowing on `type` narrows `config` too. */
export type MonitorTarget = {
  [K in MonitorType]: { type: K; config: MonitorConfigMap[K] };
}[MonitorType];

export type MonitorDto = MonitorDtoBase & MonitorTarget;
