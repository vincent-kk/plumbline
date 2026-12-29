import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { droppedStash } from '../../facts/droppedStash';
import { stashPlace } from '../../facts/stashPlace';

/** Brings the changes of a stash back, and drops it when the user wants that and it fits. */
export const applyStash: OperationSpec<'apply-stash'> = {
  needsRest: true,
  canConflict: true,
  facts: async (read, { stash }) => stashPlace(await read.refs(), stash),
  run: async (steps, { input: { stash }, choice }) => {
    await steps.run('local', { form: 'stash-apply', id: stash });
    return choice.dropsIt === true ? droppedStash(steps, 'drop', stash) : {};
  },
};
