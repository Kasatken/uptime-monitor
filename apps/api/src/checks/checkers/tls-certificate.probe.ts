import { Injectable } from '@nestjs/common';
import { readCertificateExpiry } from '@vigil/checks';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

// Certificates change rarely: one TLS handshake every few hours instead of one per check.
@Injectable()
export class TlsCertificateProbe {
  private readonly cache = new Map<string, { expiresAt: Date | null; fetchedAt: number }>();

  async expiryFor(rawUrl: string): Promise<Date | null> {
    const url = new URL(rawUrl);
    const port = Number(url.port) || 443;
    const key = `${url.hostname}:${port}`;

    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.expiresAt;

    const expiresAt = await readCertificateExpiry(url.hostname, port).catch(() => null);
    this.cache.set(key, { expiresAt, fetchedAt: Date.now() });
    return expiresAt;
  }
}
