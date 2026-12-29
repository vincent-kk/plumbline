import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { headCommit } from '../../facts/headCommit';
import { namedTarget } from '../../facts/namedTarget';
import { mergedName } from '../../facts/mergedName';
import { moved } from '../../facts/moved';

/** Merges a branch or a tag into what is checked out, with the title git would give. */
export const mergeRef: OperationSpec<'merge'> = {
  needsRest: true,
  canConflict: true,
  facts: async (read, { ref }) => {
    const refs = await read.refs();
    const { commit } = namedTarget(refs, ref);
    const distance = await read.distance(headCommit(refs.head), commit);
    return distance.behind === 0
      ? refuse('nothing-to-do')
      : { commit, ...distance };
  },
  run: async (steps, { input, facts, choice }) => {
    const { commit: id } = facts;
    const old = await steps.refs();
    const title = {
      form: 'merge-title',
      id,
      ...mergedName(input.ref),
    } as const;
    const message = Buffer.from(await steps.run('prepare', title)).toString();
    await steps.run('local', {
      ...{ form: 'merge', id, message: message.trimEnd() },
      ...(choice.alwaysMakesCommit && { fastForward: 'never' }),
    });
    return moved(steps, old);
  },
};
