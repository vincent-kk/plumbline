import type { TraceContext } from '../context/traceContext';

/**
 * Creates what tells when a limit of GitHub ends.
 * @param onEnd - Called at the end of each limit.
 * @returns `set`, to be called whenever a limit can have begun or gone. It takes the place of what was set before, and
 *   sets nothing without a limit.
 */
export function createLimitAlarm(
  { nowSeconds, pauses }: Pick<TraceContext, 'nowSeconds' | 'pauses'>,
  onEnd: () => void,
): { set(): void } {
  let timer: NodeJS.Timeout | undefined;
  const set = () => {
    clearTimeout(timer);
    const until = pauses.limitEnd();
    if (until !== undefined) {
      timer = setTimeout(
        () => {
          onEnd();
          // A timer may fire a moment early, and another host may have a later limit.
          set();
        },
        Math.ceil((until - nowSeconds()) * 1000),
      );
    }
  };
  return { set };
}
