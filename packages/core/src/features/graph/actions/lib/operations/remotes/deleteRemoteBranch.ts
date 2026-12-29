import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { REF_FOLDER } from '#core/features/graph/data';
import { refuse } from '../../engine/refuse';
import { isDefaultThere } from '../../facts/isDefaultThere';
import { remoteNamed } from '../../facts/remoteNamed';
import { remoteBranchNamed } from '../../facts/remoteBranchNamed';
import { deleteOnRemote } from './parts/deleteOnRemote';

/** Deletes a branch on its remote while it is where it was last fetched. */
export const deleteRemoteBranch: OperationSpec<'delete-remote-branch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { remoteBranch }) => {
    const refs = await read.refs();
    const found = remoteBranchNamed(refs, remoteBranch);
    const remote = await remoteNamed(read, found.remote);
    const known = await read.defaultBranchOf(remote);
    // A pull request, or whatever else a fetch keeps among the branches, is none there.
    if (!found.remoteRef.startsWith(REF_FOLDER.branches)) {
      refuse('remote-stays');
    }
    const isDefault = isDefaultThere(known, found);
    return { ...found, ...(isDefault !== undefined && { isDefault }) };
  },
  run: async (steps, { facts }) => ({
    ...(await deleteOnRemote(steps, facts)),
    removed: facts.commit,
  }),
};
