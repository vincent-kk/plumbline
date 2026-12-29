import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type { Operations } from '#core/features/graph/actions/types/operations';
import { followedBy } from '#core/features/graph/actions/lib/facts/followedBy';
import { goneBranch } from './goneBranch';

/**
 * Finds out after a fetch whether the remote still has what the present branch follows. It asks nothing when that came, nor
 * when its name is not here, which nobody can take for commits to pull.
 * @param fetched - The remote that was fetched from; all of them when missing.
 * @returns Nothing when the branch follows none of that. It rejects when that cannot be told, which is no failure of the fetch.
 */
export async function learnAfterFetch(
  steps: Pick<StepRunner, 'refs' | 'run' | 'wasFetched'>,
  fetched: string | undefined,
): Promise<Operations['fetch']['done']> {
  const refs = await steps.refs();
  const { branches, head } = refs;
  const own = branches.find(
    ({ name }) => head.kind === 'branch' && name === head.name,
  );
  const followed = own && followedBy(refs, own);
  if (
    followed === undefined ||
    (fetched ?? followed.remote) !== followed.remote
  ) {
    return {};
  }
  const gone = (await steps.wasFetched(followed))
    ? undefined
    : await goneBranch(steps, followed);
  return gone === undefined ? { stillThere: followed.ref } : { gone };
}
