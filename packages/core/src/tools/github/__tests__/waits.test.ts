// filid:contract AC-github-waits
import { describe, expect, it } from 'vitest';
import { limitSeconds } from '../lib/limits/limitSeconds';
import { waitFor, waitLeft } from '../lib/limits/wait';

const NOW = 1_800_000_000;
const HOUR = 3600;

describe('a wait for a server', () => {
  it.each([
    [{ retryAfter: 90 }, 90],
    [{ resetAt: NOW + 600 }, 600],
    [{ resetAt: NOW - 5 }, -5],
    [{ retryAfter: 1_000_000 }, HOUR],
    [{ resetAt: NOW * 2 }, HOUR],
    [{ retryAfter: 1, resetAt: NOW + 600 }, 1],
    [{}, undefined],
  ])('for %j is %s seconds', (said, seconds) => {
    expect(limitSeconds(said, NOW)).toBe(seconds);
  });

  it('ends at its time, and never later than its length from now', () => {
    const wait = waitFor(600, NOW);
    expect(waitLeft(undefined, NOW)).toBeUndefined();
    expect(waitLeft(wait, NOW)).toBe(wait);
    expect(waitLeft(wait, NOW + 599)).toBe(wait);
    expect(waitLeft(wait, NOW + 600)).toBeUndefined();
    // The clock was set back by a month.
    const before = NOW - 30 * 24 * HOUR;
    expect(waitLeft(wait, before)).toEqual(waitFor(600, before));
    const endless = waitFor(Infinity, NOW);
    expect(waitLeft(endless, before)).toBe(endless);
  });
});
