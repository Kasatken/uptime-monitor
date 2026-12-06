import { Injectable } from '@nestjs/common';

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 60 * 1000;

interface RdapEvent {
  eventAction?: string;
  eventDate?: string;
}

export function parseRdapExpiry(body: unknown): Date | null {
  const events = (body as { events?: RdapEvent[] } | null)?.events ?? [];
  const expiration = events.find((event) => event.eventAction === 'expiration')?.eventDate;
  const date = expiration ? new Date(expiration) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/**
 * Domain expiry over RDAP, the JSON successor of WHOIS. rdap.org redirects to the
 * registry that serves the TLD. Not every registry has RDAP (some ccTLDs don't);
 * then the date has to be entered by hand.
 */
@Injectable()
export class DomainExpiryLookup {
  private readonly cache = new Map<string, { expiresAt: Date | null; fetchedAt: number }>();

  async expiryFor(domain: string): Promise<Date | null> {
    const cached = this.cache.get(domain);
    const ttl = cached?.expiresAt ? CACHE_TTL_MS : FAILURE_TTL_MS;
    if (cached && Date.now() - cached.fetchedAt < ttl) return cached.expiresAt;

    const expiresAt = await this.fetchExpiry(domain).catch(() => null);
    this.cache.set(domain, { expiresAt, fetchedAt: Date.now() });
    return expiresAt;
  }

  private async fetchExpiry(domain: string): Promise<Date | null> {
    const response = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      // rdap.org is behind Cloudflare, which rejects Node's default user agent with 403
      headers: { accept: 'application/rdap+json', 'user-agent': 'VigilUptimeMonitor/1.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    return parseRdapExpiry(await response.json());
  }
}
