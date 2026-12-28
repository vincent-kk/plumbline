// filid:contract AC-time-words-times
import { describe, expect, it, vi } from 'vitest';
import { datedAge } from '../lib/datedAge';
import { formatAbsoluteDate } from '../lib/formatAbsoluteDate';
import { formatClock } from '../lib/formatClock';
import { formatMoment } from '../lib/formatMoment';
import { formatRelativeTime } from '../lib/formatRelativeTime';
import { formatShortAge } from '../lib/formatShortAge';

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0) / 1000;
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('the words for a time', () => {
  it.each([
    [0, 'just now'],
    [59, 'just now'],
    [-30, 'just now'],
    [MINUTE, '1 minute ago'],
    [59 * MINUTE, '59 minutes ago'],
    [HOUR, '1 hour ago'],
    [23 * HOUR, '23 hours ago'],
    [DAY, 'yesterday'],
    [2 * DAY, '2 days ago'],
    [29 * DAY, '29 days ago'],
    [30 * DAY, '1 month ago'],
    [364 * DAY, '12 months ago'],
    [365 * DAY, '1 year ago'],
    [800 * DAY, '2 years ago'],
  ])('reads %i seconds ago as %s', (age, text) => {
    expect(formatRelativeTime(NOW, NOW - age)).toBe(text);
  });

  it.each([
    [-30, 'now'],
    [59, 'now'],
    [MINUTE, '1m'],
    [23 * HOUR, '23h'],
    [DAY, '1d'],
    [30 * DAY, '1mo'],
    [800 * DAY, '2y'],
  ])('reads %i seconds ago as %s in a narrow list', (age, text) => {
    expect(formatShortAge(NOW, NOW - age)).toBe(text);
  });

  it('name a day, alone and behind the time since', () => {
    const then = Date.UTC(2026, 11, 19, 3) / 1000;
    expect(formatAbsoluteDate(then, 'UTC')).toBe('Dec 19, 2026');
    expect(datedAge(NOW, then, 'UTC')).toEqual({
      age: '3 days ago',
      dated: '3 days ago (Dec 19, 2026)',
    });
  });

  it('name a time of today', () => {
    const then = Date.UTC(2026, 11, 22, 15, 5) / 1000;
    expect(formatClock(then, 'UTC')).toMatch(/^3:05\sPM$/);
  });

  it('name a moment by its day and its time, in one zone after another', () => {
    const then = Date.UTC(2026, 0, 3, 16, 5) / 1000;
    expect(formatMoment(then, 'UTC')).toMatch(/^Jan 3, 2026, 4:05\sPM$/);
    expect(formatMoment(then, 'Asia/Tokyo')).toMatch(/^Jan 4, 2026, 1:05\sAM$/);
    expect(formatMoment(1e18, 'UTC')).toBe('');
  });

  it('make what formats a moment once', () => {
    const made = vi.spyOn(Intl, 'DateTimeFormat');
    const zone = 'Europe/Oslo';
    for (let at = 0; at < 100; at++) {
      formatMoment(at, zone);
    }
    expect(made).toHaveBeenCalledOnce();
    made.mockRestore();
  });
});
