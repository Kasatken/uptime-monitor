import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../config/app-config.js';
import type { MonitorsRepository } from '../../monitors/monitors.repository.js';
import type { SilencesService } from '../../silences/silences.service.js';
import { TelegramBotService } from './telegram-bot.service.js';

function setup() {
  const silences = {
    listActive: vi.fn(async () => []),
    create: vi.fn(async () => ({ endsAt: '2026-12-06T21:00:00Z' })),
    endGlobal: vi.fn(async () => 1),
  };
  const monitors = { findAll: vi.fn(async () => []) };
  const bot = new TelegramBotService(
    {} as AppConfig,
    monitors as unknown as MonitorsRepository,
    silences as unknown as SilencesService,
  );
  const message = (text: string, chatId = 42) => ({ chat: { id: chatId }, text });
  return { bot, silences, message };
}

describe('TelegramBotService.respond', () => {
  it('ignores every chat except the configured one', async () => {
    const { bot, silences, message } = setup();
    expect(await bot.respond(message('/mute 1h', 666), '42')).toBeNull();
    expect(silences.create).not.toHaveBeenCalled();
  });

  it('mutes for the given time with a reason', async () => {
    const { bot, silences, message } = setup();
    const reply = await bot.respond(message('/mute 2h переезд'), '42');
    expect(silences.create).toHaveBeenCalledWith({
      monitorId: null,
      minutes: 120,
      reason: 'переезд',
    });
    expect(reply).toContain('🔕 Уведомления выключены до');
  });

  it('defaults /mute to one hour and explains a bad duration', async () => {
    const { bot, silences, message } = setup();
    await bot.respond(message('/mute'), '42');
    expect(silences.create).toHaveBeenCalledWith(expect.objectContaining({ minutes: 60 }));
    expect(await bot.respond(message('/mute скоро'), '42')).toContain('Не понял срок');
  });

  it('unmutes and answers unknown commands with help', async () => {
    const { bot, message } = setup();
    expect(await bot.respond(message('/unmute'), '42')).toBe('🔔 Уведомления снова включены');
    expect(await bot.respond(message('/whatever'), '42')).toContain('/status');
  });
});
