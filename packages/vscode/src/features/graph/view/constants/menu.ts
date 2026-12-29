import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { IconName } from '#vscode/tools/page-kit';

/** What a menu can be about. */
export type TargetKind =
  | 'commit'
  /** A commit of the current branch with no merge above it, so that it may be made again. */
  | 'own-commit'
  | 'local'
  | 'current'
  | 'remote'
  | 'tag'
  | 'stash'
  | 'changes';

/**
 * The groups of a menu, between which it has a line: what is done with a reference itself, what joins it with the current
 * branch, what begins at a commit, and what a commit does to the current branch. `elsewhere` is in no menu, but a button
 * of its own: in the bar, or beside what it is about.
 */
export type MenuGroup = 'itself' | 'join' | 'begin' | 'apply' | 'elsewhere';

/** Where an operation is offered. */
export interface MenuEntry {
  /** `{current}` stands for the name of the current branch. */
  readonly name: string;
  readonly icon?: IconName;
  readonly on: readonly TargetKind[];
  readonly group: MenuGroup;
}

const COMMITS = ['commit', 'own-commit'] as const;

/**
 * Every operation of the graph and where it is. An operation without an entry does not compile, so
 * none can be forgotten. A group has them in this order. `…` ends the name of one that asks before it does anything.
 */
export const MENU: Readonly<Record<OperationName, MenuEntry>> = {
  'switch-branch': {
    name: 'Switch',
    icon: 'check',
    on: ['local'],
    group: 'itself',
  },
  'track-branch': {
    name: 'Switch…',
    icon: 'check',
    on: ['remote'],
    group: 'itself',
  },
  'push-branch': {
    name: 'Push…',
    icon: 'repo-push',
    on: ['local', 'current'],
    group: 'itself',
  },
  pull: { name: 'Pull…', icon: 'repo-pull', on: ['current'], group: 'itself' },
  'rename-branch': {
    name: 'Rename…',
    icon: 'rename',
    on: ['local', 'current'],
    group: 'itself',
  },
  'delete-branch': {
    name: 'Delete…',
    icon: 'trash',
    on: ['local'],
    group: 'itself',
  },
  'delete-remote-branch': {
    name: 'Delete on Remote…',
    icon: 'trash',
    on: ['remote'],
    group: 'itself',
  },
  'push-tag': {
    name: 'Push Tag…',
    icon: 'repo-push',
    on: ['tag'],
    group: 'itself',
  },
  'delete-tag': {
    name: 'Delete Tag…',
    icon: 'trash',
    on: ['tag'],
    group: 'itself',
  },
  'delete-remote-tag': {
    name: 'Delete Tag on Remote…',
    on: ['tag'],
    group: 'itself',
  },
  'push-stash': {
    name: 'Stash Changes…',
    icon: 'git-stash',
    on: ['changes'],
    group: 'itself',
  },
  'apply-stash': {
    name: 'Apply Stash…',
    icon: 'git-stash-apply',
    on: ['stash'],
    group: 'itself',
  },
  'branch-from-stash': {
    name: 'Create Branch from Stash…',
    icon: 'git-branch',
    on: ['stash'],
    group: 'itself',
  },
  'drop-stash': {
    name: 'Drop Stash…',
    icon: 'trash',
    on: ['stash'],
    group: 'itself',
  },
  merge: {
    name: 'Merge into {current}…',
    icon: 'git-merge',
    on: ['local', 'remote', 'tag'],
    group: 'join',
  },
  rebase: {
    name: 'Rebase {current} onto It…',
    on: ['local', 'remote', 'tag'],
    group: 'join',
  },
  'check-out-commit': {
    name: 'Check Out Commit…',
    on: COMMITS,
    group: 'begin',
  },
  'create-branch': {
    name: 'Create Branch…',
    icon: 'git-branch',
    on: COMMITS,
    group: 'begin',
  },
  'create-tag': {
    name: 'Create Tag…',
    icon: 'tag',
    on: COMMITS,
    group: 'begin',
  },
  'cherry-pick': { name: 'Cherry-Pick…', on: ['commit'], group: 'apply' },
  revert: { name: 'Revert…', on: COMMITS, group: 'apply' },
  'drop-commit': { name: 'Drop Commit…', on: ['own-commit'], group: 'apply' },
  reset: { name: 'Reset {current} to Here…', on: COMMITS, group: 'apply' },
  fetch: { name: 'Fetch', icon: 'cloud-download', on: [], group: 'elsewhere' },
  // Beside the note that a remote has a branch no more.
  'forget-remote-branch': {
    ...{ name: 'Remove Here', on: [], group: 'elsewhere' },
  },
  abort: { name: 'Abort…', on: [], group: 'elsewhere' },
  continue: { name: 'Continue…', on: [], group: 'elsewhere' },
  rewrite: { name: 'Squash or Move', on: [], group: 'elsewhere' },
  'undo-rewrite': { name: 'Undo', on: [], group: 'elsewhere' },
};
