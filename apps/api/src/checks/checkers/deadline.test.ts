import { describe, expect, it } from 'vitest';
import { daysUntilDue, evaluateDeadline, nextDueDate } from './deadline.js';
import { parseRdapExpiry } from './domain-expiry.lookup.js';

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const day = (date: Date) => date.toISOString().slice(0, 10);

describe('nextDueDate', () => {
  it('keeps a one-off date as is, even in the past', () => {
    expect(day(nextDueDate({ date: '2026-12-25', repeat: 'none' }, at('2026-12-06')))).toBe(
      '2026-12-25',
    );
    expect(day(nextDueDate({ date: '2026-11-01', repeat: 'none' }, at('2026-12-06')))).toBe(
      '2026-11-01',
    );
  });

  it('rolls a monthly date forward to this or next month', () => {
    expect(day(nextDueDate({ date: '2026-01-10', repeat: 'monthly' }, at('2026-12-06')))).toBe(
      '2026-12-10',
    );
    expect(day(nextDueDate({ date: '2026-01-05', repeat: 'monthly' }, at('2026-12-06')))).toBe(
      '2027-01-05',
    );
  });

  it('clamps the 31st to the end of shorter months', () => {
    expect(day(nextDueDate({ date: '2026-01-31', repeat: 'monthly' }, at('2026-02-10')))).toBe(
      '2026-02-28',
    );
  });

  it('rolls a yearly date and handles 29 February', () => {
    expect(day(nextDueDate({ date: '2024-02-29', repeat: 'yearly' }, at('2026-12-06')))).toBe(
      '2027-02-28',
    );
  });
});

describe('evaluateDeadline', () => {
  const limits = { warnDays: 7, alertDays: 2 };

  it('warns first and alerts close to the date', () => {
    expect(evaluateDeadline(10, limits)).toMatchObject({
      status: 'up',
      message: 'Осталось 10 дн.',
    });
    expect(evaluateDeadline(7, limits).status).toBe('degraded');
    expect(evaluateDeadline(2, limits).status).toBe('down');
    expect(evaluateDeadline(0, limits)).toMatchObject({ status: 'down', message: 'Срок сегодня' });
    expect(evaluateDeadline(-3, limits).message).toBe('Срок прошёл 3 дн. назад');
  });

  it('counts calendar days, not 24-hour periods', () => {
    expect(daysUntilDue(at('2026-12-25'), new Date('2026-12-06T23:59:00Z'))).toBe(19);
  });
});

describe('parseRdapExpiry', () => {
  it('reads the expiration event', () => {
    const body = {
      events: [
        { eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' },
        { eventAction: 'expiration', eventDate: '2027-03-15T10:00:00Z' },
      ],
    };
    expect(parseRdapExpiry(body)?.toISOString()).toBe('2027-03-15T10:00:00.000Z');
  });

  it('returns null for answers without a usable date', () => {
    expect(parseRdapExpiry({ events: [] })).toBeNull();
    expect(
      parseRdapExpiry({ events: [{ eventAction: 'expiration', eventDate: 'garbage' }] }),
    ).toBeNull();
    expect(parseRdapExpiry(null)).toBeNull();
  });
});
