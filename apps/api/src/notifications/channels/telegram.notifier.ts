import { alertLines, alertTitle } from '../alert-text.js';
import type { Alert, Notifier } from '../notifier.js';
import { escapeHtml, TelegramApi } from '../telegram/telegram-api.js';

export class TelegramNotifier implements Notifier {
  readonly name = 'telegram';
  private readonly api: TelegramApi;

  constructor(private readonly options: { botToken: string; chatId: string }) {
    this.api = new TelegramApi(options.botToken);
  }

  async send(alert: Alert): Promise<void> {
    const text = [
      `<b>${escapeHtml(alertTitle(alert))}</b>`,
      ...alertLines(alert).map(escapeHtml),
    ].join('\n');
    await this.api.sendMessage(this.options.chatId, text);
  }
}
