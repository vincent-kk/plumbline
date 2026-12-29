import type { RawCommit } from '#features/graph/actions/types/rawCommit';
import type { GitRunner, Sha, Worktree } from '@plumbline/tools/git';
import { readObjects } from '../objects/readObjects';
import { parseRawCommit } from './parseRawCommit';

/** Reads commits as they are stored, in one call. */
export async function readRawCommits(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  commits: readonly Sha[],
  signal?: AbortSignal,
): Promise<readonly RawCommit[]> {
  const read = await readObjects(runner, wt, 'commit', commits, signal);
  return read.map((raw, at) => parseRawCommit(commits[at] ?? '', raw));
}
