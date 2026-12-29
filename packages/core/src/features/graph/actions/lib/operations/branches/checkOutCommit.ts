import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';

/** Checks out a commit, and so leaves every branch. */
export const checkOutCommit: OperationSpec<'check-out-commit'> = {
  needsRest: true,
  canConflict: false,
  facts: async (read, { commit }) => {
    const { head, branches } = await read.refs();
    if (head.kind === 'detached' && head.commit === commit) {
      refuse('nothing-to-do');
    }
    const there = branches.filter((branch) => branch.commit === commit);
    const names = there.map(({ name }) => name);
    return { branches: names };
  },
  run: async (steps, { input }) => {
    await steps.run('local', {
      ...{ form: 'switch-detach', id: input.commit },
    });
    return {};
  },
  switched: (head, { input }) =>
    head.kind === 'detached' && head.commit === input.commit ? {} : undefined,
};
