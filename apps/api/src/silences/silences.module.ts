import { Module } from '@nestjs/common';
import { SilencesController } from './silences.controller.js';
import { SilencesRepository } from './silences.repository.js';
import { SilencesService } from './silences.service.js';

@Module({
  controllers: [SilencesController],
  providers: [SilencesRepository, SilencesService],
  exports: [SilencesService],
})
export class SilencesModule {}
