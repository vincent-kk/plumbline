import type { GraphActions } from '@plumbline/core/features/graph/actions';
import type { GraphHead } from '@plumbline/core/features/graph/data';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { HostMessage } from '../../types/hostMessage';

/** Tells the page whether the last rewrite can be taken back. */
export interface UndoTeller {
  /** Looks again after the references were read. */
  onHead(head: GraphHead): void;
  tellAgain(): void;
}

/** Creates it. It tells only what is new; at first nothing can be taken back. */
export function createUndoTeller(
  actions: Pick<GraphActions, 'lastRewrite'>,
  worktree: RepoWorktree,
  post: (message: HostMessage) => void,
): UndoTeller {
  let told: Extract<HostMessage, { kind: 'undo' }> = { kind: 'undo' };
  return {
    onHead: (head) => {
      const last = actions.lastRewrite(worktree, head);
      if (last?.after !== told.commit) {
        told = {
          kind: 'undo',
          ...(last && {
            ...{ of: last.hasJoined ? 'join' : 'move', commit: last.after },
          }),
        };
        post(told);
      }
    },
    tellAgain: () => post(told),
  };
}
