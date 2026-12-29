import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { localBranch } from '../../facts/localBranch';

/** Switches to a local branch. git keeps changes that are not in the way, and refuses otherwise. */
export const switchBranch: OperationSpec<'switch-branch'> = {
  needsRest: true,
  canConflict: false,
  facts: async (read, { branch }) => {
    const refs = await read.refs();
    const { commit } = localBranch(refs, branch);
    if (refs.head.kind === 'branch' && refs.head.name === branch) {
      refuse('nothing-to-do');
    }
    return { commit };
  },
  run: async (steps, { input }) => {
    await steps.run('local', {
      form: 'switch',
      name: input.branch,
    });
    return {};
  },
  switched: (head, { input }) =>
    head.kind === 'branch' && head.name === input.branch ? {} : undefined,
};
