import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '@plumbline/tools/git';
import { listBehindEnd, type RepoWorktree } from '@plumbline/tools/repo';
import { isBehind } from './isBehind';
import { readGraphRefs } from './readGraphRefs';

/**
 * Where a commit is: `on-branch` when a branch, a tag or `HEAD` has it, `apart` when none does, `cut-off` when one can have it
 * before the end of a shallow clone, and `missing` when this clone does not hold it.
 */
export type CommitPlace = 'on-branch' | 'apart' | 'cut-off' | 'missing';

/** What the graph begins at, in words of git. */
const ALL_ENDS = ['--branches', '--remotes', '--tags', 'HEAD'];

/**
 * Finds out why a graph may lack a commit. It walks the history once, whatever number of references there is,
 * and once more by `isBehind` before it says `apart`: this walk ends early by the dates, which a wrong clock can have set.
 * @returns Nothing when git failed.
 */
export async function whereIsCommit(
  runner: GitRunner,
  wt: RepoWorktree,
  commit: Sha,
  signal?: AbortSignal,
): Promise<CommitPlace | undefined> {
  const options = { background: true, signal };
  const { revList, revParse } = GIT_SUBCOMMAND;
  const { oneCommit, stdin, verify, verifyQuietly } = GIT_OPTION;
  const asked = [revParse, verify, verifyQuietly, `${commit}^{commit}`];
  const held = await runner.run(wt, asked, options);
  if (!held.ok) {
    return held.error.kind === 'exit' ? 'missing' : undefined;
  }
  const refs = await readGraphRefs(runner, wt, signal);
  if (!refs.ok) {
    return undefined;
  }
  const { branches, head, remoteBranches, tags } = refs.value;
  const ends = new Set([
    ...[...branches, ...remoteBranches, ...tags].map((one) => one.commit),
    ...(head.kind === 'unborn' ? [] : [head.commit]),
  ]);
  const input = [commit, ...[...ends].map((id) => `^${id}`)];
  const left = await runner.run(wt, [revList, oneCommit, stdin], {
    ...options,
    stdin: Buffer.from(`${input.join('\n')}\n`),
  });
  if (!left.ok) {
    return undefined;
  }
  const isOnBranch =
    left.value.length === 0 ||
    (await isBehind(runner, wt, commit, [...ends], options));
  if (isOnBranch !== false) {
    return isOnBranch && 'on-branch';
  }
  const base = head.kind === 'unborn' ? ALL_ENDS.slice(0, -1) : ALL_ENDS;
  const hidden = { commits: [commit], base };
  const behind = await listBehindEnd(runner, wt, hidden, signal);
  return behind.ok
    ? behind.value.length > 0
      ? 'cut-off'
      : 'apart'
    : undefined;
}
