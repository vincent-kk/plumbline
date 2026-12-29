import type { GraphHead } from '#features/graph/data';
import type { GitRunner } from '@plumbline/tools/git';
import { readCutCommits, type RepoWorktree } from '@plumbline/tools/repo';
import type { ChainCommit } from '../../types/operationSpec';
import { refuse } from '../engine/refuse';
import { chainOf, LIST_CHAIN, presentTip } from './chainRows';
import { readRows } from './readRows';

/**
 * Lists the last commits of the present branch, the newest first.
 * @throws Refused when one is a merge, or when a shallow clone ends within them: git shows such a
 *   commit without a parent, and it would become the first of all.
 */
export async function readNewest(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  head: GraphHead,
  count: number,
  signal?: AbortSignal,
): Promise<readonly ChainCommit[]> {
  const args = [...LIST_CHAIN, `--max-count=${count}`, presentTip(head)];
  const chain = chainOf(await readRows(runner, wt, args, signal));
  const cut = await readCutCommits(wt);
  const ending = chain.find(({ commit }) => cut.has(commit));
  return ending === undefined
    ? chain
    : refuse('history-cut', { commit: ending.commit });
}
