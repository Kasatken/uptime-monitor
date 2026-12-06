import { Module } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { MonitorsModule } from '../monitors/monitors.module.js';
import { SilencesModule } from '../silences/silences.module.js';
import { TelegramNotifier } from './channels/telegram.notifier.js';
import { WebhookNotifier } from './channels/webhook.notifier.js';
import { NotificationsService } from './notifications.service.js';
import { NOTIFIERS, type Notifier } from './notifier.js';
import { TelegramBotService } from './telegram/telegram-bot.service.js';

@Module({
  imports: [MonitorsModule, SilencesModule],
  providers: [
    {
      provide: NOTIFIERS,
      inject: [AppConfig],
      useFactory: ({ alerts }: AppConfig): Notifier[] => {
        const notifiers: Notifier[] = [];
        if (alerts.telegram) notifiers.push(new TelegramNotifier(alerts.telegram));
        if (alerts.webhookUrl) notifiers.push(new WebhookNotifier(alerts.webhookUrl));
        return notifiers;
      },
    },
    NotificationsService,
    TelegramBotService,
  ],
})
export class NotificationsModule {}
