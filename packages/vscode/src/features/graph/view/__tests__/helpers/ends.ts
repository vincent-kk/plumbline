import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { HostAnswer } from '#vscode/features/graph/host';
import { idAt, type Silent } from './facts';

/** What one operation gives, and for each value another one that has to change what is told of it. */
export interface DoneCase<N extends OperationName> {
  readonly done: Operations[N]['done'];
  readonly others: {
    readonly [K in keyof Required<Operations[N]['done']>]:
      Required<Operations[N]['done']>[K] | Silent;
  };
}

const [A, B, C, D] = [idAt(5), idAt(6), idAt(7), idAt(8)];
const MOVED = { before: A, after: B };
const OTHERS = {
  before: C,
  after: { silent: 'the graph shows where the branch is' },
  others: [{ ref: 'refs/heads/along', before: C, after: D }],
} as const;
const PUSHED = [
  { address: 'a.example', ref: 'refs/heads/side', result: 'updated' },
] as const;
const OTHER_PUSHED = [
  ...PUSHED,
  {
    ...{ address: 'b.example', ref: 'refs/heads/side' },
    ...{ result: 'overwritten' as const, before: D },
  },
];
const THERE = { silent: 'nothing is another way than before' };
const NONE = { done: {}, others: {} };
const REMOVED = { done: { removed: A }, others: { removed: C } };

/** Every operation with everything it gives. */
export const DONE_CASES: { readonly [N in OperationName]: DoneCase<N> } = {
  'switch-branch': NONE,
  'track-branch': NONE,
  'check-out-commit': NONE,
  'create-branch': {
    done: {},
    others: { isSwitched: { silent: 'the graph marks where HEAD is' } },
  },
  'rename-branch': NONE,
  'delete-branch': {
    done: { removed: A },
    others: {
      ...{ removed: C, removedOnRemote: D, pushed: OTHER_PUSHED },
      wasGoneOnRemote: true,
    },
  },
  'delete-remote-branch': {
    done: { pushed: PUSHED, removed: A },
    others: { pushed: OTHER_PUSHED, removed: C, wasGoneOnRemote: true },
  },
  'push-branch': {
    done: { pushed: PUSHED },
    others: { pushed: OTHER_PUSHED, stillThere: THERE },
  },
  'forget-remote-branch': REMOVED,
  fetch: {
    done: {},
    others: {
      gone: { silent: 'the button of Pull tells it' },
      stillThere: THERE,
    },
  },
  pull: {
    done: MOVED,
    others: { ...OTHERS, gone: { ref: 'refs/remotes/o/main', commit: C } },
  },
  'cherry-pick': { done: MOVED, others: OTHERS },
  revert: { done: MOVED, others: OTHERS },
  merge: { done: MOVED, others: OTHERS },
  rebase: { done: MOVED, others: OTHERS },
  reset: { done: MOVED, others: OTHERS },
  'drop-commit': { done: MOVED, others: OTHERS },
  'create-tag': NONE,
  'delete-tag': REMOVED,
  'push-tag': { done: { pushed: PUSHED }, others: { pushed: OTHER_PUSHED } },
  'delete-remote-tag': {
    done: { removed: A, pushed: PUSHED },
    others: { removed: C, pushed: OTHER_PUSHED },
  },
  'push-stash': NONE,
  'apply-stash': { done: {}, others: { removed: C } },
  'drop-stash': REMOVED,
  'branch-from-stash': REMOVED,
  abort: {
    done: { ...MOVED, said: 'said by git' },
    others: { before: C, after: A, said: 'said by a hook' },
  },
  continue: { done: MOVED, others: { before: C, after: A } },
  rewrite: {
    done: { ...MOVED, dropped: [] },
    others: { ...OTHERS, dropped: [C] },
  },
  'undo-rewrite': { done: MOVED, others: OTHERS },
};

type Kind = HostAnswer['kind'];
type Of<K extends Kind> = Extract<
  HostAnswer<'delete-branch'>,
  { readonly kind: K }
>;
/** One kind of answer, and for each value another one that has to change what is told. */
interface EndCase<K extends Kind> {
  readonly answer: Of<K>;
  readonly others: {
    readonly [V in keyof Omit<Required<Of<K>>, 'kind'>]:
      Required<Of<K>>[V] | Silent;
  };
}

const UNFINISHED = { finished: [], text: 'said by git' };
const OTHER_UNFINISHED = {
  ...{ finished: ['local'] as const, text: 'said by a hook' },
};

/** Every kind of answer with every value it has, for a branch that is deleted. */
export const END_CASES: { readonly [K in Kind]: EndCase<K> } = {
  done: {
    answer: { kind: 'done', done: { removed: A } },
    others: { done: { removed: B }, text: 'said by a hook' },
  },
  stopped: {
    answer: { ...UNFINISHED, kind: 'stopped', at: 'merge', files: ['a'] },
    others: {
      ...{ ...OTHER_UNFINISHED, at: 'rebase', files: ['b'] },
      stash: C,
    },
  },
  'needs-input': {
    answer: { ...UNFINISHED, kind: 'needs-input', why: 'sign-in' },
    others: { ...OTHER_UNFINISHED, why: 'setting', command: 'git push' },
  },
  refused: {
    answer: { kind: 'refused', reason: 'busy' },
    others: {
      ...{ reason: 'changed', commit: C, files: ['a'] },
    },
  },
  unknown: { answer: { kind: 'unknown' }, others: {} },
  failed: {
    answer: { ...UNFINISHED, kind: 'failed' },
    others: { ...OTHER_UNFINISHED, notStaged: 2, remoteMoved: true },
  },
  cancelled: {
    answer: { ...UNFINISHED, kind: 'cancelled', isForced: false },
    others: {
      ...{ ...OTHER_UNFINISHED, isForced: true },
      mayHaveReachedRemote: true,
      locks: { files: ['/r/.git/index.lock'], command: 'rm x' },
    },
  },
};
