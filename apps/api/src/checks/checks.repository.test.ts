import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, type DatabaseConnection } from '../database/database.js';
import { checks, monitors } from '../database/schema.js';
import { ChecksRepository } from './checks.repository.js';

describe('ChecksRepository.responseBuckets', () => {
  let connection: DatabaseConnection;

  beforeAll(async () => {
    connection = await connectDatabase({ pgliteDir: 'memory://' });
  }, 30_000);
  afterAll(() => connection.close());

  it('groups checks by time and keeps failures out of the median', async () => {
    const { db } = connection;
    const [monitor] = await db
      .insert(monitors)
      .values({
        name: 'API',
        type: 'tcp',
        config: { host: 'example.com', port: 443, timeoutMs: 5_000 },
        intervalSeconds: 60,
      })
      .returning();
    const monitorId = monitor?.id ?? '';

    const check = (time: string, status: 'up' | 'down', responseMs: number | null) => ({
      monitorId,
      status,
      responseMs,
      checkedAt: new Date(`2026-12-13T${time}Z`),
    });
    await db.insert(checks).values([
      check('09:59:00', 'up', 999), // before the requested period
      check('10:00:00', 'up', 100),
      check('10:01:00', 'up', 200),
      check('10:02:00', 'up', 300),
      check('10:03:00', 'down', 9000),
      check('10:05:00', 'down', null),
    ]);

    const buckets = await new ChecksRepository(db).responseBuckets(
      monitorId,
      new Date('2026-12-13T10:00:00Z'),
      300,
    );

    expect(buckets).toEqual([
      {
        from: '2026-12-13T10:00:00.000Z',
        to: '2026-12-13T10:03:00.000Z',
        medianMs: 200,
        p95Ms: 290,
        checks: 4,
        failed: 1,
      },
      {
        from: '2026-12-13T10:05:00.000Z',
        to: '2026-12-13T10:05:00.000Z',
        medianMs: null,
        p95Ms: null,
        checks: 1,
        failed: 1,
      },
    ]);
  });
});
