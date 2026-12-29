/** How long events gather before the files are looked at. */
const GATHER_MS = 50;
/** How many times as long as a look took there is none after it, so that a long run of events does not keep a large one busy. */
const REST_TIMES = 5;
/** The longest rest: on a busy machine a look can take seconds, and a commit is told of only after it. */
const MOST_REST_MS = 1_000;

/** Has the files looked at again and again, never twice at once. */
export interface Look {
  /**
   * Looks a moment later, or when the last look is long enough ago for what it took; however often it is asked.
   * @param gatherMs - How long events gather before that; nothing for a look that waits for none.
   */
  ask(gatherMs?: number): void;
  /** Looks at once, or as soon as the look ends that runs, which began before. It ends when that has ended, and never fails. */
  now(): Promise<void>;
  /** Forgets what was asked for, and looks no more. */
  dispose(): void;
}

/** @param look - One that fails tells nobody of it, and does not keep the next one from coming. */
export function createLook(look: () => Promise<void>): Look {
  let timer: NodeJS.Timeout | undefined;
  let last = Promise.resolve();
  let running = 0;
  let restsUntil = 0;
  let isDue = false;
  let isOver = false;
  const run = async () => {
    const began = performance.now();
    await look().catch(() => undefined);
    const now = performance.now();
    restsUntil = now + Math.min((now - began) * REST_TIMES, MOST_REST_MS);
    running -= 1;
    if (isDue && running === 0) {
      isDue = false;
      ask();
    }
  };
  const now = () => {
    if (isOver) {
      return last;
    }
    clearTimeout(timer);
    timer = undefined;
    running += 1;
    last = last.then(run);
    return last;
  };
  const ask = (gatherMs = GATHER_MS) => {
    if (running > 0) {
      // That look may have missed what this one is asked for.
      isDue = true;
    } else if (!isOver) {
      const wait = Math.max(gatherMs, restsUntil - performance.now());
      timer ??= setTimeout(() => void now(), wait);
    }
  };
  return {
    ...{ ask, now },
    dispose: () => {
      isOver = true;
      clearTimeout(timer);
    },
  };
}
