import type { Sha } from '@plumbline/tools/git';

/** Reads the commit of one reference from what `ls-remote` printed, `<id> <reference>` with a tab between. */
export function listedCommit(
  printed: Uint8Array,
  ref: string,
): Sha | undefined {
  const line = Buffer.from(printed)
    .toString()
    .split('\n')
    .find((one) => one.endsWith(`\t${ref}`));
  return line?.split('\t')[0];
}
