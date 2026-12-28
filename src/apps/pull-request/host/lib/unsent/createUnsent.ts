import type {
  Unsent,
  UnsentFiles,
  UnsentOperation,
  UnsentOwner,
} from '../../types/unsent';
import { KEPT } from '../../constants/kept';
import { keepLast } from '../keepLast';
import { foldUnsent, NOTHING_UNSENT } from './foldUnsent';
import { isSettled } from './isSettled';
import { nothingWaits } from './nothingWaits';
import { readOperation } from './readOperation';

/** The work of the user that GitHub has not got yet. */
export interface UnsentWork {
  /** What waits by what this window knows; nothing before it was read. */
  of(owner: UnsentOwner): Unsent;
  /** Reads it again, since another window can have added something. It fails only with the disk. */
  read(owner: UnsentOwner): Promise<Unsent>;
  /** Reads it again as `read` does, and tells how many lines the file had. */
  readCounted(
    owner: UnsentOwner,
  ): Promise<{ readonly unsent: Unsent; readonly lines: number }>;
  /**
   * The operations that stand in the file after its first `lines`, in their order, this window's own among them. It changes
   * nothing of what is known, and gives nothing of a file that has no more lines than that.
   */
  cameSince(
    owner: UnsentOwner,
    lines: number,
  ): Promise<readonly UnsentOperation[]>;
  /** Does the same for a row of a list, which tells only how much waits: what was sent before is not kept for it. */
  look(owner: UnsentOwner): Promise<void>;
  /**
   * Keeps operations. It fails when they were not written, and nothing is changed then.
   * @param operations - Or what makes them of all that waits once it is their turn.
   */
  add(
    owner: UnsentOwner,
    operations:
      | readonly UnsentOperation[]
      | ((now: Unsent) => readonly UnsentOperation[]),
  ): Promise<void>;
}

const operationsOf = (kept: readonly unknown[]): UnsentOperation[] =>
  kept.flatMap((one) => readOperation(one) ?? []);

/**
 * Creates it over the files of this machine. What is asked for one owner happens one after the other, so that two quick
 * presses are kept in their order.
 */
export function createUnsent(files: UnsentFiles): UnsentWork {
  /** All of which something waits, and the last ones that were opened and have only something that was sent. */
  const known = new Map<string, Unsent>();
  /** To be called once it is on the disk, from which all that is let go of here can be read again. */
  const keep = (key: string, found: Unsent) =>
    keepLast(known, key, found, KEPT.settled, (_, one) => !isSettled(one));
  /** What was asked for last, until it is done. */
  const last = new Map<string, Promise<unknown>>();
  const inTurn = <T>(key: string, act: () => Promise<T>): Promise<T> => {
    const before = last.get(key) ?? Promise.resolve();
    const now = before.then(act, act);
    last.set(key, now);
    const end = () => {
      if (last.get(key) === now) {
        last.delete(key);
      }
    };
    void now.then(end, end);
    return now;
  };
  const of: UnsentWork['of'] = (owner) =>
    known.get(JSON.stringify(owner)) ?? NOTHING_UNSENT;
  const readAll = async (owner: UnsentOwner) => {
    const kept = await files.read(owner);
    const operations = operationsOf(kept);
    if (kept.length > 0 && nothingWaits(kept)) {
      await files.removeOld(owner).catch(() => undefined);
    }
    const found = foldUnsent(NOTHING_UNSENT, operations);
    return { found, isEmpty: operations.length === 0, lines: kept.length };
  };
  const readCounted: UnsentWork['readCounted'] = (owner) => {
    const key = JSON.stringify(owner);
    return inTurn(key, async () => {
      const { found, isEmpty, lines } = await readAll(owner);
      if (isEmpty) {
        known.delete(key);
      } else {
        keep(key, found);
      }
      return { unsent: found, lines };
    });
  };
  return {
    of,
    read: async (owner) => (await readCounted(owner)).unsent,
    readCounted,
    cameSince: (owner, lines) =>
      inTurn(JSON.stringify(owner), async () =>
        operationsOf((await files.read(owner)).slice(lines)),
      ),
    look: (owner) => {
      const key = JSON.stringify(owner);
      return inTurn(key, async () => {
        const { found, isEmpty } = await readAll(owner);
        if (isEmpty) {
          known.delete(key);
        } else if (known.has(key)) {
          // In its place: the one that is open has to stay the last one.
          known.set(key, found);
        } else if (!isSettled(found)) {
          keep(key, found);
        }
      });
    },
    add: (owner, operations) => {
      const key = JSON.stringify(owner);
      return inTurn(key, async () => {
        const now = of(owner);
        const added =
          typeof operations === 'function' ? operations(now) : operations;
        if (added.length > 0) {
          await files.append(owner, added);
          keep(key, foldUnsent(now, added));
        }
      });
    },
  };
}
