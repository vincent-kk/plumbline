import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Worktree,
} from '@plumbline/tools/git';
import { valueOf } from './valueOf';

/** Lists each side of every file that is not merged: its mode, object and number, and its name after a tab. */
const UNMERGED = '--unmerged';
/** Leaves the folders folded that a sparse index has as one entry. A file in conflict is in none of them. */
const FOLDED = '--sparse';

/**
 * Counts the files in conflict from the index alone, and looks at none of them. `git status` tells the same number, and compares every
 * file of the worktree for it.
 */
export async function readConflicted(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<number> {
  const words = [UNMERGED, FOLDED, GIT_OPTION.nulTerminated];
  const args = [GIT_SUBCOMMAND.lsFiles, ...words];
  const read = await runner.run(wt, args, { background: true, signal });
  // One letter for each byte, so that two names which are no UTF-8 stay two.
  const sides = Buffer.from(valueOf(read)).toString('latin1').split('\0');
  const names = sides.slice(0, -1).map((one) => one.slice(one.indexOf('\t')));
  return new Set(names).size;
}
