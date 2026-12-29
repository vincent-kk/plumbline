/**
 * Waits for a promise no longer than a time. What it brings later is lost for this caller only.
 * @returns `undefined` when the time was up first.
 */
export function within<T>(
  promise: Promise<T>,
  ms: number,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    // After a busy time the timer runs first, and an answer that is there waits behind it.
    let timer = setTimeout(() => {
      timer = setTimeout(() => resolve(undefined), 0);
    }, ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
