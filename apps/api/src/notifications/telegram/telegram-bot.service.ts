import { setTimeout as sleep } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AppConfig } from '../../config/app-config.js';
import { MonitorsRepository } from '../../monitors/monitors.repository.js';
import { SilencesService } from '../../silences/silences.service.js';
import {
  BOT_COMMANDS,
  formatStatusReport,
  formatUntil,
  HELP_TEXT,
  parseCommand,
  parseDuration,
} from './bot-commands.js';
import { TelegramApi, TelegramApiError, type TelegramMessage } from './telegram-api.js';

const POLL_TIMEOUT_SECONDS = 50;

/**
 * Bot commands over long polling, so Vigil needs no public webhook URL and works
 * from a home server behind NAT or Tailscale. Only the configured chat is answered.
 */
@Injectable()
export class TelegramBotService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly stop = new AbortController();

  constructor(
    private readonly config: AppConfig,
    private readonly monitors: MonitorsRepository,
    private readonly silences: SilencesService,
  ) {}

  onApplicationBootstrap() {
    const telegram = this.config.alerts.telegram;
    if (!telegram || !this.config.telegramCommands) return;

    const api = new TelegramApi(telegram.botToken);
    api
      .setMyCommands(BOT_COMMANDS)
      .catch((error) => this.logger.warn(`setMyCommands: ${error.message}`));
    void this.poll(api, telegram.chatId);
    this.logger.log('Telegram bot commands are on');
  }

  onApplicationShutdown() {
    this.stop.abort();
  }

  /** Returns the reply, or null when the message is not for us. */
  async respond(message: TelegramMessage, allowedChatId: string): Promise<string | null> {
    if (String(message.chat.id) !== allowedChatId || !message.text) return null;
    const command = parseCommand(message.text);
    if (!command) return null;

    switch (command.name) {
      case 'status':
        return formatStatusReport(await this.monitors.findAll(), await this.silences.listActive());
      case 'mute': {
        const minutes = parseDuration(command.args[0] ?? '1h');
        if (!minutes) return 'Не понял срок. Примеры: /mute 30m, /mute 2h, /mute 1d';
        const silence = await this.silences.create({
          monitorId: null,
          minutes: Math.min(minutes, 60 * 24 * 14),
          reason: command.args.slice(1).join(' ') || 'Из Telegram',
        });
        return `🔕 Уведомления выключены до ${formatUntil(silence.endsAt)}. Проверки продолжаются.`;
      }
      case 'unmute': {
        const ended = await this.silences.endGlobal();
        return ended > 0 ? '🔔 Уведомления снова включены' : 'Уведомления и так включены';
      }
      default:
        return HELP_TEXT;
    }
  }

  private async poll(api: TelegramApi, chatId: string) {
    let offset = 0;
    while (!this.stop.signal.aborted) {
      try {
        const updates = await api.getUpdates(offset, POLL_TIMEOUT_SECONDS, this.stop.signal);
        for (const update of updates) {
          offset = update.update_id + 1;
          if (!update.message) continue;
          const reply = await this.respond(update.message, chatId).catch((error: Error) => {
            this.logger.error(`Command failed: ${error.message}`);
            return 'Не получилось выполнить команду, подробности в логах сервера';
          });
          if (reply) await api.sendMessage(chatId, reply);
        }
      } catch (error) {
        if (this.stop.signal.aborted) return;
        // 409: a webhook or another process already reads this bot's updates
        if (error instanceof TelegramApiError && error.status === 409) {
          this.logger.warn(
            'Another client reads this bot (webhook or second instance); commands are off',
          );
          return;
        }
        this.logger.warn(`Telegram polling: ${(error as Error).message}`);
        await sleep(5_000, undefined, { signal: this.stop.signal }).catch(() => undefined);
      }
    }
  }
}
