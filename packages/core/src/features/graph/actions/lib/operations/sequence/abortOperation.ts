import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { movedFrom } from '../../facts/movedFrom';
import { pendingFacts } from '../../facts/pendingFacts';
import { sequenceCall } from '../../facts/sequenceCall';

/** What git says when it ends several without going back; it always speaks English here. */
const NOT_BACK = 'moved HEAD';

/** Ends what git is in the middle of, by git's own command. */
export const abortOperation: OperationSpec<'abort'> = {
  needsRest: false,
  canConflict: true,
  facts: async (read) => {
    const facts = await pendingFacts(read);
    const putAway =
      facts.operation === 'merge' ? await read.putAway() : undefined;
    return { ...facts, ...(putAway && { putAway }) };
  },
  run: async (steps, { facts: { changes, head, operation } }) => {
    // git refuses to abort over a file whose time changed, as by a build, although its contents did not.
    await steps.refreshIndex();
    const said = await steps.runTold('local', sequenceCall(operation, 'abort'));
    // A setting or a hook can speak too, which tells nothing of the abort.
    const isKept = changes.isSeveral === true && said.includes(NOT_BACK);
    return { ...(await movedFrom(steps, head)), ...(isKept && { said }) };
  },
};
