import { Injectable } from '@nestjs/common';
import { runHttpCheck } from '@vigil/checks';
import { type Checker, type CheckOutcome, MonitorChecker, type MonitorOf } from './checker.js';
import { TlsCertificateProbe } from './tls-certificate.probe.js';

@MonitorChecker('http')
@Injectable()
export class HttpChecker implements Checker<'http'> {
  constructor(private readonly certificates: TlsCertificateProbe) {}

  check(monitor: MonitorOf<'http'>, signal: AbortSignal): Promise<CheckOutcome> {
    return runHttpCheck(monitor.config, signal, {
      certificateExpiry: (url) => this.certificates.expiryFor(url),
    });
  }
}
