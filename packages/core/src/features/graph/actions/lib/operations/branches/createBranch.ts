import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { requireRest } from '../../engine/requireRest';
import { requireFreeName } from '../../facts/requireFreeName';

/** Makes a branch at a commit, and switches to it when the user wants that. */
export const createBranch: OperationSpec<'create-branch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { name }) => {
    requireFreeName(name, (await read.refs()).branches);
    return {};
  },
  run: async (steps, { input: { name, commit }, facts, choice }) => {
    if (choice.switchesToIt !== true) {
      const call = {
        form: 'branch-create',
        newName: name,
        id: commit,
      } as const;
      await steps.run('local', call);
      return {};
    }
    requireRest(facts);
    const start = { id: commit };
    await steps.run('local', {
      ...{ form: 'switch-create', newName: name, start },
    });
    return { isSwitched: true };
  },
  switched: (head, { input, choice }) =>
    choice.switchesToIt === true &&
    head.kind === 'branch' &&
    head.name === input.name
      ? { isSwitched: true }
      : undefined,
};
