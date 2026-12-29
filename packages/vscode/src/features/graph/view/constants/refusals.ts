import type { Refusal } from '@plumbline/core/features/graph/actions';
import type { HostRefusal } from '#vscode/features/graph/host';

/** Said of a pull that a fetch or another change overtook; it reads what is there now when it is done again. */
export const PULL_OVERTAKEN =
  'The repository changed meanwhile, as by a fetch elsewhere. Pull again';

/** Why nothing was done, for each reason. A new one without a text does not compile. */
export const REFUSALS: Readonly<Record<Refusal['reason'], string>> = {
  busy: 'Another operation is running in this repository',
  changed: 'The repository changed meanwhile. Look again before you go on',
  'operation-in-progress':
    'git is in the middle of another operation. Continue or abort it first',
  'no-operation': 'There is nothing to end',
  'unsupported-operation':
    'git is in the middle of something that goes on only in a terminal',
  'invalid-name': 'git does not allow this name',
  'name-taken': 'This name is taken',
  'not-found': 'It does not exist any more',
  'detached-head':
    'HEAD is on no branch. Switch to one, or create one here, first',
  'unborn-head': 'The branch has no commit yet. Make one first',
  'no-upstream':
    'The branch follows no other one. Push it with “Follow it from now on” first',
  'remote-stays':
    'The branch on the remote stays: it has another name or is the default one there',
  'default-unknown':
    'Nothing here tells which branch is the default one there. A fetch usually tells',
  'upstream-not-kept':
    'No fetch keeps the branch it follows here. git pull in a terminal may know it',
  'no-remote': 'There is no remote. Add one in a terminal with git remote add',
  'way-not-chosen': 'Both sides have new commits. Choose how to join them',
  'merge-commit': 'Only a terminal can do this with a merge commit',
  'root-commit': 'Only a terminal can do this with the first commit',
  'not-on-branch':
    'The commit is not on the current branch. Switch to a branch that has it first',
  'nothing-to-do': 'There is nothing to do',
  'merge-in-range':
    'There is a merge commit among them. Only commits after it can be changed here',
  'history-cut':
    'The history of this clone ends among them. git fetch --unshallow in a terminal brings the rest',
  'plan-not-whole': 'The new order lacks a commit',
  'would-conflict':
    'The commits would conflict, so nothing was changed. Choose others, or another order',
  'author-not-kept': 'The author of a commit cannot be written again as it is',
  'cannot-sign':
    'The commits could not be signed. Check the key that git signs with',
  'files-differ': 'The files would not be the same afterwards',
  'nothing-to-undo': 'There is nothing to take back',
  'moved-since': 'The branch moved meanwhile, so it was not taken back',
};

/** Why a press did nothing. */
export const HOST_REFUSALS: Readonly<Record<HostRefusal, string>> = {
  'stale-graph': 'The graph changed meanwhile. Please press once more',
  'not-shown': 'It is not there any more',
  overtaken:
    'Another commit was looked for since. Please press Show in Graph again',
  'no-preview': 'The repository changed meanwhile. Please press once more',
  'wrong-choice': 'The repository changed meanwhile. Please press once more',
  'no-run': 'It is over, or went on meanwhile',
  'no-shell-form': 'This command cannot be written for your terminal',
  'read-failed': 'git could not read what this needs',
};
