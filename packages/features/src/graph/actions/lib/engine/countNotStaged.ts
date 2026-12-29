import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Worktree,
} from '@plumbline/tools/git';
import { valueOf } from '../facts/valueOf';

/** Counts the tracked files with changes that are not staged. */
export async function countNotStaged(
  runner: GitRunner,
  wt: Worktree,
): Promise<number> {
  const args = [GIT_SUBCOMMAND.diff, '--name-only', GIT_OPTION.nulTerminated];
  const read = await runner.run(wt, args, { background: true });
  return Buffer.from(valueOf(read)).toString().split('\0').length - 1;
}
