/** A question that may wait for its turn. */
interface Asked<T> {
  /** How many requests it sends at once. */
  readonly cost: number;
  /** Never rejects. */
  readonly ask: () => Promise<T>;
}

/**
 * Asks several questions in their order, as many at once as there is room for.
 * @param most - How many requests may be on their way; no question costs more.
 * @returns The answers, each as soon as it is there.
 */
export function askTogether<T>(
  asked: readonly Asked<T>[],
  most: number,
): readonly Promise<T>[] {
  const all = asked.map((one) => ({ ...one, ...Promise.withResolvers<T>() }));
  let begun = 0;
  let free = most;
  const begin = () => {
    for (
      let one = all[begun];
      one !== undefined && one.cost <= free;
      one = all[begun]
    ) {
      const { ask, cost, resolve } = one;
      begun += 1;
      free -= cost;
      resolve(
        ask().finally(() => {
          free += cost;
          begin();
        }),
      );
    }
  };
  begin();
  return all.map(({ promise }) => promise);
}
