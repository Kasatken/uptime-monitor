import type { ResponseBucketDto } from '@vigil/shared';

/** Neighbouring buckets with failed checks, as [first, last] index pairs. */
export function failureRuns(buckets: ResponseBucketDto[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  buckets.forEach((bucket, i) => {
    if (bucket.failed === 0) return;
    const current = runs.at(-1);
    if (current && current[1] === i - 1) current[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}
