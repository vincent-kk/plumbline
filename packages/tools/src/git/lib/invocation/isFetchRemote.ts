/** What makes a word an address, or a reference that is written or forced. */
const NO_NAME = /[:+]/;

/**
 * Tells whether `fetch` takes a word as the name of a remote. A caller asks before it
 * starts, since the forms of `GIT_FETCH` refuse any other word with a `TypeError`.
 */
export function isFetchRemote(name: string): boolean {
  return !NO_NAME.test(name);
}
