import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  type CreatedProbeDto,
  type CreateProbeInput,
  createProbeSchema,
  type ProbeDto,
  type ProbeJobDto,
  type ProbeResultInput,
  probeResultsSchema,
  type RegionalStatusDto,
} from '@vigil/shared';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AppConfig } from '../config/app-config.js';
import { ProbeAuthGuard, type ProbeRequest } from './probe-auth.guard.js';
import { ProbesRepository } from './probes.repository.js';
import { ProbesService } from './probes.service.js';

const DEFAULT_AGENT_PATH = fileURLToPath(
  new URL('../../../probe/dist/vigil-probe.mjs', import.meta.url),
);

/** Managing probes from the dashboard (session required). */
@Controller()
export class ProbesController {
  constructor(
    private readonly probes: ProbesService,
    private readonly repository: ProbesRepository,
  ) {}

  @Get('probes')
  list(): Promise<ProbeDto[]> {
    return this.probes.list();
  }

  @Post('probes')
  create(
    @Body(new ZodValidationPipe(createProbeSchema)) body: CreateProbeInput,
  ): Promise<CreatedProbeDto> {
    return this.probes.create(body);
  }

  @Delete('probes/:id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.probes.remove(id);
  }

  @Get('monitors/:id/regions')
  async regions(@Param('id', ParseUUIDPipe) id: string): Promise<RegionalStatusDto[]> {
    return (await this.repository.regionsFor([id])).get(id) ?? [];
  }
}

/** What remote probes call, authenticated by their token instead of a session. */
@Public()
@UseGuards(ThrottlerGuard, ProbeAuthGuard)
@Throttle({ default: { limit: 120, ttl: 60_000 } })
@Controller('probe')
export class ProbeApiController {
  constructor(private readonly probes: ProbesService) {}

  @Get('jobs')
  jobs(): Promise<ProbeJobDto[]> {
    return this.probes.jobs();
  }

  @Post('results')
  @HttpCode(204)
  async results(
    @Req() request: ProbeRequest,
    @Body(new ZodValidationPipe(probeResultsSchema)) body: ProbeResultInput[],
  ): Promise<void> {
    await this.probes.recordResults(request.probe, body);
  }
}

/** The agent is open source code with no secrets in it, so downloading it needs no token. */
@Public()
@Controller('probe')
export class ProbeAgentController {
  constructor(private readonly config: AppConfig) {}

  @Get('agent.mjs')
  agent(@Res() res: Response) {
    const path = this.config.probeAgentPath ?? DEFAULT_AGENT_PATH;
    if (!existsSync(path))
      throw new NotFoundException('Агент не собран: npm run build -w @vigil/probe');
    res.type('text/javascript').sendFile(path);
  }
}
