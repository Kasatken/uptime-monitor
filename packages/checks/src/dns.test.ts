import type { DnsConfig } from '@vigil/shared';
import { describe, expect, it } from 'vitest';
import { type DnsResolve, parseAddressList, runDnsCheck } from './dns.js';

const signal = new AbortController().signal;
const config = (extra: Partial<DnsConfig> = {}): DnsConfig => ({
  hostname: 'node.example.com',
  recordType: 'A',
  timeoutMs: 2000,
  ...extra,
});
const answers =
  (...addresses: string[]): DnsResolve =>
  async () =>
    addresses;
const failsWith =
  (code: string): DnsResolve =>
  async () => {
    throw Object.assign(new Error(code), { code });
  };

describe('runDnsCheck', () => {
  it('is up when the name resolves and no address is expected', async () => {
    const outcome = await runDnsCheck(config(), signal, answers('84.32.188.233'));
    expect(outcome.status).toBe('up');
  });

  it('is up when every answer is an expected address', async () => {
    const outcome = await runDnsCheck(
      config({ expected: '84.32.188.233, 10.0.0.1' }),
      signal,
      answers('84.32.188.233'),
    );
    expect(outcome.status).toBe('up');
  });

  it('is down when the record points somewhere else', async () => {
    const outcome = await runDnsCheck(
      config({ expected: '84.32.188.233' }),
      signal,
      answers('1.2.3.4'),
    );
    expect(outcome).toMatchObject({
      status: 'down',
      message: 'Резолвится в 1.2.3.4, ожидалось 84.32.188.233',
    });
  });

  it('is down when an unexpected address appears next to the right one', async () => {
    const outcome = await runDnsCheck(
      config({ expected: '84.32.188.233' }),
      signal,
      answers('84.32.188.233', '6.6.6.6'),
    );
    expect(outcome.status).toBe('down');
  });

  it('compares IPv6 addresses case-insensitively', async () => {
    const outcome = await runDnsCheck(
      config({ recordType: 'AAAA', expected: '2001:DB8::1' }),
      signal,
      answers('2001:db8::1'),
    );
    expect(outcome.status).toBe('up');
  });

  it('explains resolver errors', async () => {
    expect((await runDnsCheck(config(), signal, failsWith('ENOTFOUND'))).message).toBe(
      'Домен не найден (DNS)',
    );
    expect((await runDnsCheck(config(), signal, failsWith('ETIMEOUT'))).message).toBe(
      'DNS не ответил вовремя',
    );
  });
});

describe('parseAddressList', () => {
  it('splits, trims and drops empty items', () => {
    expect(parseAddressList(' 1.1.1.1, ,8.8.8.8 ')).toEqual(['1.1.1.1', '8.8.8.8']);
    expect(parseAddressList(undefined)).toEqual([]);
  });
});
