import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { AskedInputs } from '../../types/asked';
import type { Target } from '../../types/menuNeeds';

const commit = ({ commit }: Target) => ({ commit });
const ref = ({ ref }: Target) => ({ ref });
const sent = ({ ref, remote }: Target) => ({ ref, remote });
const none = () => ({});
const named = ({ commit }: Target) => ({ commit, name: '' });

/** Makes what each operation is asked with from where its menu was opened. */
export const INPUTS: {
  readonly [N in OperationName]: (target: Target) => AskedInputs[N];
} = {
  'switch-branch': ref,
  // The local branch gets the name that the remote one has there.
  'track-branch': ({ ref, remote }) => ({
    ...{ ref, name: ref.replace(`refs/remotes/${remote}/`, '') },
  }),
  'check-out-commit': commit,
  'create-branch': named,
  'rename-branch': ({ ref }) => ({
    ...{ ref, name: ref.replace('refs/heads/', '') },
  }),
  'delete-branch': ref,
  'delete-remote-branch': ref,
  'forget-remote-branch': ({ commit, ref }) => ({ commit, ref }),
  'push-branch': ref,
  fetch: none,
  pull: none,
  'cherry-pick': commit,
  revert: commit,
  merge: ref,
  rebase: ref,
  reset: ({ commit }) => ({ commit, mode: 'mixed' }),
  'drop-commit': commit,
  'create-tag': named,
  'delete-tag': ref,
  'push-tag': sent,
  'delete-remote-tag': sent,
  'push-stash': none,
  'apply-stash': commit,
  'drop-stash': commit,
  'branch-from-stash': named,
  abort: none,
  continue: none,
  // Commits are dragged or picked for it, and never named by one menu.
  rewrite: () => ({ groups: [], between: [] }),
  // By the commit that the host said can be taken back.
  'undo-rewrite': commit,
};
