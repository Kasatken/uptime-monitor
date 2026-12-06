import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { ProbeRecord } from '../database/schema.js';
import { ProbesService } from './probes.service.js';

export type ProbeRequest = Request & { probe: ProbeRecord };

@Injectable()
export class ProbeAuthGuard implements CanActivate {
  constructor(private readonly probes: ProbesService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ProbeRequest>();
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
    const probe = token ? await this.probes.authenticate(token) : null;
    if (!probe) throw new UnauthorizedException('Неверный токен точки проверки');
    request.probe = probe;
    return true;
  }
}
