import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { headCommit } from '../../facts/headCommit';

/** Puts the uncommitted changes away. */
export const pushStash: OperationSpec<'push-stash'> = {
  needsRest: true,
  canConflict: false,
  facts: async (read) => {
    headCommit((await read.refs()).head);
    return { changes: await read.changes() };
  },
  run: async (steps, { input: { message }, facts: { changes }, choice }) => {
    const { includesUntracked = false } = choice;
    if (changes.changed + (includesUntracked ? changes.untracked : 0) === 0) {
      refuse('nothing-to-do');
    }
    const words = message === undefined ? {} : { message };
    const call = { form: 'stash-push', includesUntracked, ...words } as const;
    const newest = async () => (await steps.refs()).stashes[0]?.commit;
    const before = await newest();
    await steps.run('local', call);
    // git ends well when it finds nothing to put away, as when only a submodule is at another commit.
    return (await newest()) === before ? refuse('nothing-to-do') : {};
  },
};
