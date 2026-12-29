import type { HostAnswer } from '#vscode/features/graph/host';
import type {
  OperationName,
  Operations,
} from '@plumbline/core/src/features/graph/actions/types/operations';

/** The ways an operation can end in the preview. */
export type Ending =
  | 'done'
  | 'hook-failed'
  | 'forced'
  /** Stopped by force, which left a lock of git. */
  | 'locked'
  | 'stopped'
  | 'paused'
  | 'stash-left'
  | 'needs-input'
  | 'failed'
  /** The remote had no such branch any more. */
  | 'gone-on-remote'
  /** The branch on the remote has other commits by now. */
  | 'moved-on-remote'
  | 'cancelled';

const FROM = 'c0ffee1c0ffee1c0ffee1c0ffee1c0ffee1c0ffe';
const TO = 'decade5decade5decade5decade5decade5decad';
const MOVED = { before: FROM, after: TO };
const REMOVED = { removed: FROM };
/** The present branch of the made-up repository follows it. */
const LOST = { ref: 'refs/remotes/origin/feature/doors', commit: FROM };
const none = () => ({});
const moved = () => MOVED;
const removed = () => REMOVED;
const pushed = () => ({ pushed: [] });

/** What each operation gives when it is done. */
export const DONE: {
  readonly [N in OperationName]: () => Operations[N]['done'];
} = {
  'switch-branch': none,
  'track-branch': none,
  'check-out-commit': none,
  'create-branch': none,
  'rename-branch': none,
  'delete-branch': removed,
  'delete-remote-branch': () => ({ ...REMOVED, pushed: [] }),
  'forget-remote-branch': removed,
  'push-branch': pushed,
  fetch: none,
  pull: moved,
  'cherry-pick': moved,
  revert: moved,
  merge: moved,
  rebase: moved,
  reset: moved,
  'drop-commit': moved,
  'create-tag': none,
  'delete-tag': removed,
  'push-tag': pushed,
  'delete-remote-tag': () => ({ ...REMOVED, pushed: [] }),
  'push-stash': none,
  'apply-stash': none,
  'drop-stash': removed,
  'branch-from-stash': removed,
  abort: none,
  continue: none,
  rewrite: () => ({ ...MOVED, dropped: [] }),
  'undo-rewrite': moved,
};

/** Makes the answer of an operation that ends in this way. */
export function answerOf<N extends OperationName>(
  operation: N,
  ending: Ending,
): HostAnswer<N> {
  const done = DONE[operation]();
  const unfinished = { finished: [] };
  switch (ending) {
    case 'done':
      return { kind: 'done', done };
    case 'hook-failed':
      return {
        ...{ kind: 'done', done },
        text: 'post-checkout: the tools could not be installed',
      };
    case 'forced':
      return { ...unfinished, kind: 'cancelled', isForced: true, text: '' };
    case 'locked':
      return {
        ...{ ...unfinished, kind: 'cancelled', isForced: true, text: '' },
        locks: {
          files: ['/work/bridge/.git/index.lock'],
          command: 'rm /work/bridge/.git/index.lock',
        },
      };
    case 'stopped':
      return {
        ...{ ...unfinished, kind: 'stopped', at: 'merge' },
        files: ['src/measure/wall.ts', 'docs/manual.md'],
        text: 'CONFLICT (content): Merge conflict in src/measure/wall.ts',
      };
    case 'paused':
      return {
        ...{ ...unfinished, kind: 'stopped', at: 'rebase', files: [] },
        text: 'You can amend the commit now.',
      };
    case 'stash-left':
      return {
        ...{ ...unfinished, kind: 'stopped', at: 'stash', stash: FROM },
        files: ['src/measure/wall.ts'],
        text: 'Your changes are in a stash.',
      };
    case 'needs-input':
      return {
        ...{ ...unfinished, kind: 'needs-input', why: 'sign-in' },
        text: 'could not read Username',
        command: 'git push origin feature/doors',
      };
    case 'failed':
      return {
        ...{ ...unfinished, kind: 'failed' },
        text: 'remote: The branch is protected.\nerror: failed to push some refs',
      };
    case 'gone-on-remote':
      if (operation === 'pull' || operation === 'fetch') {
        const joined = operation === 'pull' && { before: FROM, after: FROM };
        return { kind: 'done', done: { ...done, ...joined, gone: LOST } };
      }
      return { kind: 'done', done: { ...done, wasGoneOnRemote: true } };
    case 'moved-on-remote':
      return {
        ...{ ...unfinished, kind: 'failed', remoteMoved: true },
        text: '!\t(delete):refs/heads/experiment/spirit-level\t[rejected] (stale info)',
      };
    case 'cancelled':
      return {
        ...{ ...unfinished, kind: 'cancelled', isForced: false },
        ...{ text: '', mayHaveReachedRemote: true },
      };
  }
}
