import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  NotFoundException,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator.js';
import { AppConfig } from '../config/app-config.js';
import { MetricsService } from './metrics.service.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Off unless METRICS_TOKEN is set; Prometheus sends it as `bearer_token`. */
@Public()
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly config: AppConfig,
    private readonly metrics: MetricsService,
  ) {}

  @Get()
  async render(
    @Res({ passthrough: true }) res: Response,
    @Headers('authorization') authorization?: string,
  ): Promise<string> {
    const expected = this.config.metricsToken;
    if (!expected) throw new NotFoundException();

    const token = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1] ?? '';
    if (!timingSafeEqual(digest(token), digest(expected))) throw new UnauthorizedException();
    // set only on success: errors stay JSON
    res.type('text/plain; version=0.0.4; charset=utf-8');
    return this.metrics.render();
  }
}
