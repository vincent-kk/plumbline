import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';

const none = () => ({});

/**
 * Tells of each thing that can be chosen whether the facts of the preview gave a cause for it; what loses nothing of
 * anybody needs none and is always `true`. A choice that is added does not compile without a word about it.
 */
export const CHOICE_CAUSES: {
  readonly [N in OperationName]: (facts: Operations[N]['facts']) => {
    readonly [K in keyof Operations[N]['choice']]-?: boolean;
  };
} = {
  'switch-branch': none,
  'track-branch': none,
  'check-out-commit': none,
  'create-branch': () => ({ switchesToIt: true }),
  'rename-branch': none,
  'delete-branch': ({ isMerged, upstream }) => ({
    force: !isMerged,
    alsoOnRemote: upstream !== undefined && upstream.stays === undefined,
  }),
  'delete-remote-branch': none,
  'forget-remote-branch': none,
  // Only what the remote has more is written over.
  'push-branch': ({ behind }) => ({ setsUpstream: true, force: behind > 0 }),
  fetch: none,
  pull: () => ({ way: true }),
  'cherry-pick': none,
  revert: none,
  merge: () => ({ alwaysMakesCommit: true }),
  rebase: none,
  reset: none,
  'drop-commit': none,
  'create-tag': none,
  'delete-tag': none,
  'push-tag': none,
  'delete-remote-tag': none,
  'push-stash': () => ({ includesUntracked: true }),
  'apply-stash': () => ({ dropsIt: true }),
  'drop-stash': none,
  'branch-from-stash': none,
  abort: none,
  continue: none,
  rewrite: none,
  'undo-rewrite': none,
};
