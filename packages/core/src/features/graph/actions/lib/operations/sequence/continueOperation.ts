import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { movedFrom } from '../../facts/movedFrom';
import { pendingFacts } from '../../facts/pendingFacts';
import { sequenceCall } from '../../facts/sequenceCall';

/** Goes on with what git is in the middle of, by git's own command. What git needs for that it says itself. */
export const continueOperation: OperationSpec<'continue'> = {
  needsRest: false,
  canConflict: true,
  facts: async (read) => {
    const facts = await pendingFacts(read);
    if (facts.changes.isSeveral) {
      refuse('unsupported-operation');
    }
    const rebasedFrom = await read.rebasedFrom();
    return { ...facts, ...(rebasedFrom && { rebasedFrom }) };
  },
  run: async (steps, { facts }) => {
    const { head, operation, rebasedFrom } = facts;
    await steps.run('local', sequenceCall(operation, 'continue'));
    const moved = await movedFrom(steps, head);
    return { ...moved, ...(rebasedFrom && { before: rebasedFrom }) };
  },
};
