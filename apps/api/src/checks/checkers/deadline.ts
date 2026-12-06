import type { DeadlineConfig } from '@vigil/shared';
import type { CheckOutcome } from './checker.js';

const DAY_MS = 86_400_000;

const utcMidnight = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** A day of month that doesn't exist (31 in April, 29 Feb) falls back to the last day of that month. */
const clampedDate = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, Math.min(day, daysInMonth(year, month))));

/**
 * The next due date for a manually entered deadline. Repeating deadlines roll forward
 * to the first occurrence that is today or later, so a monthly bill never "expires".
 */
export function nextDueDate(config: Pick<DeadlineConfig, 'date' | 'repeat'>, now: Date): Date {
  const [year, month, day] = (config.date ?? '').split('-').map(Number) as [number, number, number];
  let due = clampedDate(year, month - 1, day);
  const today = utcMidnight(now);

  if (config.repeat === 'monthly') {
    let offset = 0;
    while (due.getTime() < today) {
      offset++;
      due = clampedDate(year, month - 1 + offset, day);
    }
  }
  if (config.repeat === 'yearly') {
    let next = year;
    while (due.getTime() < today) due = clampedDate(++next, month - 1, day);
  }
  return due;
}

export const daysUntilDue = (due: Date, now: Date) =>
  Math.round((utcMidnight(due) - utcMidnight(now)) / DAY_MS);

export function evaluateDeadline(
  daysLeft: number,
  { warnDays, alertDays }: Pick<DeadlineConfig, 'warnDays' | 'alertDays'>,
): CheckOutcome {
  const message =
    daysLeft < 0
      ? `Срок прошёл ${-daysLeft} дн. назад`
      : daysLeft === 0
        ? 'Срок сегодня'
        : `Осталось ${daysLeft} дн.`;

  if (daysLeft <= alertDays) return { status: 'down', responseMs: null, message };
  if (daysLeft <= warnDays) return { status: 'degraded', responseMs: null, message };
  return { status: 'up', responseMs: null, message };
}
