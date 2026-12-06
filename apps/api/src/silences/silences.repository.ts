import { Injectable } from '@nestjs/common';
import type { SilenceDto } from '@vigil/shared';
import { and, asc, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { type Database, InjectDatabase } from '../database/database.js';
import { monitors, silences } from '../database/schema.js';

@Injectable()
export class SilencesRepository {
  constructor(@InjectDatabase() private readonly db: Database) {}

  async listActive(now: Date): Promise<SilenceDto[]> {
    const rows = await this.db
      .select({
        id: silences.id,
        monitorId: silences.monitorId,
        monitorName: monitors.name,
        endsAt: silences.endsAt,
        reason: silences.reason,
        createdAt: silences.createdAt,
      })
      .from(silences)
      .leftJoin(monitors, eq(monitors.id, silences.monitorId))
      .where(gt(silences.endsAt, now))
      .orderBy(asc(silences.endsAt));

    return rows.map((row) => ({
      ...row,
      endsAt: row.endsAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async create(values: typeof silences.$inferInsert) {
    const [row] = await this.db.insert(silences).values(values).returning();
    if (!row) throw new Error('Insert returned no rows');
    return row;
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(silences)
      .where(eq(silences.id, id))
      .returning({ id: silences.id });
    return rows.length > 0;
  }

  async removeGlobal(now: Date): Promise<number> {
    const rows = await this.db
      .delete(silences)
      .where(and(isNull(silences.monitorId), gt(silences.endsAt, now)))
      .returning({ id: silences.id });
    return rows.length;
  }

  /** A monitor is silenced by its own silence or by a global one. */
  async isSilenced(monitorId: string, now: Date): Promise<boolean> {
    const [row] = await this.db
      .select({ id: silences.id })
      .from(silences)
      .where(
        and(
          gt(silences.endsAt, now),
          or(isNull(silences.monitorId), eq(silences.monitorId, monitorId)),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  deleteEndedBefore(date: Date) {
    return this.db.delete(silences).where(lt(silences.endsAt, date));
  }
}
