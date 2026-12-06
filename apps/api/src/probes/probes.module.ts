import { Module } from '@nestjs/common';
import { ProbeAuthGuard } from './probe-auth.guard.js';
import { ProbeAgentController, ProbeApiController, ProbesController } from './probes.controller.js';
import { ProbesRepository } from './probes.repository.js';
import { ProbesService } from './probes.service.js';

@Module({
  controllers: [ProbesController, ProbeApiController, ProbeAgentController],
  providers: [ProbesRepository, ProbesService, ProbeAuthGuard],
  exports: [ProbesRepository],
})
export class ProbesModule {}
