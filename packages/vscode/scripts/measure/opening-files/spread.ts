/** Prints the middle and the slowest of some times. */
export function spread(times: readonly number[]): string {
  const sorted = [...times].sort((one, other) => one - other);
  const at = (part: number) =>
    (sorted[Math.floor((sorted.length - 1) * part)] ?? 0).toFixed(1);
  return `medianMs=${at(0.5)} maxMs=${at(1)}`;
}
