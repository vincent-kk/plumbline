// filid:contract AC-blame-view-store-reloaded
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import type { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { file, flush, keyed, setup } from './helpers/storeSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('a file whose text VS Code reads again since it was written', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  /** Shows a file whose blames take a while, and gives when they began since. */
  const shown = async (blameMs = 30, firstMs = blameMs) => {
    const made = setup();
    const { deps, show, record, state } = made;
    const disk = { mark: 0 };
    const starts: number[] = [];
    const ends: number[] = [];
    Object.assign(deps, { readFileMark: async () => `${disk.mark}` });
    Object.assign(deps.engine, {
      blameFile: async (...[, , , signal]: readonly AbortSignal[]) => {
        starts.push(performance.now());
        const ms = disk.mark === 0 ? firstMs : blameMs;
        await new Promise((done) => setTimeout(done, ms));
        if (signal?.aborted !== true) {
          ends.push(performance.now());
        }
        return { ok: true, value: keyed };
      },
    });
    const a = file('a.txt');
    await show(a);
    await pass(5_000);
    starts.length = 0;
    ends.length = 0;
    const from = performance.now();
    const write = async (document: FakeDocument = a) => {
      disk.mark += 1;
      await document.overwrite(`one ${disk.mark}\ntwo\n`);
    };
    return {
      ...{ a, deps, disk, record, state, write },
      ...{ change: made.change, store: made.store, ends },
      /** In milliseconds since it was shown. */
      starts: () => starts.map((at) => Math.round(at - from)),
    };
  };

  it.each([30, 60, 95, 110, 150, 400])(
    'is blamed about once a second while it is written every %i ms and that takes long, and once more after that',
    async (every) => {
      const { a, record, starts, write } = await shown(200);
      for (let at = 0; at < 10_000; at += every) {
        await write();
        await pass(every);
      }
      const during = starts();
      expect(during.length).toBeGreaterThanOrEqual(9);
      expect(during.length).toBeLessThanOrEqual(11);
      during.slice(1).forEach((at, before) => {
        expect(at - (during[before] ?? 0)).toBeGreaterThanOrEqual(1_000);
      });
      await pass(1_200);
      const after = starts().at(-1) ?? 0;
      expect(after).toBeGreaterThan(10_000 - every);
      expect(record(a)?.answer).toBeDefined();
      const all = starts().length;
      await pass(5_000);
      expect(starts()).toHaveLength(all);
    },
  );

  it.each([30, 110, 150])(
    'is blamed more often when that is quick, but rests between: written every %i ms',
    async (every) => {
      const { starts, write } = await shown();
      for (let at = 0; at < 10_000; at += every) {
        await write();
        await pass(every);
      }
      const during = starts();
      expect(during.length).toBeGreaterThanOrEqual(9);
      during.slice(1).forEach((at, before) => {
        expect(at - (during[before] ?? 0)).toBeGreaterThanOrEqual(5 * 30);
      });
    },
  );

  it('has blames that come to their end while it is written, also when its first answer came quickly', async () => {
    const { ends, starts, write } = await shown(200, 1);
    for (let at = 0; at < 10_000; at += 110) {
      await write();
      await pass(110);
    }
    expect(ends.length).toBeGreaterThanOrEqual(9);
    expect(starts().length).toBeLessThanOrEqual(13);
  });

  it('is blamed after each write when that is quick and the writes leave room for it', async () => {
    const { starts, write } = await shown();
    for (let at = 0; at < 1_200; at += 300) {
      await write();
      await pass(300);
    }
    expect(starts()).toEqual([100, 400, 700, 1_000]);
  });

  it('is blamed as soon as ever when its text is that of a new HEAD, also right after another write', async () => {
    const { change, starts, state, write } = await shown(200);
    await write();
    await pass(400);
    state.head = 'c'.repeat(40);
    change({ head: true });
    // VS Code reads the text after it was told of the references.
    await pass(50);
    await write();
    await pass(1_000);
    expect(starts()).toEqual([100, 400, 550]);
  });

  it('waits as long as ever after a change that came while it waited for another reason', async () => {
    const { a, disk, starts, store, write } = await shown();
    await write();
    await pass(60_000);
    void store.refresh(a);
    await pass(10);
    // VS Code does not tell of this one, so the end of the blame finds it.
    disk.mark += 1;
    await pass(100);
    const before = starts().length;
    // It can be a letter as well, and VS Code took up to 48 ms to say so.
    await write();
    await pass(48);
    expect(starts()).toHaveLength(before);
  });

  it('is blamed as soon as before when it is written once, also some seconds after the last time', async () => {
    const { starts, write } = await shown();
    await write();
    await pass(3_000);
    await write();
    await pass(3_000);
    expect(starts()).toEqual([100, 3_100]);
  });

  it('is blamed at once when it is saved or the references change right after that', async () => {
    const { a, change, starts, state, write } = await shown();
    await write();
    await pass(150);
    await a.type('x', [0, 0]);
    await a.save();
    await flush();
    expect(starts()).toEqual([100, 150]);
    await pass(300);
    await write();
    state.head = 'c'.repeat(40);
    change({ head: true });
    await flush();
    expect(starts()).toEqual([100, 150, 450]);
  });

  it('does not take a letter that is typed first for a write', async () => {
    const { a, starts, write } = await shown();
    await write();
    await pass(200);
    // It is told as a change of a clean document, like a write.
    await a.type('x', [0, 0]);
    await pass(500);
    await a.undo();
    await pass(100);
    expect(starts()).toEqual([100, 800]);
  });

  it('is blamed no more once it was closed while it rested', async () => {
    const { a, starts, write } = await shown();
    await write();
    await pass(200);
    await write();
    await a.close();
    await pass(5_000);
    expect(starts()).toEqual([100]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
