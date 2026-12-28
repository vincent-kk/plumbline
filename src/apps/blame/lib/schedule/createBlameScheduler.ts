import { BLAME_PRIORITY } from '../../constants/blamePriority';
import { nextToStart } from './utils/nextToStart';
import { overflowVictims } from './utils/overflowVictims';
import type { BlamePriority, ScheduledEntry } from './utils/scheduledEntry';

export type { BlamePriority };

/** Runs blame work by priority under a concurrency limit and a pile-up rule. */
export interface BlameScheduler {
  /**
   * Schedules `work` under `key`, replacing unfinished work of the same key.
   * @param work Called with a signal that aborts when the work is cancelled.
   * @returns The work's result; `undefined` when the work was cancelled; rejects
   * with the work's error.
   */
  run<T>(
    key: string,
    priority: BlamePriority,
    work: (signal: AbortSignal) => Promise<T>,
  ): Promise<T | undefined>;
  /**
   * Changes the priorities of unfinished work, all of them before anything is started or cancelled for
   * it. Only the keys of such work are asked for; one without a priority there keeps its own, and so does background work.
   */
  setPriorities(
    priorities: Pick<ReadonlyMap<string, BlamePriority>, 'get'>,
  ): void;
  /** Cancels unfinished work of `key`; an unknown key does nothing. */
  cancel(key: string): void;
  /** Keys of running work, of waiting work in start order, and the count of piled-up cancellations. */
  state(): {
    running: readonly string[];
    waiting: readonly string[];
    piledUp: number;
  };
}

/**
 * Creates a blame scheduler. Running work is never stopped for a lower priority,
 * only by replacement, `cancel`, or the two piled-up rules.
 * @param limits `maxRunning` units run at once; more than `maxHidden` unfinished
 * priority-2 units are cut down; at most `maxBackground` priority-3 units run at once.
 * @param onPiledUp Called once per cancellation by a piled-up rule, with its key.
 */
export function createBlameScheduler(
  limits: { maxRunning: number; maxHidden: number; maxBackground: number },
  onPiledUp: (key: string) => void,
): BlameScheduler {
  const entries = new Map<string, ScheduledEntry>();
  let seq = 0;
  let hiddenCounter = 0;
  let piledUp = 0;

  const cancelEntry = (entry: ScheduledEntry) => {
    if (entries.get(entry.key) === entry) {
      entries.delete(entry.key);
    }
    if (entry.running) {
      entry.controller.abort();
    }
    entry.drop();
  };

  const pileUp = (entry: ScheduledEntry) => {
    cancelEntry(entry);
    piledUp += 1;
    onPiledUp(entry.key);
  };

  const startWaiting = () => {
    for (;;) {
      const all = [...entries.values()];
      const running = all.filter((entry) => entry.running);
      const backgroundFull =
        running.filter((entry) => entry.priority === BLAME_PRIORITY.background)
          .length >= limits.maxBackground;
      const next = nextToStart(
        all.filter(
          (entry) =>
            !entry.running &&
            !(backgroundFull && entry.priority === BLAME_PRIORITY.background),
        ),
      )[0];
      if (next === undefined) {
        return;
      }
      if (running.length >= limits.maxRunning) {
        const victim =
          next.priority < BLAME_PRIORITY.hidden
            ? running
                .filter((entry) => entry.priority === BLAME_PRIORITY.hidden)
                .sort((a, b) => a.hiddenSince - b.hiddenSince)[0]
            : undefined;
        if (victim === undefined) {
          return;
        }
        // onPiledUp may have started or cancelled work: choose again from the new state.
        pileUp(victim);
        continue;
      }
      next.running = true;
      next.start();
    }
  };

  /** Starts what may start, then cancels one piled-up unit at a time until none is left. */
  const pump = () => {
    for (;;) {
      startWaiting();
      const victim = overflowVictims(entries.values(), limits.maxHidden)[0];
      if (victim === undefined) {
        return;
      }
      pileUp(victim);
    }
  };

  return {
    run<T>(
      key: string,
      priority: BlamePriority,
      work: (signal: AbortSignal) => Promise<T>,
    ): Promise<T | undefined> {
      const earlier = entries.get(key);
      if (earlier !== undefined) {
        cancelEntry(earlier);
      }
      return new Promise<T | undefined>((resolve, reject) => {
        const finish = () => {
          if (entries.get(key) === entry) {
            entries.delete(key);
          }
          pump();
        };
        const entry: ScheduledEntry = {
          key,
          priority,
          seq: (seq += 1),
          hiddenSince:
            priority === BLAME_PRIORITY.hidden ? (hiddenCounter += 1) : 0,
          running: false,
          controller: new AbortController(),
          start: () => {
            new Promise<T>((begin) =>
              begin(work(entry.controller.signal)),
            ).then(
              (value) => {
                resolve(value);
                finish();
              },
              (error: unknown) => {
                reject(error);
                finish();
              },
            );
          },
          drop: () => resolve(undefined),
        };
        entries.set(key, entry);
        pump();
      });
    },
    setPriorities(priorities) {
      for (const [key, entry] of entries) {
        const priority = priorities.get(key);
        const isFixed = entry.priority === BLAME_PRIORITY.background;
        if (!isFixed && priority !== undefined && entry.priority !== priority) {
          if (priority === BLAME_PRIORITY.hidden) {
            entry.hiddenSince = hiddenCounter += 1;
          }
          entry.priority = priority;
        }
      }
      pump();
    },
    cancel(key) {
      const entry = entries.get(key);
      if (entry !== undefined) {
        cancelEntry(entry);
        pump();
      }
    },
    state() {
      const all = [...entries.values()];
      return {
        running: all.filter((entry) => entry.running).map((entry) => entry.key),
        waiting: nextToStart(all.filter((entry) => !entry.running)).map(
          (entry) => entry.key,
        ),
        piledUp,
      };
    },
  };
}
