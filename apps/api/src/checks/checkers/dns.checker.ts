import { Injectable } from '@nestjs/common';
import { runDnsCheck } from '@vigil/checks';
import { type Checker, type CheckOutcome, MonitorChecker, type MonitorOf } from './checker.js';

@MonitorChecker('dns')
@Injectable()
export class DnsChecker implements Checker<'dns'> {
  check(monitor: MonitorOf<'dns'>, signal: AbortSignal): Promise<CheckOutcome> {
    return runDnsCheck(monitor.config, signal);
  }
}
