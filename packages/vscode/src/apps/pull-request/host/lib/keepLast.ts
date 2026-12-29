/**
 * Puts an entry at the end of a map, whose order is that of the last use, and drops the first ones that are too many. To
 * change the map is its purpose.
 * @param most - How many stay.
 * @param isNeeded - Tells which entries stay in any case, beside those.
 */
export function keepLast<T>(
  known: Map<string, T>,
  key: string,
  value: T,
  most: number,
  isNeeded: (key: string, value: T) => boolean = () => false,
): void {
  known.delete(key);
  known.set(key, value);
  for (const [oldest, one] of [...known].slice(0, -most)) {
    if (!isNeeded(oldest, one)) {
      known.delete(oldest);
    }
  }
}
