import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { PageInputs } from '../../types/pageInput';
import type { Finder } from './createFinder';

/** Makes the input of each operation of what the page named; one without a maker does not compile. */
export const INPUT_MAKERS: {
  readonly [N in OperationName]: (
    find: Finder,
    input: PageInputs[N],
  ) => Operations[N]['input'];
} = {
  'switch-branch': (find, { ref }) => ({ branch: find.anyBranch(ref) }),
  'track-branch': (find, { ref, name }) => ({
    ...{ remoteBranch: find.remoteBranch(ref), name },
  }),
  'check-out-commit': (find, at) => ({ commit: find.commit(at) }),
  'create-branch': (find, { name, ...at }) => ({
    ...{ name, commit: find.commit(at) },
  }),
  'rename-branch': (find, { ref, name }) => ({
    branch: find.branch(ref),
    name,
  }),
  'delete-branch': (find, { ref }) => ({ branch: find.branch(ref) }),
  'delete-remote-branch': (find, { ref }) => ({
    remoteBranch: find.remoteBranch(ref),
  }),
  'forget-remote-branch': (find, { commit, ref }) => ({
    ...{ remoteBranch: ref, commit: find.gone(ref, commit) },
  }),
  'push-branch': (find, { ref, remote }) => ({
    branch: find.branch(ref),
    ...(remote !== undefined && { remote: find.remote(remote) }),
  }),
  fetch: (find, { remote }) =>
    remote === undefined ? {} : { remote: find.remote(remote) },
  pull: () => ({}),
  'cherry-pick': (find, at) => ({ commit: find.commit(at) }),
  revert: (find, at) => ({ commit: find.commit(at) }),
  merge: (find, { ref }) => ({ ref: find.any(ref) }),
  rebase: (find, { ref }) => ({ ref: find.any(ref) }),
  reset: (find, { mode, ...at }) => ({ commit: find.commit(at), mode }),
  'drop-commit': (find, at) => ({ commit: find.commit(at) }),
  'create-tag': (find, { name, message, ...at }) => ({
    ...{ name, commit: find.commit(at) },
    ...(message !== undefined && { message }),
  }),
  'delete-tag': (find, { ref }) => ({ tag: find.tag(ref) }),
  'push-tag': (find, { ref, remote }) => ({
    ...{ tag: find.tag(ref), remote: find.remote(remote) },
  }),
  'delete-remote-tag': (find, { ref, remote }) => ({
    ...{ tag: find.tag(ref), remote: find.remote(remote) },
  }),
  'push-stash': (_, input) => input,
  'apply-stash': (find, at) => ({ stash: find.stash(at) }),
  'drop-stash': (find, at) => ({ stash: find.stash(at) }),
  'branch-from-stash': (find, { name, ...at }) => ({
    ...{ stash: find.stash(at), name },
  }),
  abort: () => ({}),
  continue: () => ({}),
  rewrite: (find, { groups }) => ({
    plan: {
      groups: groups.map(({ commits, message }) => ({
        commits: commits.map(find.commit),
        ...(message !== undefined && { message }),
      })),
    },
  }),
  'undo-rewrite': (_, { commit }) => ({ made: commit }),
};
