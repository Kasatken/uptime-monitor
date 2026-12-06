import type { CheckStatus } from '@vigil/shared';

export interface CheckOutcome {
  status: CheckStatus;
  responseMs: number | null;
  statusCode?: number;
  message?: string;
  /** undefined = this check doesn't know about certificates, keep the stored value */
  sslExpiresAt?: Date | null;
}

export const down = (message: string): CheckOutcome => ({
  status: 'down',
  responseMs: null,
  message,
});

export const elapsedMs = (startedAt: number) => Math.round(performance.now() - startedAt);
