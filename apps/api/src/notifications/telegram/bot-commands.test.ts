import { describe, expect, it } from 'vitest';
import type { MonitorRecord } from '../../database/schema.js';
import { formatStatusReport, parseCommand, parseDuration } from './bot-commands.js';

describe('parseCommand', () => {
  it('reads the command, a bot mention and arguments', () => {
    expect(parseCommand('/status')).toEqual({ name: 'status', args: [] });
    expect(parseCommand('/mute@vigil_bot 2h переезд панели')).toEqual({
      name: 'mute',
      args: ['2h', 'переезд', 'панели'],
    });
  });

  it('ignores ordinary messages', () => {
    expect(parseCommand('привет')).toBeNull();
  });
});

describe('parseDuration', () => {
  it.each([
    ['90', 90],
    ['30m', 30],
    ['1h', 60],
    ['2h30m', 150],
    ['1d', 1440],
    ['2ч', 120],
  ])('%s → %i minutes', (input, minutes) => {
    expect(parseDuration(input)).toBe(minutes);
  });

  it('rejects what it cannot read', () => {
    expect(parseDuration('soon')).toBeNull();
    expect(parseDuration('1h foo')).toBeNull();
    expect(parseDuration('0')).toBeNull();
  });
});

describe('formatStatusReport', () => {
  const monitor = (
    name: string,
    status: MonitorRecord['status'],
    lastMessage: string | null = null,
  ) => ({ name, status, lastMessage }) as MonitorRecord;

  it('puts problems first and explains them', () => {
    const text = formatStatusReport(
      [monitor('Сайт', 'up'), monitor('Нода', 'down', 'Соединение отклонено')],
      [],
    );
    expect(text.split('\n')).toEqual([
      '⚠️ <b>Проблемы: 1 из 2</b>',
      '',
      '🔴 Нода — Соединение отклонено',
      '🟢 Сайт',
    ]);
  });

  it('mentions a global silence and escapes HTML', () => {
    const text = formatStatusReport(
      [monitor('A&B <test>', 'up')],
      [
        {
          id: 's',
          monitorId: null,
          monitorName: null,
          endsAt: '2026-12-06T20:00:00Z',
          reason: null,
          createdAt: '2026-12-06T19:00:00Z',
        },
      ],
    );
    expect(text).toContain('A&amp;B &lt;test&gt;');
    expect(text).toContain('🔕 Уведомления выключены до');
  });
});
