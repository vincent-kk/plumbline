import { REF_FOLDER, type GraphRefs } from '#core/features/graph/data';
import type { RemoteBranchFacts } from '../../types/facts';
import { followedBy } from './followedBy';

/**
 * Tells of every branch of a remote that is kept here what that has it under. git tells it only for what a local branch
 * follows, and has no question for the others: these get the name that a usual fetch gives them.
 */
export function keptBranches(refs: GraphRefs): readonly RemoteBranchFacts[] {
  const followed = new Map(
    refs.branches
      .flatMap((branch) => followedBy(refs, branch) ?? [])
      .map((one) => [one.ref, one]),
  );
  return refs.remoteBranches
    .filter(({ ref, remote }) => followed.has(ref) || remote !== '')
    .map(
      ({ commit, name, ref, remote }) =>
        followed.get(ref) ?? {
          ...{ ref, remote, name, commit },
          remoteRef: `${REF_FOLDER.branches}${name}`,
        },
    );
}
