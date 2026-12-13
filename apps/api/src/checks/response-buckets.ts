const BUCKET_SECONDS = [60, 120, 300, 600, 900, 1800] as const;
const MAX_BUCKETS = 400;

/** The finest step that still leaves the chart with a readable number of points. */
export function bucketSecondsFor(hours: number): number {
  const fits = (seconds: number) => (hours * 3600) / seconds <= MAX_BUCKETS;
  return BUCKET_SECONDS.find(fits) ?? 1800;
}
