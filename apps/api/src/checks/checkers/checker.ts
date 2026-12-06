import { DiscoveryService } from '@nestjs/core';
import type { CheckOutcome as BaseOutcome } from '@vigil/checks';
import type { MonitorConfigMap, MonitorType } from '@vigil/shared';
import type { MonitorRecord } from '../../database/schema.js';

export type CheckOutcome = BaseOutcome & {
  /** Deadline monitors: the date being watched. undefined = keep the stored value */
  dueAt?: Date | null;
};

export type MonitorOf<T extends MonitorType> = Omit<MonitorRecord, 'type' | 'config'> & {
  type: T;
  config: MonitorConfigMap[T];
};

// Return null when there is nothing to report yet – no check row is written then.
export interface Checker<T extends MonitorType = MonitorType> {
  check(monitor: MonitorOf<T>, signal: AbortSignal): Promise<CheckOutcome | null>;
}

export const MonitorChecker = DiscoveryService.createDecorator<MonitorType>();
