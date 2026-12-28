// filid:contract AC-commit-details-clock
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStaleClock } from '../lib/createStaleClock';

describe('the clock of a view that shows the wrong commit', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('runs once from the first moment, however often it is started', () => {
    const overdue = vi.fn();
    const clock = createStaleClock(overdue);
    for (let time = 0; time < 5; time += 1) {
      clock.start();
      vi.advanceTimersByTime(29);
    }
    expect([overdue.mock.calls.length, clock.isOverdue()]).toEqual([0, false]);
    vi.advanceTimersByTime(5);
    expect([overdue.mock.calls.length, clock.isOverdue()]).toEqual([1, true]);
    clock.start();
    vi.advanceTimersByTime(1000);
    expect(overdue).toHaveBeenCalledTimes(1);
  });

  it('is stopped by a drawing, and starts anew after it', () => {
    const overdue = vi.fn();
    const clock = createStaleClock(overdue);
    clock.start();
    clock.stop();
    vi.advanceTimersByTime(1000);
    expect([overdue.mock.calls.length, vi.getTimerCount()]).toEqual([0, 0]);
    clock.start();
    vi.advanceTimersByTime(150);
    expect(clock.isOverdue()).toBe(true);
    clock.stop();
    expect(clock.isOverdue()).toBe(false);
  });
});
