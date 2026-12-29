/** How one caller waits for a job. */
interface Waiting {
  readonly signal: AbortSignal;
  readonly isBackground: boolean;
}

/** Work that several callers can wait for at once. */
export interface SharedJobs<T> {
  /**
   * Gives what the work for a key gives, and begins it unless it is on its way.
   * @param work - Its signal ends only once every caller has cancelled.
   * @returns Nothing when this caller cancelled.
   */
  run(
    key: string,
    waiting: Waiting,
    work: (signal: AbortSignal) => Promise<T>,
  ): Promise<T | undefined>;
}

interface Job<T> {
  readonly ends: AbortController;
  readonly result: Promise<T | undefined>;
  /** Begins it; nothing the second time. */
  readonly begin: () => void;
  callers: number;
}

/**
 * Creates it. A job begins at once for a caller that somebody waits behind, also when one in the background asked for
 * it before.
 * @param most - How many begin at once in the background.
 */
export function createSharedJobs<T>(most: number): SharedJobs<T> {
  const jobs = new Map<string, Job<T>>();
  const queue: Job<T>[] = [];
  let running = 0;
  const beginNext = () => {
    while (running < most && queue.length > 0) {
      queue.shift()?.begin();
    }
  };
  const create = (
    key: string,
    work: (signal: AbortSignal) => Promise<T>,
  ): Job<T> => {
    const ends = new AbortController();
    let begin: () => void = () => undefined;
    const begun = new Promise<void>((resolve) => (begin = resolve));
    let hasBegun = false;
    const result = begun
      .then(() => (ends.signal.aborted ? undefined : work(ends.signal)))
      .finally(() => {
        running -= 1;
        if (jobs.get(key) === job) {
          jobs.delete(key);
        }
        beginNext();
      });
    const job: Job<T> = {
      ...{ ends, result, callers: 0 },
      begin: () => {
        if (!hasBegun) {
          hasBegun = true;
          running += 1;
          begin();
        }
      },
    };
    return job;
  };
  return {
    run: (key, { signal, isBackground }, work) => {
      if (signal.aborted) {
        return Promise.resolve(undefined);
      }
      const job = jobs.get(key) ?? create(key, work);
      jobs.set(key, job);
      job.callers += 1;
      const cancelled = new Promise<undefined>((resolve) => {
        const cancel = () => {
          job.callers -= 1;
          if (job.callers === 0) {
            // Another caller from now on gets a job that is not cancelled.
            jobs.delete(key);
            job.ends.abort();
          }
          resolve(undefined);
        };
        signal.addEventListener('abort', cancel, { once: true });
        const forget = () => signal.removeEventListener('abort', cancel);
        job.result.then(forget, forget);
      });
      if (isBackground) {
        queue.push(job);
        beginNext();
      } else {
        job.begin();
      }
      return Promise.race([job.result, cancelled]);
    },
  };
}
