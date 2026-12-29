import type { OperationSpec } from '../../types/operationSpec';
import type { OperationName } from '../../types/operations';
import { checkOutCommit } from './branches/checkOutCommit';
import { createBranch } from './branches/createBranch';
import { deleteBranch } from './branches/deleteBranch';
import { renameBranch } from './branches/renameBranch';
import { switchBranch } from './branches/switchBranch';
import { trackBranch } from './branches/trackBranch';
import { createPick } from './history/createPick';
import { dropCommit } from './history/dropCommit';
import { mergeRef } from './history/mergeRef';
import { rebaseOnto } from './history/rebaseOnto';
import { resetTo } from './history/resetTo';
import { abortOperation } from './sequence/abortOperation';
import { continueOperation } from './sequence/continueOperation';
import { applyStash } from './stashes/applyStash';
import { branchFromStash } from './stashes/branchFromStash';
import { dropStash } from './stashes/dropStash';
import { pushStash } from './stashes/pushStash';
import { createTag } from './tags/createTag';
import { deleteTag } from './tags/deleteTag';
import { deleteRemoteBranch } from './remotes/deleteRemoteBranch';
import { deleteRemoteTag } from './tags/deleteRemoteTag';
import { fetchRemotes } from './remotes/fetchRemotes';
import { forgetRemoteBranch } from './remotes/forgetRemoteBranch';
import { pullBranch } from './remotes/pullBranch';
import { pushBranch } from './remotes/pushBranch';
import { pushTag } from './tags/pushTag';
import { rewriteCommits } from './rewrite/rewriteCommits';
import { undoRewrite } from './rewrite/undoRewrite';
import type { RewriteMemory } from '../rewrite/rewriteMemory';

/** What every operation reads and runs. */
type Specs = { readonly [N in OperationName]: OperationSpec<N> };

/**
 * Creates the operations.
 * @param memory - What two of them know of each other.
 */
export const createSpecs = (memory: RewriteMemory): Specs => ({
  rewrite: rewriteCommits(memory),
  'undo-rewrite': undoRewrite(memory),
  abort: abortOperation,
  'delete-remote-branch': deleteRemoteBranch,
  'delete-remote-tag': deleteRemoteTag,
  fetch: fetchRemotes,
  'forget-remote-branch': forgetRemoteBranch,
  pull: pullBranch,
  'push-branch': pushBranch,
  'push-tag': pushTag,
  'apply-stash': applyStash,
  'branch-from-stash': branchFromStash,
  'check-out-commit': checkOutCommit,
  'cherry-pick': createPick('cherry-pick'),
  continue: continueOperation,
  'create-branch': createBranch,
  'create-tag': createTag,
  'delete-branch': deleteBranch,
  'delete-tag': deleteTag,
  'drop-commit': dropCommit,
  'drop-stash': dropStash,
  merge: mergeRef,
  'push-stash': pushStash,
  rebase: rebaseOnto,
  'rename-branch': renameBranch,
  reset: resetTo,
  revert: createPick('revert'),
  'switch-branch': switchBranch,
  'track-branch': trackBranch,
});
