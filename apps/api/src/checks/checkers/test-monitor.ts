import type { MonitorConfigMap, MonitorType } from '@vigil/shared';
import type { MonitorOf } from './checker.js';

export function monitorOf<T extends MonitorType>(
  type: T,
  config: MonitorConfigMap[T],
  overrides: Partial<MonitorOf<T>> = {},
): MonitorOf<T> {
  return {
    id: 'test',
    name: 'test',
    type,
    config,
    intervalSeconds: 60,
    failureThreshold: 2,
    isPublic: false,
    publicName: null,
    status: 'up',
    failStreak: 0,
    lastCheckedAt: null,
    lastResponseMs: null,
    lastMessage: null,
    sslExpiresAt: null,
    dueAt: null,
    heartbeatToken: null,
    lastHeartbeatAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}
