import type { OperationSpec } from '#features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { moved } from '../../facts/moved';

/** Takes one commit out of the present branch and moves the later ones down. */
export const dropCommit: OperationSpec<'drop-commit'> = {
  needsRest: true,
  canConflict: true,
  facts: async (read, { commit }) => {
    const chain = await read.chainTo(commit);
    await read.requireParent(commit);
    const parent = chain.at(-1)?.parent ?? refuse('root-commit', { commit });
    const commits = chain.map((one) => one.commit);
    const pushed = await read.onRemotes(commits);
    return { pushed, parent, later: commits.length - 1 };
  },
  run: async (steps, { input: { commit }, facts: { parent } }) => {
    const old = await steps.refs();
    const call = { form: 'rebase', onto: parent, after: commit } as const;
    await steps.run('local', call);
    return moved(steps, old);
  },
};
