export type AlertKind = 'down' | 'recovered' | 'warning' | 'region-down' | 'region-recovered';

export interface Alert {
  kind: AlertKind;
  monitorName: string;
  target: string;
  cause: string | null;
  /** recovered */
  downtimeMs?: number;
  /** region-*: probe name and country code, e.g. "Москва (RU)" */
  region?: string;
  link: string;
}

export interface Notifier {
  readonly name: string;
  send(alert: Alert): Promise<void>;
}

export const NOTIFIERS = Symbol('NOTIFIERS');

export const NOTIFY_TIMEOUT_MS = 10_000;
