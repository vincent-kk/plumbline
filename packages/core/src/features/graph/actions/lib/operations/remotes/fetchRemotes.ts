import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { learnAfterFetch } from './parts/learnAfterFetch';

/** Fetches from one remote, or from all of them, and finds out whether they still have what the present branch follows. */
export const fetchRemotes: OperationSpec<'fetch'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { remote }) => {
    const remotes = await read.remotes();
    if (remotes.length === 0 || (remote && !remotes.includes(remote))) {
      refuse('no-remote');
    }
    return { remotes: remote === undefined ? remotes : [remote] };
  },
  run: async (steps, { input: { remote } }) => {
    const call = { form: 'fetch', ...(remote && { remote }) } as const;
    const typed = ['git', 'fetch', remote ?? '--all'];
    await steps.run('remote', call, typed);
    // What was asked for is done by now, whatever becomes of the rest.
    return learnAfterFetch(steps, remote).catch(() => ({}));
  },
};
