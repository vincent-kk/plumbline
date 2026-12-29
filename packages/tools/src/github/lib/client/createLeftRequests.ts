/** The requests to one server that nobody waits for any more. */
export interface LeftRequests {
  /**
   * Follows a request that is on its way.
   * @param left - Aborted once nobody waits for it.
   * @returns `cut`, which is aborted when it may not go on then, and `end`, to call at its end.
   */
  follow(left: AbortSignal | undefined): {
    readonly cut: AbortSignal;
    end(): void;
  };
}

/**
 * Creates the count of these requests. The first ones go on, since their answers are the nearest.
 * @param most - How many may go on at once.
 */
export function createLeftRequests(most: number): LeftRequests {
  let count = 0;
  return {
    follow: (left) => {
      const cut = new AbortController();
      let isCounted = false;
      const leave = () => {
        if (count >= most) {
          cut.abort();
          return;
        }
        count += 1;
        isCounted = true;
      };
      left?.addEventListener('abort', leave, { once: true });
      return {
        cut: cut.signal,
        end: () => {
          left?.removeEventListener('abort', leave);
          count -= isCounted ? 1 : 0;
        },
      };
    },
  };
}
