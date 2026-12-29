import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import type { Confirmation } from '../../types/confirmation';
import { quoted } from '../words/quoted';
import { listed } from './utils/listed';

/** Whether git writes or takes away files for each operation. */
const CHANGES_FILES: Readonly<Record<OperationName, boolean>> = {
  'switch-branch': true,
  'track-branch': true,
  'check-out-commit': true,
  'create-branch': true,
  'rename-branch': false,
  'delete-branch': false,
  'delete-remote-branch': false,
  'forget-remote-branch': false,
  'push-branch': false,
  fetch: false,
  pull: true,
  'cherry-pick': true,
  revert: true,
  merge: true,
  rebase: true,
  reset: true,
  'drop-commit': true,
  'create-tag': false,
  'delete-tag': false,
  'push-tag': false,
  'delete-remote-tag': false,
  'push-stash': true,
  'apply-stash': true,
  'drop-stash': false,
  'branch-from-stash': true,
  abort: true,
  continue: true,
  rewrite: false,
  'undo-rewrite': false,
};

/** Only one way of a reset touches files, and a new branch only when it is switched to. */
const isWithoutFiles = (input: object, choice: object, name: OperationName) =>
  ('mode' in input && input.mode !== 'hard') ||
  (name === 'create-branch' && !('switchesToIt' in choice));

/**
 * Says in a question which text in editors git does not see.
 * @param unsaved - The files it is of.
 * @returns The same question when there is none, or when the operation changes no file.
 */
export function withUnsaved<N extends OperationName, Input, Choice>(
  question: Confirmation<Input, Choice>,
  {
    choice,
    input,
    operation,
    unsaved,
  }: {
    readonly operation: N;
    readonly input: Operations[N]['input'];
    readonly choice: PageChoices[N];
    readonly unsaved: readonly string[];
  },
): Confirmation<Input, Choice> {
  const isTold =
    unsaved.length > 0 &&
    CHANGES_FILES[operation] &&
    !isWithoutFiles(input, choice, operation);
  return isTold
    ? {
        ...question,
        changes: [
          ...question.changes,
          `Not saved in this repository, so git does not see it: ${listed(unsaved.map(quoted))}. Saved afterwards, it takes the place of anything this writes there`,
        ],
      }
    : question;
}
