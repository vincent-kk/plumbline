import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, vi } from 'vitest';
import { gitPath } from '#tools/__tests__/helpers/gitPath';
import type { OpenWatch } from '../../lib/watch/utils/watchFolder';

/** How long the system may take to tell of a write; 17 s were seen on a busy machine. */
const LIMIT = { timeout: 45_000, interval: 10 };
/** How long a write may be behind one that came later; it was less than a second. After that the system has lost it. */
const BEHIND = { timeout: 3_000, interval: 10 };
/** How often a test is made in all. */
const TRIES = 4;

/** For a test that waits for one write after the other, and can begin anew. */
export const HEARING_LIMIT = { timeout: 200_000 };

/**
 * The system told a watch nothing of a write, which says nothing about the product. A test fails with it in the end when other
 * programs write so much that macOS drops the events of every try; run it again alone then.
 */
export class Unheard extends Error {}

/** How many marks were written for all watches, so that none hears that of another one for its own. */
let marks = 0;

/** Hears with a watch of a git folder what the system tells it, before the product judges it. */
export function createHearing(commonDir: string) {
  const names = new Set<string | null>();
  const open: OpenWatch = (folder, options, tell) =>
    fs.watch(folder, options, (event, name) => {
      names.add(name === null ? null : gitPath(name));
      tell(event, name);
    });
  /**
   * Writes a file that stands for nothing that is watched until the system tells of it, so that the watch is open.
   * @param isOver - Tells that nothing will come any more.
   */
  const mark = async (isOver: () => boolean = () => false) => {
    const name = `mark-${(marks += 1)}`;
    await vi.waitFor(() => {
      fs.writeFileSync(path.join(commonDir, name), '');
      expect(names.has(name) || isOver()).toBe(true);
    }, LIMIT);
  };
  return {
    ...{ mark, names, open },
    /**
     * Waits until it heard of these files. It fails with `Unheard` when the system lost one. Windows tells of many writes at once
     * by one event without a name, which can be each of them; the product looks at all files then, and what it told is seen.
     */
    hear: async (...wanted: readonly string[]) => {
      const isHeard = () => wanted.every((one) => names.has(one));
      if (isHeard()) {
        return;
      }
      await mark();
      const isAny = () => names.has(null);
      await vi
        .waitFor(() => expect(isHeard() || isAny()).toBe(true), BEHIND)
        .catch(() => {
          throw new Unheard(`of ${wanted.join()} came ${[...names].join()}`);
        });
    },
  };
}

/**
 * Begins a test anew when the system lost a write: macOS does when much is written, and when the process opens or closes
 * another watch just then. What the product tells wrongly is not tried again.
 * @param cleanUp - Called before each further try.
 */
export const heardBy =
  (cleanUp: () => void) =>
  <Given extends readonly unknown[]>(
    test: (...given: Given) => Promise<void>,
  ) =>
  async (...given: Given) => {
    for (let left = TRIES - 1; ; left -= 1) {
      try {
        return await test(...given);
      } catch (error) {
        if (!(error instanceof Unheard) || left === 0) {
          throw error;
        }
        cleanUp();
      }
    }
  };
