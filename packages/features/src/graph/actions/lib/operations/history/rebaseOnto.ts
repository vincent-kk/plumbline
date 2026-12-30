import type { OperationSpec } from '#features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { headCommit } from '../../facts/headCommit';
import { namedTarget } from '../../facts/namedTarget';
import { moved } from '../../facts/moved';

/** Moves the commits that only the present branch has onto a branch or a tag. */
export const rebaseOnto: OperationSpec<'rebase'> = {
  needsRest: true,
  canConflict: true,
  facts: async (read, { ref }) => {
    const refs = await read.refs();
    const { commit } = namedTarget(refs, ref);
    const present = headCommit(refs.head);
    const distance = await read.distance(present, commit);
    if (distance.behind === 0) {
      refuse('nothing-to-do');
    }
    await read.requireRange(commit, present);
    const { commits, merges } = await read.since(commit);
    const pushed = await read.onRemotes(commits);
    return { commit, ...distance, pushed, merges };
  },
  run: async (steps, { facts: { commit } }) => {
    const old = await steps.refs();
    const call = { form: 'rebase', onto: commit, after: commit } as const;
    await steps.run('local', call);
    return moved(steps, old);
  },
};
