import type { OperationSpec } from '#features/graph/actions/types/operationSpec';
import { headCommit } from '../../facts/headCommit';

/**
 * Creates the operation that makes the change of a commit again on top of what is checked out, or takes it back there
 * with a new commit. Both are alike but for the word that git has for them.
 */
export const createPick = (
  form: 'cherry-pick' | 'revert',
): OperationSpec<'cherry-pick'> & OperationSpec<'revert'> => ({
  needsRest: true,
  canConflict: true,
  facts: async (read, { commit }) => {
    headCommit((await read.refs()).head);
    await read.requireParent(commit);
    return {};
  },
  run: async (steps, { input: { commit }, facts: { head } }) => {
    await steps.run('local', { form, id: commit });
    return { before: headCommit(head), after: await steps.head() };
  },
});
