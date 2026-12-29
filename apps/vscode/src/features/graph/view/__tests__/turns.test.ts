// filid:contract AC-graph-view-turns
import { describe, expect, it } from 'vitest';
import { createTurns } from '../lib/model/createTurns';

describe('the icon of a button', () => {
  it('turns until the last of its runs has ended', () => {
    const turns = createTurns();
    expect(turns.begin('fetch', 1)).toBe('running');
    // One that was refused, since the first one goes on, never began.
    expect(turns.end('fetch', 2, false)).toBe('running');
    expect(turns.begin('push', 3)).toBe('running');
    expect(turns.end('push', 3, false)).toBeUndefined();
    expect(turns.end('fetch', 1, true)).toBe('done');
    expect(turns.end('fetch', 4, false)).toBeUndefined();
  });

  it('is as before in another repository', () => {
    const turns = createTurns();
    turns.begin('pull', 1);
    turns.clear();
    expect(turns.end('pull', 2, true)).toBe('done');
  });
});
