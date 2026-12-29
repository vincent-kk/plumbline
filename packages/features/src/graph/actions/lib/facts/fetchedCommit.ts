import type { Sha } from '@plumbline/tools/git';

/** What git prints for a name that it removed. */
const NOTHING = /^0+$/;

/**
 * Reads the commit of one reference from what `fetch --porcelain --verbose` printed:
 * `<flag> <old id> <new id> <reference>`, with a space as the flag of a fast-forward.
 * @returns Nothing when it was not fetched, also when git removed its name for that by a setting.
 */
export function fetchedCommit(
  printed: Uint8Array,
  ref: string,
): Sha | undefined {
  const line = Buffer.from(printed)
    .toString()
    .split('\n')
    .find((one) => one.endsWith(` ${ref}`));
  const commit = line?.slice(2).split(' ')[1];
  return commit === undefined || NOTHING.test(commit) ? undefined : commit;
}
