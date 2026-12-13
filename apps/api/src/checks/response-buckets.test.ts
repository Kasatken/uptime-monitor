import { describe, expect, it } from 'vitest';
import { bucketSecondsFor } from './response-buckets.js';

describe('bucketSecondsFor', () => {
  it.each([
    [1, 60],
    [6, 60],
    [24, 300],
    [168, 1800],
  ])('%i h → %i s', (hours, seconds) => expect(bucketSecondsFor(hours)).toBe(seconds));
});
