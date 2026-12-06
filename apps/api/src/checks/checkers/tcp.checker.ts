import { Injectable } from '@nestjs/common';
import { runTcpCheck } from '@vigil/checks';
import { type Checker, type CheckOutcome, MonitorChecker, type MonitorOf } from './checker.js';

@MonitorChecker('tcp')
@Injectable()
export class TcpChecker implements Checker<'tcp'> {
  check(monitor: MonitorOf<'tcp'>, signal: AbortSignal): Promise<CheckOutcome> {
    return runTcpCheck(monitor.config, signal);
  }
}
