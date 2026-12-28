/**
 * Waits for something that others wait for as well, and that does not end with one of them.
 * @returns Its value, or `undefined` as soon as the signal fires.
 */
export function unlessAborted<T>(
  value: Promise<T>,
  signal: AbortSignal | undefined,
): Promise<T | undefined> {
  if (signal === undefined) {
    return value;
  }
  if (signal.aborted) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve, reject) => {
    const stop = () => resolve(undefined);
    signal.addEventListener('abort', stop, { once: true });
    value
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
}
