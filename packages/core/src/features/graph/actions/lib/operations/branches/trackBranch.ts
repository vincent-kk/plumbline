import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { requireFreeName } from '../../facts/requireFreeName';

/** Makes a local branch that follows a remote one, and switches to it. */
export const trackBranch: OperationSpec<'track-branch'> = {
  needsRest: true,
  canConflict: false,
  facts: async (read, { name, remoteBranch }) => {
    const { branches, remoteBranches } = await read.refs();
    requireFreeName(name, branches);
    const found = remoteBranches.find(({ ref }) => ref === remoteBranch);
    const { commit } = found ?? refuse('not-found');
    return { commit };
  },
  run: async (steps, { input: { name, remoteBranch } }) => {
    const start = { follows: remoteBranch };
    await steps.run('local', {
      ...{ form: 'switch-create', newName: name, start },
    });
    return {};
  },
  switched: (head, { input }) =>
    head.kind === 'branch' && head.name === input.name ? {} : undefined,
};
