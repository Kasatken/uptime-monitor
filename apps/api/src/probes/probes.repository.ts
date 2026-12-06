import { Injectable } from '@nestjs/common';
import { PROBE_CHECK_TYPES, type RegionalStatusDto } from '@vigil/shared';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { type Database, InjectDatabase } from '../database/database.js';
import {
  type MonitorRecord,
  monitors,
  type ProbeRecord,
  probeResults,
  probes,
} from '../database/schema.js';

type NewProbeResult = typeof probeResults.$inferInsert;

@Injectable()
export class ProbesRepository {
  constructor(@InjectDatabase() private readonly db: Database) {}

  list(): Promise<ProbeRecord[]> {
    return this.db.select().from(probes).orderBy(asc(probes.createdAt));
  }

  async create(values: typeof probes.$inferInsert): Promise<ProbeRecord> {
    const [row] = await this.db.insert(probes).values(values).returning();
    if (!row) throw new Error('Insert returned no rows');
    return row;
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.db.delete(probes).where(eq(probes.id, id)).returning({ id: probes.id });
    return rows.length > 0;
  }

  async findByTokenHash(tokenHash: string): Promise<ProbeRecord | null> {
    const [row] = await this.db.select().from(probes).where(eq(probes.tokenHash, tokenHash));
    return row ?? null;
  }

  async touch(id: string, at: Date) {
    await this.db.update(probes).set({ lastSeenAt: at }).where(eq(probes.id, id));
  }

  /** Monitors a probe should check: network checks only, not paused. */
  eligibleMonitors(): Promise<MonitorRecord[]> {
    return this.db
      .select()
      .from(monitors)
      .where(and(inArray(monitors.type, [...PROBE_CHECK_TYPES]), ne(monitors.status, 'paused')));
  }

  resultsForProbe(probeId: string) {
    return this.db.select().from(probeResults).where(eq(probeResults.probeId, probeId));
  }

  async upsertResult(values: NewProbeResult) {
    await this.db
      .insert(probeResults)
      .values(values)
      .onConflictDoUpdate({
        target: [probeResults.probeId, probeResults.monitorId],
        set: {
          status: values.status,
          responseMs: values.responseMs,
          message: values.message,
          failStreak: values.failStreak,
          confirmedDown: values.confirmedDown,
          checkedAt: values.checkedAt,
        },
      });
  }

  async regionsFor(monitorIds: string[]): Promise<Map<string, RegionalStatusDto[]>> {
    const result = new Map<string, RegionalStatusDto[]>();
    if (monitorIds.length === 0) return result;

    const rows = await this.db
      .select({ result: probeResults, probe: probes })
      .from(probeResults)
      .innerJoin(probes, eq(probes.id, probeResults.probeId))
      .where(inArray(probeResults.monitorId, monitorIds))
      .orderBy(asc(probes.name));

    for (const { result: row, probe } of rows) {
      const list = result.get(row.monitorId) ?? [];
      list.push(toRegionalStatus(row, probe));
      result.set(row.monitorId, list);
    }
    return result;
  }
}

export function toRegionalStatus(
  row: typeof probeResults.$inferSelect,
  probe: Pick<ProbeRecord, 'id' | 'name' | 'region'>,
): RegionalStatusDto {
  return {
    probeId: probe.id,
    probeName: probe.name,
    region: probe.region,
    status: row.status,
    failStreak: row.failStreak,
    confirmedDown: row.confirmedDown,
    responseMs: row.responseMs,
    message: row.message,
    checkedAt: row.checkedAt.toISOString(),
  };
}
