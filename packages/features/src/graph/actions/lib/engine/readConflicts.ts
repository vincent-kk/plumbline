import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Worktree,
} from '@plumbline/tools/git';
import { valueOf } from '../facts/valueOf';
import { pathText } from '../paths/pathText';

/** Lists each file that is not merged, once. */
const UNMERGED = ['--name-only', '--diff-filter=U', GIT_OPTION.nulTerminated];

/** Lists the files in conflict, from the top of the worktree. */
export async function readConflicts(
  runner: GitRunner,
  wt: Worktree,
): Promise<string[]> {
  const args = [GIT_SUBCOMMAND.diff, ...UNMERGED, GIT_OPTION.noRelative];
  const listed = valueOf(await runner.run(wt, args, { background: true }));
  const names = pathText(listed).split('\0').slice(0, -1);
  return [...new Set(names)];
}
