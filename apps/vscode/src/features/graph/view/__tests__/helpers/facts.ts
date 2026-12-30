import type {
  OperationName,
  Operations,
} from '@plumbline/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import { commitName } from '../../lib/words/commitName';
import type { AskedInputs } from '../../types/asked';

/** An id whose first letters tell its number. */
export const idAt = (row: number): string => (row + 16).toString(16).repeat(20);

/** Names commits as the page does when all titles were read. */
export const nameOf = (id: string): string =>
  commitName(id, `Title of ${id.slice(0, 2)}`);

/** Why the screen does not say a value. */
export interface Silent {
  readonly silent: string;
}
/**
 * One operation with facts, and for each fact another value that has to change the question, or the reason
 * why it is not told. A fact that is added does not compile without either.
 */
export interface FactCase<N extends OperationName> {
  readonly asked: AskedInputs[N];
  readonly input: Operations[N]['input'];
  readonly choice?: PageChoices[N];
  readonly facts: Operations[N]['facts'];
  readonly others: {
    readonly [K in keyof Required<Operations[N]['facts']>]:
      Required<Operations[N]['facts']>[K] | Silent;
  };
}

const MAIN = { kind: 'branch', name: 'main', commit: idAt(1) } as const;
const LOOSE = { kind: 'detached', commit: idAt(1) } as const;
const SIDE = { kind: 'branch', name: 'side', commit: idAt(9) } as const;
const [A, B, C] = [idAt(2), idAt(3), idAt(4)];
const NO_CHANGES = { changed: 1, untracked: 0, conflicted: 0 };
const CHANGES = { changed: 2, untracked: 3, conflicted: 1 };

const operation = { silent: 'a line above the graph tells it all the time' };
const isGiven = { silent: 'the answer gives it' };
const isPicked = { silent: 'its row is the one that was pressed' };
/** Of an operation that writes files. */
const WRITES = {
  operation,
} as const;
/** Of one that writes files and leaves `HEAD`. */
const LEAVES = {
  ...WRITES,
  head: { silent: 'the outcome tells where it was on no branch' },
} as const;
const JOINS = { ...WRITES, head: SIDE } as const;
/** Of one that is about references only. */
const REFS = {
  ...{ operation },
  head: { silent: 'the present branch has no part in it' },
} as const;
const LEFT = { head: MAIN, commit: A };
const REMADE = { pushed: [] };
const REMADE_OTHERS = { pushed: [A] };
const REF = { ref: 'refs/heads/side' };
const TAG = { ref: 'refs/tags/v1' };
/** A branch of a remote, by its short names. */
export const kept = (remote: string, name: string, commit: string) => ({
  ...{ remote, name, commit, ref: `refs/remotes/${remote}/${name}` },
  remoteRef: `refs/heads/${name}`,
});
const isNamed = { silent: 'the remote and its name there are told' };

