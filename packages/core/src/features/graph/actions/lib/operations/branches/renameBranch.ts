import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { localBranch } from '../../facts/localBranch';
import { requireFreeName } from '../../facts/requireFreeName';
import { followedBy } from '../../facts/followedBy';

/** Gives a branch another name. What it follows stays, and so does its name on the remote. */
export const renameBranch: OperationSpec<'rename-branch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { branch, name }) => {
    const refs = await read.refs();
    const found = localBranch(refs, branch);
    if (name === branch) {
      refuse('nothing-to-do');
    }
    requireFreeName(
      name,
      refs.branches.filter((one) => one !== found),
    );
    const upstream = followedBy(refs, found);
    return { commit: found.commit, ...(upstream && { upstream }) };
  },
  run: async (steps, { input: { branch, name } }) => {
    const call = {
      form: 'branch-rename',
      name: branch,
      newName: name,
    } as const;
    await steps.run('local', call);
    return {};
  },
};
