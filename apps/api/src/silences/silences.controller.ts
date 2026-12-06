import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { type CreateSilenceInput, createSilenceSchema, type SilenceDto } from '@vigil/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SilencesService } from './silences.service.js';

@Controller('silences')
export class SilencesController {
  constructor(private readonly silences: SilencesService) {}

  @Get()
  list(): Promise<SilenceDto[]> {
    return this.silences.listActive();
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(createSilenceSchema)) body: CreateSilenceInput,
  ): Promise<SilenceDto> {
    return this.silences.create(body);
  }

  @Delete(':id')
  @HttpCode(204)
  async end(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.silences.end(id);
  }
}
