import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { remoteBranchNamed } from '../../facts/remoteBranchNamed';

/** Removes the name here of a branch that its remote has no more. Nothing is sent, and no other name goes. */
export const forgetRemoteBranch: OperationSpec<'forget-remote-branch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { commit, remoteBranch }) => {
    const found = remoteBranchNamed(await read.refs(), remoteBranch);
    // It moved since, so the remote had it again.
    if (found.commit !== commit) {
      refuse('changed');
    }
    return found;
  },
  run: async (steps, { facts: { commit }, input: { remoteBranch: ref } }) => {
    const call = { form: 'forget-remote-branch', ref } as const;
    await steps.run('forget', { ...call, expected: commit });
    return { removed: commit };
  },
};
