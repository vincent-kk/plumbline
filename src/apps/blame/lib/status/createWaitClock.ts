import { POLICY } from '../../constants/policy';

/** What is so for the shown document now. */
export interface ShownWait {
  /** The document, by URI; empty when none is shown. */
  readonly uri: string;
  /** Since when something runs that the user waits for (`performance.now()`); unset when nothing does. */
  readonly since?: number;
}

/**
 * Decides when the item of the status bar turns (card `len-26`): once the user has looked at one document and
 * waited for `longWaitMs`, until nothing was waited for during `turnsOnMs`. So it turns that long at least,
 * and on through files that are opened in a row, where it would flicker otherwise.
 * @param look - Called when the answer may be another one although nothing was told.
 */
export function createWaitClock(look: () => void): {
  isTurning(now: ShownWait): boolean;
  dispose(): void;
} {
  let shown = { uri: '', at: 0 };
  let waitingSince: number | undefined;
  let isOn = false;
  /** When it stops unless another wait begins; unset while the user waits. */
  let stopsAt: number | undefined;
  let timer: NodeJS.Timeout | undefined;
  /** Tells whether a moment is still to come, and looks again then. */
  const isAhead = (moment: number, now: number) => {
    if (moment > now) {
      timer = setTimeout(look, moment - now);
    }
    return moment > now;
  };
  return {
    isTurning: ({ since, uri }) => {
      clearTimeout(timer);
      const now = performance.now();
      if (shown.uri !== uri) {
        shown = { uri, at: now };
        waitingSince = undefined;
      }
      waitingSince =
        since === undefined
          ? undefined
          : (waitingSince ?? Math.max(shown.at, since));
      if (isOn) {
        stopsAt =
          waitingSince === undefined
            ? (stopsAt ?? now + POLICY.turnsOnMs)
            : undefined;
        isOn = stopsAt === undefined || isAhead(stopsAt, now);
        return isOn;
      }
      isOn =
        waitingSince !== undefined &&
        !isAhead(waitingSince + POLICY.longWaitMs, now);
      stopsAt = undefined;
      return isOn;
    },
    dispose: () => clearTimeout(timer),
  };
}
