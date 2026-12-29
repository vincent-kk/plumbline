import { REF_FOLDER } from '#core/features/graph/data';
import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { isAsLeft } from '../../rewrite/isAsLeft';
import type { RewriteMemory } from '../../rewrite/rewriteMemory';

/** What the reflog says of the branch. */
const REASON = 'rewrite: undo';

/** Takes the last rewrite of the repository back, while the branch is where that left it. */
export const undoRewrite = (
  memory: RewriteMemory,
): OperationSpec<'undo-rewrite'> => ({
  needsRest: true,
  canConflict: false,
  facts: async (read, { made }) => {
    const last = memory.get(read.commonDir) ?? refuse('nothing-to-undo');
    const { head } = await read.refs();
    const isThere = (made ?? last.after) === last.after && isAsLeft(last, head);
    return isThere
      ? { before: last.after, after: last.before }
      : refuse('moved-since');
  },
  run: async (steps, { facts: { head, before, after } }) => {
    if (head.kind !== 'branch') {
      return refuse('detached-head');
    }
    const ref = `${REF_FOLDER.branches}${head.name}`;
    const move = { form: 'move-branch', ref, to: after, from: before } as const;
    await steps.run('local', { ...move, reason: REASON });
    memory.delete(steps.commonDir);
    return { before, after };
  },
});
