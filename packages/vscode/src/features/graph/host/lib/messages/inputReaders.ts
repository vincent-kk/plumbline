import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { PageInputs } from '../../types/pageInput';
import { FIELD } from './fields';
import { readGroups } from './readGroups';
import { wordOf } from './wordOf';
import { optional, type Reader, shape } from '#vscode/tools/page-messages';

const { id: commit, message, name, ref, row } = FIELD;
const NONE = shape<PageInputs['pull']>({});
const ROW = shape({ row, commit });
const REF = shape({ ref });
const ROW_AND_NAME = shape({ row, commit, name });
const REF_AND_NAME = shape({ ref, name });
const REF_AND_REMOTE = shape({ ref, remote: ref });

/** How the input of each operation is read; an operation without one does not compile. */
export const INPUT_READERS: {
  readonly [N in OperationName]: Reader<PageInputs[N]>;
} = {
  'switch-branch': REF,
  'track-branch': REF_AND_NAME,
  'check-out-commit': ROW,
  'create-branch': ROW_AND_NAME,
  'rename-branch': REF_AND_NAME,
  'delete-branch': REF,
  'delete-remote-branch': REF,
  'forget-remote-branch': shape({ ref, commit }),
  'push-branch': shape<PageInputs['push-branch']>({
    ref,
    remote: optional(ref),
  }),
  fetch: shape<PageInputs['fetch']>({ remote: optional(ref) }),
  pull: NONE,
  'cherry-pick': ROW,
  revert: ROW,
  merge: REF,
  rebase: REF,
  reset: shape({
    ...{ row, commit },
    mode: wordOf<PageInputs['reset']['mode']>({
      ...{ soft: true, mixed: true, hard: true },
    }),
  }),
  'drop-commit': ROW,
  'create-tag': shape<PageInputs['create-tag']>({
    ...{ row, commit, name },
    message: optional(message),
  }),
  'delete-tag': REF,
  'push-tag': REF_AND_REMOTE,
  'delete-remote-tag': REF_AND_REMOTE,
  'push-stash': shape<PageInputs['push-stash']>({ message: optional(message) }),
  'apply-stash': ROW,
  'drop-stash': ROW,
  'branch-from-stash': ROW_AND_NAME,
  abort: NONE,
  continue: NONE,
  rewrite: shape({ groups: readGroups }),
  'undo-rewrite': shape({ commit }),
};
