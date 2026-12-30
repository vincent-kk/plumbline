import { GIT_SUBCOMMAND, type GitRunner, type Sha } from '@plumbline/tools/git';
import { listBehindEnd, type RepoWorktree } from '@plumbline/tools/repo';
import { refuse } from '../engine/refuse';
import { readRows } from './readRows';
import { valueOf } from './valueOf';

/** Every remote-tracking branch. */
const REMOTES = '--remotes';

/**
 * Gives those of some commits of one line, the newest first, that a remote-tracking branch leads to.
 * @throws Refused when a shallow clone can hide that one is there.
 */
export async function readOnRemotes(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  commits: readonly Sha[],
  signal?: AbortSignal,
): Promise<readonly Sha[]> {
  const [newest] = commits;
  if (newest === undefined) {
    return [];
  }
  const args = [GIT_SUBCOMMAND.revList, newest, '--not', REMOTES];
  const own = await readRows(runner, wt, args, signal);
  const unpushed = new Set(own.map(([id]) => id));
  const asked = {
    commits: commits.filter((commit) => unpushed.has(commit)),
    base: [REMOTES],
  };
  const behind = valueOf(await listBehindEnd(runner, wt, asked, signal));
  const [hidden] = behind;
  if (hidden !== undefined) {
    refuse('history-cut', { commit: hidden });
  }
  return commits.filter((commit) => !unpushed.has(commit));
}
