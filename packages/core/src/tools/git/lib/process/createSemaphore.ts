/** Gives back a slot taken with `acquire`; calling it more than once has no effect. */
export type Release = () => void;

/** A counting semaphore with a first-in, first-out wait queue. */
export interface Semaphore {
  /**
   * Waits for a free slot.
   *
   * @param signal - Abandons the wait when it fires; the slot is then never taken.
   * @param share - Names what the slot is for. Without a name only the number of slots counts.
   * @returns The release function, or `undefined` when `signal` fired first.
   */
  acquire(signal?: AbortSignal, share?: string): Promise<Release | undefined>;
  /** Slots currently taken. */
  readonly active: number;
}

interface Waiting {
  readonly share: string | undefined;
  readonly grant: () => void;
}

/**
 * Creates the semaphore that bounds concurrent processes.
 *
 * @param size - Number of slots; at least 1.
 * @param most - How many of them one share may take. What waits behind a share that has them goes before it.
 */
export function createSemaphore(size: number, most = size): Semaphore {
  let active = 0;
  const taken = new Map<string, number>();
  const waiting: Waiting[] = [];
  const takenBy = (share: string | undefined) =>
    share === undefined ? 0 : (taken.get(share) ?? 0);
  const count = (share: string | undefined, by: 1 | -1) => {
    active += by;
    const now = takenBy(share) + by;
    if (share !== undefined && now > 0) {
      taken.set(share, now);
    } else if (share !== undefined) {
      taken.delete(share);
    }
  };
  const hasRoom = (share: string | undefined) =>
    active < size && takenBy(share) < most;

  const take = (share: string | undefined): Release => {
    count(share, 1);
    let released = false;
    return () => {
      if (!released) {
        released = true;
        count(share, -1);
        const next = waiting.findIndex((one) => hasRoom(one.share));
        waiting.splice(next, next < 0 ? 0 : 1)[0]?.grant();
      }
    };
  };

  return {
    get active() {
      return active;
    },
    acquire(signal, share) {
      if (signal?.aborted) {
        return Promise.resolve(undefined);
      }
      if (hasRoom(share)) {
        return Promise.resolve(take(share));
      }
      return new Promise((resolve) => {
        const abandon = () => {
          const index = waiting.indexOf(mine);
          if (index >= 0) {
            waiting.splice(index, 1);
          }
          resolve(undefined);
        };
        const mine: Waiting = {
          share,
          grant: () => {
            signal?.removeEventListener('abort', abandon);
            resolve(take(share));
          },
        };
        waiting.push(mine);
        signal?.addEventListener('abort', abandon, { once: true });
      });
    },
  };
}
