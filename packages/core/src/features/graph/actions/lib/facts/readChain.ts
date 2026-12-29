import type { GraphHead } from '#core/features/graph/data';
import type { GitRunner, Sha, Worktree } from '#core/tools/git';
import type { ChainCommit } from '../../types/operationSpec';
import { refuse } from '../engine/refuse';
import { chainOf, LIST_CHAIN, presentTip } from './chainRows';
import { readRows } from './readRows';

/**
 * Lists the commits of the present branch back to one of them, the newest first.
 * @throws Refused when that is not possible along single commits.
 */
export async function readChain(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  head: GraphHead,
  commit: Sha,
  signal?: AbortSignal,
): Promise<readonly ChainCommit[]> {
  // The commit itself is listed, and nothing before it.
  const range = [presentTip(head), `^${commit}^@`];
  const rows = await readRows(runner, wt, [...LIST_CHAIN, ...range], signal);
  const end = rows.findIndex(([id]) => id === commit);
  if (end === -1) {
    refuse('not-on-branch', { commit });
  }
  return chainOf(rows.slice(0, end + 1), commit);
}