/** Every operation with every fact it has. */
export const FACT_CASES: { readonly [N in OperationName]: FactCase<N> } = {
  'switch-branch': {
    ...{ asked: REF, input: { branch: 'side' }, facts: LEFT },
    others: { ...LEAVES, commit: isPicked },
  },
  'track-branch': {
    asked: { ref: 'refs/remotes/o/side', name: 'side' },
    input: { remoteBranch: 'refs/remotes/o/side', name: 'side' },
    ...{ facts: LEFT, others: { ...LEAVES, commit: isPicked } },
  },
  'check-out-commit': {
    ...{ asked: { commit: A }, input: { commit: A } },
    facts: { ...LEFT, branches: [] },
    others: { ...LEAVES, branches: ['x'] },
  },
  'create-branch': {
    asked: { commit: A, name: 'n' },
    ...{ input: { commit: A, name: 'n' }, choice: { switchesToIt: true } },
    ...{ facts: LEFT, others: LEAVES },
  },
  'rename-branch': {
    ...{ asked: { ...REF, name: 'n' }, input: { branch: 'side', name: 'n' } },
    facts: { head: MAIN, commit: A },
    others: {
      ...{ ...REFS, commit: { silent: 'the commit stays the same' } },
      upstream: kept('o', 'side', A),
    },
  },
  'delete-branch': {
    ...{ asked: REF, input: { branch: 'side' } },
    facts: { head: MAIN, commit: A, isMerged: false },
    others: {
      ...{ ...REFS, commit: isGiven, isMerged: true },
      mayBeMerged: { silent: 'it is not told of a merged one' },
      upstream: kept('o', 'side', B),
    },
  },
  'delete-remote-branch': {
    asked: { ref: 'refs/remotes/o/side' },
    input: { remoteBranch: 'refs/remotes/o/side' },
    facts: {
      head: MAIN,
      isDefault: false,
      ...kept('o', 'side', B),
    },
    others: {
      isDefault: true,
      ...{ ...REFS, remote: 'p', name: 'x', commit: A },
      ...{ ref: isNamed, remoteRef: isNamed },
    },
  },
  'forget-remote-branch': {
    asked: { ref: 'refs/remotes/o/side', commit: B },
    input: { remoteBranch: 'refs/remotes/o/side', commit: B },
    facts: { head: MAIN, ...kept('o', 'side', B) },
    others: {
      ...{ ...REFS, remote: 'p', name: 'x', commit: A },
      ...{ ref: isNamed, remoteRef: isNamed },
    },
  },
  'push-branch': {
    ...{ asked: REF, input: { branch: 'side' } },
    facts: {
      ...{ head: MAIN, commit: A, ahead: 1, behind: 0, followsIt: true },
      isGitsPlace: true,
      to: { remote: 'o', name: 'side', commit: B },
    },
    others: {
      ...{ ...REFS, commit: isPicked },
      ...{ ahead: 2, behind: 1, followsIt: false, isInDoubt: true },
      isGitsPlace: { silent: 'the title names the place' },
      to: { remote: 'o', name: 'side' },
    },
  },
  fetch: {
    ...{ asked: {}, input: {} },
    facts: { head: MAIN, remotes: ['o'] },
    others: { ...REFS, remotes: ['o', 'p'] },
  },
  pull: {
    ...{ asked: {}, input: {} },
    facts: {
      ...{ head: MAIN, ahead: 1, behind: 1 },
      from: kept('o', 'main', A),
      ...{ address: 'a.example', settings: {}, changes: NO_CHANGES },
      needsWay: true,
      mayMerge: true,
    },
    others: {
      ...{ ...JOINS, ahead: 2, behind: 2, isInDoubt: true },
      address: { silent: 'the remote is named' },
      from: kept('p', 'main', A),
      settings: { fastForward: 'only' },
      needsWay: false,
      mayMerge: { silent: 'it is told only of a shallow clone' },
      forkPoint: { silent: 'git needs it; the user knows the branch' },
      changes: { silent: 'git keeps them or refuses the pull' },
    },
  },
  'cherry-pick': {
    ...{ asked: { commit: A }, input: { commit: A } },
    ...{ facts: { head: MAIN }, others: JOINS },
  },
  revert: {
    ...{ asked: { commit: A }, input: { commit: A } },
    ...{ facts: { head: MAIN }, others: JOINS },
  },
  merge: {
    ...{ asked: REF, input: REF },
    facts: { head: MAIN, commit: A, ahead: 1, behind: 1 },
    others: {
      ...{ ...JOINS, commit: isPicked, ahead: 0, behind: 2 },
      isInDoubt: true,
    },
  },
  rebase: {
    ...{ asked: REF, input: REF },
    facts: {
      ...{ head: MAIN, commit: A, ahead: 1, behind: 1 },
      ...{ ...REMADE, merges: 0 },
    },
    others: {
      ...{ ...JOINS, ...REMADE_OTHERS, commit: isPicked, ahead: 2, merges: 1 },
      behind: { silent: 'the graph shows them' },
      isInDoubt: { silent: 'its own commits are known, or it is refused' },
    },
  },
  reset: {
    asked: { commit: A, mode: 'mixed' },
    input: { commit: A, mode: 'mixed' },
    facts: { head: MAIN, changes: NO_CHANGES },
    others: { ...REFS, head: SIDE, changes: CHANGES },
  },
  'drop-commit': {
    ...{ asked: { commit: A }, input: { commit: A } },
    facts: { head: MAIN, ...REMADE, parent: B, later: 1 },
    others: { ...JOINS, ...REMADE_OTHERS, parent: isPicked, later: 2 },
  },
  'create-tag': {
    asked: { commit: A, name: 'v1' },
    ...{ input: { commit: A, name: 'v1' }, facts: { head: MAIN } },
    others: REFS,
  },
  'delete-tag': {
    ...{ asked: TAG, input: { tag: 'v1' } },
    facts: { head: MAIN, commit: A, object: A },
    others: { ...REFS, commit: C, object: isGiven },
  },
  'push-tag': {
    asked: { ...TAG, remote: 'o' },
    ...{ input: { tag: 'v1', remote: 'o' } },
    facts: { head: MAIN, commit: A },
    others: { ...REFS, commit: C },
  },
  'delete-remote-tag': {
    asked: { ...TAG, remote: 'o' },
    input: { tag: 'v1', remote: 'o' },
    facts: { head: MAIN, commit: A, object: A },
    others: { ...REFS, commit: C, object: isGiven },
  },
  'push-stash': {
    ...{ asked: {}, input: {} },
    facts: { head: MAIN, changes: NO_CHANGES },
    others: { ...REFS, changes: CHANGES },
  },
  'apply-stash': {
    ...{ asked: { commit: A }, input: { stash: A } },
    facts: { head: MAIN, index: 0, message: 'WIP' },
    others: {
      ...{ ...JOINS, head: REFS.head },
      ...{ index: 1, message: 'other' },
    },
  },
  'drop-stash': {
    ...{ asked: { commit: A }, input: { stash: A } },
    facts: { head: MAIN, index: 0, message: 'WIP' },
    others: { ...REFS, index: 1, message: 'other' },
  },
  'branch-from-stash': {
    asked: { commit: A, name: 'n' },
    input: { stash: A, name: 'n' },
    facts: {
      ...{ head: LOOSE },
      ...{ index: 0, message: 'WIP' },
    },
    others: { ...LEAVES, index: 1, message: 'other' },
  },
  abort: {
    ...{ asked: {}, input: {} },
    facts: { head: MAIN, operation: 'merge', changes: NO_CHANGES },
    others: {
      ...{ ...REFS, operation: 'rebase', changes: CHANGES },
      putAway: { silent: 'told once it has ended' },
    },
  },
  continue: {
    ...{ asked: {}, input: {} },
    facts: { head: MAIN, operation: 'merge', changes: NO_CHANGES },
    others: {
      ...{ ...REFS, operation: 'rebase', changes: CHANGES },
      rebasedFrom: { silent: 'told once the rebase has ended' },
    },
  },
  rewrite: {
    asked: { groups: [{ commits: [B, A] }], between: [] },
    input: { plan: { groups: [{ commits: [B, A] }] } },
    facts: {
      ...{ head: MAIN, ...REMADE, messages: ['One'], isSigned: false },
      ...{ losingSignature: [], skippedHooks: [] },
    },
    others: {
      ...{ operation },
      head: { silent: 'the commits that are picked are seen' },
      ...{ ...REMADE_OTHERS, messages: ['Two'], isSigned: true },
      ...{ losingSignature: [A], skippedHooks: ['commit-msg'] },
    },
  },
  'undo-rewrite': {
    ...{ asked: { commit: A }, input: {} },
    facts: { head: MAIN, before: A, after: B },
    others: {
      ...{ operation },
      ...{ head: SIDE, before: isGiven, after: isGiven },
      others: { silent: 'none has moved before it runs' },
    },
  },
};
