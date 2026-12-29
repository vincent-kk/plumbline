import {
  REF_FOLDER,
  type GraphLocalBranch,
  type GraphRefs,
} from '#core/features/graph/data';
import type { RemoteBranchFacts } from '../../types/facts';

/**
 * Gives the remote branch a local one follows, with the names that git tells for it; none when it is not kept here, or when
 * it is one of this repository.
 */
export function followedBy(
  { remoteBranches }: Pick<GraphRefs, 'remoteBranches'>,
  { upstream }: Pick<GraphLocalBranch, 'upstream'>,
): RemoteBranchFacts | undefined {
  const found = remoteBranches.find(({ ref }) => ref === upstream?.ref);
  if (found === undefined || upstream?.there === undefined) {
    return undefined;
  }
  const { ref: remoteRef, remote } = upstream.there;
  const name = remoteRef.replace(REF_FOLDER.branches, '');
  return { ref: found.ref, remote, remoteRef, name, commit: found.commit };
}
