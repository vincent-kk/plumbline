import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { localBranch } from '../../facts/localBranch';
import { followedBy } from '../../facts/followedBy';
import { isDefaultThere } from '../../facts/isDefaultThere';
import { deleteOnRemote } from '../remotes/parts/deleteOnRemote';

/**
 * Deletes a local branch, and then the remote one of the same name that it follows when the user wants
 * that. The remote one goes only while it is where it was at the preview.
 */
export const deleteBranch: OperationSpec<'delete-branch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { branch }) => {
    const refs = await read.refs();
    const found = localBranch(refs, branch);
    const { head } = refs;
    const upstream = followedBy(refs, found);
    // git's own rule for a deletion without force. What it follows can be a local branch too.
    const followed = [...refs.remoteBranches, ...refs.branches].find(
      ({ ref }) => ref === found.upstream?.ref,
    );
    const target =
      followed?.commit ?? (head.kind === 'unborn' ? undefined : head.commit);
    const isMerged =
      target !== undefined && (await read.isAncestor(found.commit, target));
    if (upstream === undefined) {
      return { commit: found.commit, isMerged };
    }
    const known = await read.defaultBranchOf(upstream.remote);
    const isDefault = isDefaultThere(known, upstream);
    const doubt = isDefault === undefined ? 'default-unknown' : undefined;
    const own = isDefault ? 'default-branch' : doubt;
    const stays = upstream.name === branch ? own : 'other-name';
    return {
      ...{ commit: found.commit, isMerged },
      upstream: {
        ...upstream,
        ...(stays && { stays }),
      },
    };
  },
  run: async (steps, { input: { branch }, facts, choice }) => {
    const { commit, upstream } = facts;
    const { force = false, alsoOnRemote = false } = choice;
    if (alsoOnRemote && upstream === undefined) {
      refuse('no-upstream');
    }
    if (alsoOnRemote && upstream?.stays !== undefined) {
      const isUnknown = upstream.stays === 'default-unknown';
      refuse(isUnknown ? 'default-unknown' : 'remote-stays');
    }
    await steps.run('local', { form: 'branch-delete', name: branch, force });
    if (!alsoOnRemote || upstream === undefined) {
      return { removed: commit };
    }
    const there = await deleteOnRemote(steps, upstream);
    return { removed: commit, removedOnRemote: upstream.commit, ...there };
  },
};
