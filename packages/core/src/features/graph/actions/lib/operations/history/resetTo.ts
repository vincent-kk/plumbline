import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { headCommit } from '../../facts/headCommit';

/** Moves the present branch to a commit. Only a hard reset touches the files. */
export const resetTo: OperationSpec<'reset'> = {
  needsRest: true,
  canConflict: false,
  facts: async (read) => {
    const { head } = await read.refs();
    if (head.kind === 'detached') {
      refuse('detached-head');
    }
    headCommit(head);
    return { changes: await read.changes() };
  },
  run: async (steps, { input: { commit, mode }, facts }) => {
    await steps.run('local', { form: 'reset', mode, id: commit });
    return { before: headCommit(facts.head), after: commit };
  },
};
