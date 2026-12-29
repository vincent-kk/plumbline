import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { PageChoices as Choices } from '../../types/pageInput';
import { wordOf } from './wordOf';
import {
  flag,
  optional,
  type Reader,
  shape,
} from '#vscode/tools/page-messages';

type Force = NonNullable<Choices['push-branch']['force']>;
type Way = NonNullable<Choices['pull']['way']>;

const yes = optional(flag);
const NONE = shape<Choices['fetch']>({});

/** How the choice for each operation is read; an operation without one does not compile. */
export const CHOICE_READERS: {
  readonly [N in OperationName]: Reader<Choices[N]>;
} = {
  'switch-branch': NONE,
  'track-branch': NONE,
  'check-out-commit': NONE,
  'create-branch': shape<Choices['create-branch']>({
    switchesToIt: yes,
  }),
  'rename-branch': NONE,
  'delete-branch': shape<Choices['delete-branch']>({
    ...{ force: yes, alsoOnRemote: yes },
  }),
  'delete-remote-branch': NONE,
  'forget-remote-branch': NONE,
  'push-branch': shape<Choices['push-branch']>({
    setsUpstream: yes,
    force: optional(wordOf<Force>({ lease: true, always: true })),
  }),
  fetch: NONE,
  pull: shape<Choices['pull']>({
    way: optional(wordOf<Way>({ merge: true, rebase: true })),
  }),
  'cherry-pick': NONE,
  revert: NONE,
  merge: shape<Choices['merge']>({ alwaysMakesCommit: yes }),
  rebase: NONE,
  reset: NONE,
  'drop-commit': NONE,
  'create-tag': NONE,
  'delete-tag': NONE,
  'push-tag': NONE,
  'delete-remote-tag': NONE,
  'push-stash': shape<Choices['push-stash']>({
    includesUntracked: yes,
  }),
  'apply-stash': shape<Choices['apply-stash']>({
    dropsIt: yes,
  }),
  'drop-stash': NONE,
  'branch-from-stash': NONE,
  abort: NONE,
  continue: NONE,
  rewrite: NONE,
  'undo-rewrite': NONE,
};
