import { formatDuration } from '@vigil/shared';
import type { Alert } from './notifier.js';

export function alertTitle(alert: Alert): string {
  switch (alert.kind) {
    case 'down':
      return `🔴 ${alert.monitorName} не работает`;
    case 'recovered':
      return `🟢 ${alert.monitorName} снова работает`;
    case 'warning':
      return `🟡 ${alert.monitorName}: есть проблемы`;
    case 'region-down':
      return `🚫 ${alert.monitorName} недоступен из точки «${alert.region}»`;
    case 'region-recovered':
      return `🟢 ${alert.monitorName} снова доступен из точки «${alert.region}»`;
  }
}

export function alertLines(alert: Alert): string[] {
  const lines = [`Адрес: ${alert.target}`];
  if (alert.kind !== 'recovered' && alert.kind !== 'region-recovered' && alert.cause) {
    lines.push(`Причина: ${alert.cause}`);
  }
  if (alert.kind === 'recovered' && alert.downtimeMs !== undefined) {
    lines.push(`Простой: ${formatDuration(alert.downtimeMs)}`);
  }
  if (alert.kind === 'region-down') {
    lines.push('С основного сервера работает — похоже на блокировку.');
  }
  lines.push(alert.link);
  return lines;
}
