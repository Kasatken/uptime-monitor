import { NOTIFY_TIMEOUT_MS } from '../notifier.js';

export interface TelegramMessage {
  chat: { id: number };
  text?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

export class TelegramApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The few Bot API calls Vigil needs, over plain fetch. */
export class TelegramApi {
  constructor(private readonly token: string) {}

  sendMessage(chatId: string, html: string) {
    return this.call('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  }

  /** Long polling: Telegram holds the request open until a message arrives or `timeoutSeconds` passes. */
  getUpdates(offset: number, timeoutSeconds: number, signal: AbortSignal) {
    return this.call<TelegramUpdate[]>(
      'getUpdates',
      { offset, timeout: timeoutSeconds, allowed_updates: ['message'] },
      AbortSignal.any([signal, AbortSignal.timeout((timeoutSeconds + 10) * 1000)]),
    );
  }

  setMyCommands(commands: Array<{ command: string; description: string }>) {
    return this.call('setMyCommands', { commands });
  }

  private async call<T = unknown>(method: string, body: unknown, signal?: AbortSignal): Promise<T> {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      result?: T;
      description?: string;
    } | null;
    if (!response.ok || !payload?.ok) {
      throw new TelegramApiError(
        response.status,
        payload?.description ?? `HTTP ${response.status}`,
      );
    }
    return payload.result as T;
  }
}

export const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
