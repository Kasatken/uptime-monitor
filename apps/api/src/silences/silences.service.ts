import { Injectable, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { CreateSilenceInput, SilenceDto } from '@vigil/shared';
import { DomainEvent, DomainEvents } from '../events/domain-events.js';
import { SilencesRepository } from './silences.repository.js';

/**
 * "Do not disturb" for maintenance and migrations. Checks and incidents keep
 * going so the history stays honest; only notifications are held back.
 */
@Injectable()
export class SilencesService {
  constructor(
    private readonly silences: SilencesRepository,
    private readonly events: DomainEvents,
  ) {}

  listActive(): Promise<SilenceDto[]> {
    return this.silences.listActive(new Date());
  }

  async create({ monitorId, minutes, reason }: CreateSilenceInput): Promise<SilenceDto> {
    const row = await this.silences.create({
      monitorId,
      reason: reason || null,
      endsAt: new Date(Date.now() + minutes * 60_000),
    });
    this.events.emit(DomainEvent.SilencesChanged, null);
    const created = (await this.listActive()).find((silence) => silence.id === row.id);
    if (!created) throw new Error('Silence disappeared right after creation');
    return created;
  }

  async end(id: string): Promise<void> {
    if (!(await this.silences.remove(id))) throw new NotFoundException('Тишина не найдена');
    this.events.emit(DomainEvent.SilencesChanged, null);
  }

  async endGlobal(): Promise<number> {
    const removed = await this.silences.removeGlobal(new Date());
    if (removed > 0) this.events.emit(DomainEvent.SilencesChanged, null);
    return removed;
  }

  isSilenced(monitorId: string): Promise<boolean> {
    return this.silences.isSilenced(monitorId, new Date());
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanup() {
    await this.silences.deleteEndedBefore(new Date(Date.now() - 86_400_000));
  }
}
