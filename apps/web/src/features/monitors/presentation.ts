import type { MonitorDto, MonitorType } from '@vigil/shared';
import { CalendarClock, Globe, HeartPulse, type LucideIcon, Server, Signpost } from 'lucide-react';
import { formatMs, formatUptime } from '../../lib/format';

export const TYPE_META: Record<
  MonitorType,
  { label: string; Icon: LucideIcon; description: string; fill: string }
> = {
  http: {
    label: 'Сайт или API',
    Icon: Globe,
    description: 'Проверяет код ответа, текст на странице и срок SSL-сертификата.',
    fill: 'bg-lavender',
  },
  tcp: {
    label: 'TCP-порт',
    Icon: Server,
    description: 'Любой порт на сервере: SSH, база данных, почта, игровой сервер.',
    fill: 'bg-mint',
  },
  dns: {
    label: 'DNS',
    Icon: Signpost,
    description: 'Домен резолвится, и именно в тот IP, который нужен.',
    fill: 'bg-sky',
  },
  heartbeat: {
    label: 'Cron-задача',
    Icon: HeartPulse,
    description: 'Ваш скрипт сам присылает сигнал. Пропал сигнал — придёт тревога.',
    fill: 'bg-pink',
  },
  deadline: {
    label: 'Срок',
    Icon: CalendarClock,
    description: 'Оплата, баланс, домен: предупредит заранее и поднимет тревогу перед датой.',
    fill: 'bg-peach',
  },
};

const REPEAT_LABEL = { none: '', monthly: ', каждый месяц', yearly: ', каждый год' } as const;

export function describeTarget(monitor: MonitorDto): string {
  switch (monitor.type) {
    case 'http':
      return monitor.config.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    case 'tcp':
      return `${monitor.config.host}:${monitor.config.port}`;
    case 'dns':
      return monitor.config.expected
        ? `${monitor.config.hostname} → ${monitor.config.expected}`
        : `${monitor.config.hostname} (${monitor.config.recordType})`;
    case 'heartbeat':
      return 'Ждёт сигнал';
    case 'deadline':
      return monitor.config.source === 'domain'
        ? `Домен ${monitor.config.domain}`
        : `${monitor.config.date}${REPEAT_LABEL[monitor.config.repeat]}`;
  }
}

/** Calendar days from today to the date (negative once it has passed). */
export function daysUntil(iso: string, now = Date.now()): number {
  const day = (ms: number) => {
    const date = new Date(ms);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  };
  return Math.round((day(new Date(iso).getTime()) - day(now)) / 86_400_000);
}

export const heartbeatUrl = (token: string) => `${window.location.origin}/api/heartbeat/${token}`;

const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });

/** The one number a card shows in large type, with its caption. */
export function primaryFigure(
  monitor: MonitorDto & { uptime24h?: number | null },
  now = Date.now(),
): { value: string; caption: string } {
  switch (monitor.type) {
    case 'heartbeat':
      return {
        value: monitor.uptime24h != null ? formatUptime(monitor.uptime24h) : '—',
        caption: 'аптайм за 24 ч',
      };
    case 'deadline': {
      if (!monitor.dueAt) return { value: '—', caption: 'срок ещё не известен' };
      const days = daysUntil(monitor.dueAt, now);
      return {
        value: days === 0 ? 'Сегодня' : days < 0 ? 'Прошёл' : `${days} дн.`,
        caption: `срок ${dayFormat.format(new Date(monitor.dueAt))}`,
      };
    }
    default:
      return { value: formatMs(monitor.lastResponseMs), caption: 'последний ответ' };
  }
}

/** Shared by a dashboard card and the monitor page header, so one morphs into the other. */
export const monitorTransitionName = (id: string) => `monitor-${id}`;

/** Types that have a response time, a sparkline and can be checked from other regions. */
export const isNetworkCheck = (type: MonitorType) =>
  type === 'http' || type === 'tcp' || type === 'dns';
