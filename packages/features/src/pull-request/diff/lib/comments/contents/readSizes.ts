import { GIT_SUBCOMMAND, type Sha } from '@plumbline/tools/git';
import type { ReadGit } from './createGitReading';

const SIZES = '--batch-check=%(objectsize)';

/**
 * Asks for the sizes of contents in one call, before any of them is in memory.
 * @returns The bytes of each in the order of the ids, `NaN` for one that is not there; nothing when git failed.
 */
export async function readSizes(
  read: ReadGit,
  ids: readonly Sha[],
): Promise<readonly number[] | undefined> {
  if (ids.length === 0) {
    return [];
  }
  const printed = await read(
    [GIT_SUBCOMMAND.catFile, SIZES],
    Buffer.from(`${ids.join('\n')}\n`),
  );
  const sizes = printed?.toString().trimEnd().split('\n').map(Number);
  return sizes?.length === ids.length ? sizes : undefined;
}
