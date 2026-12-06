import { Module } from '@nestjs/common';
import { ChecksModule } from '../checks/checks.module.js';
import { IncidentsModule } from '../incidents/incidents.module.js';
import { MonitorsModule } from '../monitors/monitors.module.js';
import { ProbesModule } from '../probes/probes.module.js';
import { MetricsController } from './metrics.controller.js';
import { MetricsService } from './metrics.service.js';

@Module({
  imports: [MonitorsModule, ChecksModule, IncidentsModule, ProbesModule],
  controllers: [MetricsController],
  providers: [MetricsService],
})
export class MetricsModule {}
