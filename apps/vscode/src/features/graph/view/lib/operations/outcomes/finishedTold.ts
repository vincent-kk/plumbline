import type {
  OperationName,
  Operations,
  StepName,
} from '@plumbline/core/features/graph/actions';
import type { NameOf } from '#vscode/features/graph/view/types/nameOf';
import { named } from '../../words/named';
import { quoted } from '../../words/quoted';
import type { Told } from '../doneTexts';
import { wasAt } from '../utils/wasAt';

/** What was done before another step did not end well. */
export interface Finished extends Told {
  /** What did not end well, in the place of the name of the whole operation. */
  readonly rest: string;
}

/** An operation that changes the repository in one step only: when that fails, nothing was done. */
const ONE_STEP = () => undefined;

/**
 * Says what an operation of several steps has done although it did not end well. An operation that is added needs an entry here.
 */
export const finishedTold = (
  nameOf: NameOf,
): {
  readonly [N in OperationName]: (
    steps: readonly StepName[],
    input: Operations[N]['input'],
    facts: Operations[N]['facts'],
  ) => Finished | undefined;
} => ({
  'switch-branch': ONE_STEP,
  'track-branch': ONE_STEP,
  'check-out-commit': ONE_STEP,
  'create-branch': ONE_STEP,
  'rename-branch': ONE_STEP,
  'delete-branch': (steps, { branch }, { commit }) =>
    steps.includes('local')
      ? {
          text: `Deleted ${named(branch)} here`,
          found: [wasAt(branch, commit, nameOf)],
          rest: 'Deleting it on the remote',
        }
      : undefined,
  'delete-remote-branch': ONE_STEP,
  'forget-remote-branch': ONE_STEP,
  'push-branch': ONE_STEP,
  fetch: ONE_STEP,
  pull: (steps) =>
    steps.includes('remote')
      ? { text: 'Fetched what is new', rest: 'Joining it' }
      : undefined,
  'cherry-pick': ONE_STEP,
  revert: ONE_STEP,
  merge: ONE_STEP,
  rebase: ONE_STEP,
  reset: ONE_STEP,
  'drop-commit': ONE_STEP,
  'create-tag': ONE_STEP,
  'delete-tag': ONE_STEP,
  'push-tag': ONE_STEP,
  'delete-remote-tag': ONE_STEP,
  'push-stash': ONE_STEP,
  'apply-stash': (steps, _, { message }) =>
    steps.includes('local')
      ? { text: `Applied ${quoted(message)}`, rest: 'Dropping it' }
      : undefined,
  'drop-stash': ONE_STEP,
  'branch-from-stash': (steps, { name }) => {
    if (steps.includes('local')) {
      return {
        text: `Created ${named(name)} from the stash`,
        rest: 'Dropping the stash',
      };
    }
    return undefined;
  },
  abort: ONE_STEP,
  continue: ONE_STEP,
  rewrite: ONE_STEP,
  'undo-rewrite': ONE_STEP,
});
