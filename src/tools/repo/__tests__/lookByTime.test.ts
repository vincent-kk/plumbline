// filid:contract AC-repo-look-by-time
import { stat } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gateFixture, NONE } from './helpers/gateFixture';

describe('a look without an event', () => {
  let made: ReturnType<typeof gateFixture>;
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  beforeEach(() => {
    vi.useFakeTimers();
    made = gateFixture();
  });
  afterEach(() => {
    made.dispose();
    vi.useRealTimers();
  });
  /** A window in front, whose look back after the opening is over; no event ever comes. */
  const listening = async (...names: readonly string[]) => {
    made.gate.setInFront(true);
    const watching = names.map((name) => made.listen(name));
    await pass(3_100);
    made.looks.length = 0;
    return watching;
  };

  it('tells of a change within three seconds and a bit, every time', async () => {
    const { heard, write } = made;
    await listening('r');
    for (const refs of ['2', '3', '4']) {
      write('r', { refs });
      await pass(3_100);
      expect(heard.splice(0)).toEqual([['r', { ...NONE, refs: true }]]);
    }
  });

  it('comes every three seconds, of each repository, and tells nothing when nothing is another one', async () => {
    const { heard, looks } = made;
    await listening('r', 'r/worktrees/w', 'other');
    await pass(30_500);
    for (const name of ['r', 'r/worktrees/w', 'other']) {
      const count = looks.flat().filter((one) => one === name).length;
      expect(count, name).toBeGreaterThanOrEqual(9);
      expect(count, name).toBeLessThanOrEqual(11);
    }
    expect(heard).toEqual([]);
  });

  it('is put off by a look that an event asked for, and not by one at the index alone', async () => {
    const { event, folderOf, looks } = made;
    await listening('r');
    for (let count = 0; count < 5; count += 1) {
      await pass(1_000);
      event('r', 'HEAD');
    }
    await pass(100);
    // Only those that were asked for.
    expect(looks).toHaveLength(5);
    looks.length = 0;
    for (let count = 0; count < 7; count += 1) {
      await pass(900);
      event('r', 'index');
      await pass(100);
      // The index is read from the disk, for which this clock does not wait.
      for (let turn = 0; turn < 5; turn += 1) {
        await stat(folderOf('r'));
      }
    }
    expect(looks.length).toBeGreaterThanOrEqual(2);
  });

  it('takes no more than a fiftieth of the time', async () => {
    const { gate, looks, slow } = made;
    await listening('r');
    slow.ms = 200;
    await pass(3_100);
    looks.length = 0;
    // Each takes 200 ms, and there is none in the ten seconds after it.
    await pass(100_000);
    expect(looks.length).toBeLessThanOrEqual(10);
    expect(looks.length).toBeGreaterThanOrEqual(9);
    looks.length = 0;
    // To come to the front again and again makes no more of them.
    for (let count = 0; count < 50; count += 1) {
      gate.setInFront(false);
      await pass(1_000);
      gate.setInFront(true);
      await pass(1_000);
    }
    expect(looks.length).toBeLessThanOrEqual(10);
    expect(looks.length).toBeGreaterThanOrEqual(8);
  });

  it('comes again within a minute after one that hung, as when the machine slept meanwhile', async () => {
    const { heard, slow, write } = made;
    await listening('r');
    slow.ms = 60 * 60 * 1000;
    await pass(3_100 + slow.ms);
    slow.ms = 0;
    write('r', { head: '2' });
    await pass(61_000);
    expect(heard).toEqual([['r', { ...NONE, head: true }]]);
  });

  it('rests while the window is behind, and comes at once when that is in front, once for all who listen', async () => {
    const { gate, heard, listen, looks, write } = made;
    await listening('r', 'r');
    gate.setInFront(false);
    await pass(60_000);
    expect(looks).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    write('r', { head: '2' });
    gate.setInFront(true);
    // As when VS Code says so twice.
    gate.setInFront(true);
    await pass(100);
    expect(looks).toEqual([['r']]);
    expect(heard.splice(0)).toHaveLength(2);
    // VS Code tells of other things about the window as well.
    await pass(500);
    gate.setInFront(true);
    await pass(500);
    expect(looks).toHaveLength(1);
    // Also when the user was away for a moment only.
    gate.setInFront(false);
    write('r', { head: '3' });
    gate.setInFront(true);
    await pass(100);
    expect(heard.splice(0)).toHaveLength(2);
    // One that is opened behind the front has its first look, and no more after the one that follows an opening.
    gate.setInFront(false);
    listen('other');
    await pass(4_000);
    looks.length = 0;
    await pass(60_000);
    expect(looks).toEqual([]);
  });

  it('is not made while an operation runs, and goes on after it', async () => {
    const { heard, hold, looks, write } = made;
    await listening('r');
    const release = hold('r');
    write('r', { refs: '2' });
    await pass(60_000);
    expect([looks, heard]).toEqual([[], []]);
    await release(false);
    expect(heard.splice(0)).toHaveLength(1);
    write('r', { refs: '3' });
    await pass(3_100);
    expect(heard).toHaveLength(1);
  });

  it('is made for nobody when no one listens or the gate is closed', async () => {
    const { gate, listen, looks } = made;
    const [one] = await listening('r');
    one?.dispose();
    await pass(29_000);
    // The watch itself is still open.
    expect(vi.getTimerCount()).toBe(1);
    expect(looks).toEqual([]);
    listen('r');
    await pass(3_500);
    expect(looks.length).toBeGreaterThan(1);
    gate.dispose();
    looks.length = 0;
    gate.setInFront(false);
    gate.setInFront(true);
    expect(vi.getTimerCount()).toBe(0);
    await pass(60_000);
    expect(looks).toEqual([]);
  });

  it('leaves no timer when the gate is closed while it runs', async () => {
    const { gate, looks, slow } = made;
    await listening('r');
    slow.ms = 200;
    await pass(3_100);
    expect(looks).toHaveLength(1);
    gate.dispose();
    await pass(500);
    expect(vi.getTimerCount()).toBe(0);
  });
});
