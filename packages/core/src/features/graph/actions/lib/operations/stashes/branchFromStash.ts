import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { droppedStash } from '../../facts/droppedStash';
import { requireFreeName } from '../../facts/requireFreeName';
import { stashPlace } from '../../facts/stashPlace';

/** Makes a branch where a stash was made, switches to it and brings the changes back. */
export const branchFromStash: OperationSpec<'branch-from-stash'> = {
  needsRest: true,
  canConflict: true,
  facts: async (read, { stash, name }) => {
    const refs = await read.refs();
    requireFreeName(name, refs.branches);
    return stashPlace(refs, stash);
  },
  run: async (steps, { input: { name, stash } }) => {
    await steps.run('local', {
      form: 'stash-branch',
      newName: name,
      id: stash,
    });
    return droppedStash(steps, 'drop', stash);
  },
};
