import { POLICY } from '../../constants/policy';

/** Has something read again and again, never twice at once. */
export interface WorkReader {
  /** Reads at once, or when the last read is long enough ago for what it took; however often it is asked. */
  ask(): void;
  /** Forgets what was asked for and does not run yet. */
  rest(): void;
}

/**
 * Creates it. After each read it rests for some times as long as that took, so that a small repository is
 * followed closely and a large one is not kept busy.
 * @param read - Never rejects.
 */
export function createWorkReader(read: () => Promise<void>): WorkReader {
  let isRunning = false;
  /** Asked for while a read ran, which may have missed what it is asked for. */
  let isDue = false;
  let timer: NodeJS.Timeout | undefined;
  let restsUntil = 0;
  const run = async () => {
    timer = undefined;
    isRunning = true;
    const startedAt = performance.now();
    await read();
    isRunning = false;
    const now = performance.now();
    restsUntil =
      now +
      Math.max(POLICY.workRestMinMs, (now - startedAt) * POLICY.workRestTimes);
    if (isDue) {
      isDue = false;
      ask();
    }
  };
  const ask = () => {
    if (isRunning) {
      isDue = true;
      return;
    }
    const wait = Math.max(0, restsUntil - performance.now());
    timer ??= setTimeout(() => void run(), wait);
  };
  return {
    ask,
    rest: () => {
      clearTimeout(timer);
      timer = undefined;
      isDue = false;
    },
  };
}
