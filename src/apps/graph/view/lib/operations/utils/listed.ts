/** The most names in one line. */
const NAMED = 5;

/**
 * Writes names in one line, and counts those that have no room.
 * @param most - How many are named; fewer for long ones.
 */
export function listed(names: readonly string[], most = NAMED): string {
  const more = names.length - most;
  const shown = names.slice(0, most).join(', ');
  return more > 0 ? `${shown} and ${more} more` : shown;
}
