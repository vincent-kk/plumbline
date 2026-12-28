import { SIDE_BAR_POLICY } from '../constants/policy';

/** Tells when a view has shown the wrong commit for too long. */
export interface StaleClock {
  /** Call it whenever what is shown is not what is wanted; only the first call counts. */
  start(): void;
  /** Call it when the view was drawn, or when nobody looks at it. */
  stop(): void;
  /** Whether the time is over and the view was not drawn since. */
  isOverdue(): boolean;
}

/**
 * Creates the clock of a view.
 * @param onOverdue - Called once when the time is over.
 */
export function createStaleClock(onOverdue: () => void): StaleClock {
  let timer: NodeJS.Timeout | undefined;
  let isOverdue = false;
  return {
    start: () => {
      timer ??= setTimeout(() => {
        isOverdue = true;
        onOverdue();
      }, SIDE_BAR_POLICY.staleMs);
    },
    stop: () => {
      clearTimeout(timer);
      timer = undefined;
      isOverdue = false;
    },
    isOverdue: () => isOverdue,
  };
}
