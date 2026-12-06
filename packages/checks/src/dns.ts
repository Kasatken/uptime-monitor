import { Resolver } from 'node:dns/promises';
import type { DnsConfig } from '@vigil/shared';
import { describeNetworkError } from './network-errors.js';
import { type CheckOutcome, down, elapsedMs } from './outcome.js';

export type DnsResolve = (
  hostname: string,
  recordType: DnsConfig['recordType'],
  options: { resolver?: string; timeoutMs: number; signal: AbortSignal },
) => Promise<string[]>;

const systemResolve: DnsResolve = async (hostname, recordType, { resolver, timeoutMs, signal }) => {
  const dns = new Resolver({ timeout: timeoutMs, tries: 1 });
  if (resolver) dns.setServers([resolver]);
  const cancel = () => dns.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    return recordType === 'AAAA' ? await dns.resolve6(hostname) : await dns.resolve4(hostname);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
};

export const parseAddressList = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);

/**
 * Resolves the name and, when expected addresses are set, requires every answer to be one of
 * them: a record that quietly moved to another IP is exactly what this monitor should catch.
 */
export async function runDnsCheck(
  config: DnsConfig,
  signal: AbortSignal,
  resolve: DnsResolve = systemResolve,
): Promise<CheckOutcome> {
  const startedAt = performance.now();
  let addresses: string[];
  try {
    addresses = await resolve(config.hostname, config.recordType, {
      resolver: config.resolver || undefined,
      timeoutMs: config.timeoutMs,
      signal,
    });
  } catch (error) {
    return down(describeNetworkError(error, config.timeoutMs));
  }

  const responseMs = elapsedMs(startedAt);
  const answers = addresses.map((address) => address.toLowerCase());
  const expected = parseAddressList(config.expected);

  if (answers.length === 0) {
    return { status: 'down', responseMs, message: `У домена нет записей ${config.recordType}` };
  }
  if (expected.length > 0 && answers.some((address) => !expected.includes(address))) {
    return {
      status: 'down',
      responseMs,
      message: `Резолвится в ${answers.join(', ')}, ожидалось ${expected.join(', ')}`,
    };
  }
  return { status: 'up', responseMs };
}
