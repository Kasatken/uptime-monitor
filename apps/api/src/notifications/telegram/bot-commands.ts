import type { MonitorStatus, SilenceDto } from '@vigil/shared';
import type { MonitorRecord } from '../../database/schema.js';
import { escapeHtml } from './telegram-api.js';

export interface BotCommand {
  name: string;
  args: string[];
}

export const BOT_COMMANDS = [
  { command: 'status', description: 'Состояние всех мониторов' },
  { command: 'mute', description: 'Тишина: /mute 1h [причина]' },
  { command: 'unmute', description: 'Снова присылать уведомления' },
  { command: 'help', description: 'Что умеет бот' },
];

/** "/mute@vigil_bot 2h переезд" → { name: 'mute', args: ['2h', 'переезд'] } */
export function parseCommand(text: string): BotCommand | null {
  const match = /^\/([a-z]+)(?:@\w+)?(?:\s+(.*))?$/is.exec(text.trim());
  if (!match) return null;
  const rest = match[2]?.trim() ?? '';
  return { name: (match[1] as string).toLowerCase(), args: rest ? rest.split(/\s+/) : [] };
}

const UNIT_MINUTES: Record<string, number> = { m: 1, h: 60, d: 1440, м: 1, ч: 60, д: 1440 };

/** "90" (minutes), "30m", "1h", "2h30m", "1d"; Russian letters work too: "2ч". Null if it can't be read. */
export function parseDuration(value: string): number | null {
  const text = value.trim().toLowerCase();
  if (/^\d+$/.test(text)) return Number(text) || null;

  const parts = [...text.matchAll(/(\d+)\s*([mhdмчд])/g)];
  if (parts.length === 0 || parts.map((part) => part[0]).join('') !== text.replace(/\s/g, ''))
    return null;
  const minutes = parts.reduce(
    (sum, [, amount, unit]) => sum + Number(amount) * (UNIT_MINUTES[unit as string] ?? 0),
    0,
  );
  return minutes > 0 ? minutes : null;
}

const STATUS_ICON: Record<MonitorStatus, string> = {
  down: '🔴',
  degraded: '🟡',
  pending: '⚪️',
  up: '🟢',
  paused: '⏸',
};
const STATUS_ORDER: MonitorStatus[] = ['down', 'degraded', 'pending', 'up', 'paused'];

const time = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
export const formatUntil = (date: Date | string) => time.format(new Date(date));

export function formatStatusReport(monitors: MonitorRecord[], silences: SilenceDto[]): string {
  if (monitors.length === 0) return 'Мониторов пока нет. Добавьте их в панели.';

  const problems = monitors.filter((m) => m.status === 'down' || m.status === 'degraded').length;
  const headline =
    problems === 0
      ? '✅ <b>Всё работает</b>'
      : `⚠️ <b>Проблемы: ${problems} из ${monitors.length}</b>`;

  const lines = [...monitors]
    .sort(
      (a, b) =>
        STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
        a.name.localeCompare(b.name),
    )
    .map((monitor) => {
      const problem = monitor.status === 'down' || monitor.status === 'degraded';
      const detail = problem && monitor.lastMessage ? ` — ${escapeHtml(monitor.lastMessage)}` : '';
      return `${STATUS_ICON[monitor.status]} ${escapeHtml(monitor.name)}${detail}`;
    });

  const global = silences.find((silence) => silence.monitorId === null);
  const footer = global ? [`\n🔕 Уведомления выключены до ${formatUntil(global.endsAt)}`] : [];
  return [headline, '', ...lines, ...footer].join('\n');
}

export const HELP_TEXT = [
  '<b>Vigil</b>',
  '/status — состояние всех мониторов',
  '/mute 1h — не присылать уведомления час (можно 30m, 2h30m, 1d и причину: /mute 2h переезд)',
  '/unmute — снова присылать уведомления',
].join('\n');
