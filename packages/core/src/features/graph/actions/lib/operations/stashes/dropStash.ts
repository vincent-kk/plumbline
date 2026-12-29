import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { droppedStash } from '../../facts/droppedStash';
import { stashPlace } from '../../facts/stashPlace';

/** Throws a stash away. */
export const dropStash: OperationSpec<'drop-stash'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { stash }) => stashPlace(await read.refs(), stash),
  run: (steps, { input: { stash } }) => droppedStash(steps, 'local', stash),
};
