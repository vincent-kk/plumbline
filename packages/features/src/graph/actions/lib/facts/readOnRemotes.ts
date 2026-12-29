import {
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';
import { readRows } from './readRows';

/** Leaves out what a remote-tracking branch leads to. */
const NOT_ON_REMOTES = ['--not', '--remotes'];

/** Gives those of some commits of one line, the newest first, that a remote-tracking branch leads to. */
export async function readOnRemotes(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  commits: readonly Sha[],
  signal?: AbortSignal,
): Promise<readonly Sha[]> {
  const [newest] = commits;
  if (newest === undefined) {
    return [];
  }
  const args = [GIT_SUBCOMMAND.revList, newest, ...NOT_ON_REMOTES];
  const own = await readRows(runner, wt, args, signal);
  const unpushed = new Set(own.map(([id]) => id));
  return commits.filter((commit) => !unpushed.has(commit));
}
