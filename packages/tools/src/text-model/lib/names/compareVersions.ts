/** Compares versions as numbers, so that `6.10` comes after `6.9`, and `6` is `6.0`. @returns More than 0 when the first one is newer. */
export function compareVersions(
  one: readonly number[],
  other: readonly number[],
): number {
  const length = Math.max(one.length, other.length);
  for (let at = 0; at < length; at++) {
    const difference = (one[at] ?? 0) - (other[at] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}
