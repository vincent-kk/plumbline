// filid:contract AC-graph-view-refreshing
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createRefreshing,
  type Refreshing,
} from '../lib/model/createRefreshing';
import type { Turning } from '#vscode/tools/page-kit';

describe('the icon of Refresh', () => {
  let looks: (Turning | undefined)[];
  let refreshing: Refreshing;
  beforeEach(() => {
    vi.useFakeTimers();
    looks = [];
    refreshing = createRefreshing((look) => looks.push(look), {
      now: Date.now,
      later: (what, ms) => {
        const timer = setTimeout(what, ms);
        return () => clearTimeout(timer);
      },
    });
    return () => vi.useRealTimers();
  });

  it('turns from the press until all is read', () => {
    refreshing.press(1);
    expect(looks).toEqual(['running']);
    refreshing.hear(1);
    refreshing.read('reading');
    vi.advanceTimersByTime(60_000);
    expect(looks).toEqual(['running']);
    refreshing.read('whole');
    vi.advanceTimersByTime(0);
    expect(looks).toEqual(['running', 'done']);
  });

  it('turns round once however short the reading is', () => {
    refreshing.press(1);
    refreshing.hear(1);
    refreshing.read('whole');
    vi.advanceTimersByTime(1499);
    expect(looks).toEqual(['running']);
    vi.advanceTimersByTime(1);
    expect(looks).toEqual(['running', 'done']);
  });

  it('does not turn when the graph is read by itself', () => {
    refreshing.read('reading');
    refreshing.read('whole');
    refreshing.hear(7);
    vi.advanceTimersByTime(5000);
    expect(looks).toEqual([]);
  });

  it('is not ended by the reading before the press, nor by another answer', () => {
    refreshing.press(2);
    refreshing.read('whole');
    refreshing.hear(1);
    refreshing.read('failed');
    vi.advanceTimersByTime(5000);
    expect(looks).toEqual(['running']);
    refreshing.hear(2);
    refreshing.read('whole');
    vi.advanceTimersByTime(0);
    expect(looks).toEqual(['running', 'done']);
  });

  it('claims nothing when git failed or the press was refused', () => {
    refreshing.press(1);
    refreshing.hear(1);
    refreshing.read('failed');
    vi.advanceTimersByTime(1500);
    refreshing.press(2);
    refreshing.drop(1);
    vi.advanceTimersByTime(1500);
    expect(looks).toEqual(['running', undefined, 'running']);
    refreshing.drop(2);
    vi.advanceTimersByTime(0);
    expect(looks.at(-1)).toBeUndefined();
    expect(looks).toHaveLength(4);
  });

  it('goes on turning for a press during the last turn', () => {
    refreshing.press(1);
    refreshing.hear(1);
    refreshing.read('whole');
    vi.advanceTimersByTime(1000);
    refreshing.press(2);
    vi.advanceTimersByTime(5000);
    expect(looks).toEqual(['running']);
    refreshing.hear(2);
    refreshing.read('whole');
    vi.advanceTimersByTime(0);
    expect(looks).toEqual(['running', 'done']);
  });

  it('ends its turn without a check when a repository was opened meanwhile', () => {
    refreshing.end();
    refreshing.press(1);
    refreshing.end();
    vi.advanceTimersByTime(1499);
    expect(looks).toEqual(['running']);
    refreshing.read('whole');
    refreshing.end();
    vi.advanceTimersByTime(5000);
    expect(looks).toEqual(['running', undefined]);
  });
});
