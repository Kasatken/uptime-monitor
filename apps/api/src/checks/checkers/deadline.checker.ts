import { Injectable } from '@nestjs/common';
import { type Checker, type CheckOutcome, MonitorChecker, type MonitorOf } from './checker.js';
import { daysUntilDue, evaluateDeadline, nextDueDate } from './deadline.js';
import { DomainExpiryLookup } from './domain-expiry.lookup.js';

/** Payments, balances, domains: warns `warnDays` before the date, alerts `alertDays` before. */
@MonitorChecker('deadline')
@Injectable()
export class DeadlineChecker implements Checker<'deadline'> {
  constructor(private readonly domains: DomainExpiryLookup) {}

  async check(monitor: MonitorOf<'deadline'>): Promise<CheckOutcome> {
    const { config } = monitor;
    const now = new Date();

    let due: Date;
    if (config.source === 'domain' && config.domain) {
      const expiresAt = await this.domains.expiryFor(config.domain);
      if (!expiresAt) {
        return {
          status: 'degraded',
          responseMs: null,
          message: `Не удалось узнать срок домена ${config.domain}, укажите дату вручную`,
        };
      }
      due = expiresAt;
    } else {
      due = nextDueDate(config, now);
    }

    return { ...evaluateDeadline(daysUntilDue(due, now), config), dueAt: due };
  }
}
