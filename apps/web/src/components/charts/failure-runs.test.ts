import type { ResponseBucketDto } from '@vigil/shared';
import { describe, expect, it } from 'vitest';
import { failureRuns } from './failure-runs';

const buckets = (failed: number[]): ResponseBucketDto[] =>
  failed.map((count) => ({ from: '', to: '', medianMs: 1, p95Ms: 1, checks: 5, failed: count }));

describe('failureRuns', () => {
  it('joins neighbouring failures into one run', () => {
    expect(failureRuns(buckets([0, 1, 5, 0, 0, 2]))).toEqual([
      [1, 2],
      [5, 5],
    ]);
  });

  it('is empty when nothing failed', () => {
    expect(failureRuns(buckets([0, 0]))).toEqual([]);
  });
});
