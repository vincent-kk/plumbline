// filid:contract AC-graph-view-words
import type { GraphRefs } from '@apps/graph/data';
import { describe, expect, it } from 'vitest';
import { labelRoom } from '../lib/labels/labelRoom';
import { refLabels } from '../lib/labels/refLabels';
import { changesText } from '../lib/words/changesText';
import { rowTitle } from '../lib/words/rowTitle';
import { spokenRow } from '../lib/words/spokenRow';
import type { RowPull, RowWords } from '../types/row';

const AT = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const local = (name: string, commit = AT) => ({
  ...{ ref: `refs/heads/${name}`, name, commit, committedAt: 0 },
});
const remote = (name: string, commit = AT, from = 'origin') => ({
  ...{ ref: `refs/remotes/${from}/${name}`, name, commit },
  ...{ committedAt: 0, remote: from },
});
const labelsOf = (more: Partial<GraphRefs>, commit = AT) =>
  refLabels({
    head: { kind: 'branch', name: 'main', commit: AT },
    ...{ branches: [], remoteBranches: [], tags: [], stashes: [] },
    unreadable: [],
    ...more,
  }).get(commit) ?? [];
const namesOf = (...given: Parameters<typeof labelsOf>) =>
  labelsOf(...given).map(({ kind, name }) => `${kind} ${name}`);

const words = (subject: string, pull?: Partial<RowPull>): RowWords => ({
  ...{ subject, author: 'Ann Example', authoredAt: 0 },
  ...(pull && { pull: { number: 7, state: 'merged', ...pull } }),
});

describe('the references of a row', () => {
  it('begin with the current branch', () => {
    const branches = [local('a'), local('main'), local('z')];
    expect(namesOf({ branches, tags: [{ name: 'v1', commit: AT }] })).toEqual([
      ...['current main', 'local a', 'local z', 'tag v1'],
    ]);
  });

  it('are one for a branch and the same one of its remotes', () => {
    const branches = [local('main')];
    const remoteBranches = [
      ...[remote('main'), remote('main', AT, 'fork'), remote('other')],
    ];
    expect(labelsOf({ branches, remoteBranches })).toMatchObject([
      { name: 'main', remotes: ['origin', 'fork'] },
      { kind: 'remote', name: 'origin/other', remotes: [] },
    ]);
  });

  it('stay apart while the remote is at another commit', () => {
    const branches = [local('main')];
    const remoteBranches = [remote('main', OTHER)];
    expect(labelsOf({ branches, remoteBranches })[0]?.remotes).toEqual([]);
    expect(namesOf({ branches, remoteBranches }, OTHER)).toEqual([
      'remote origin/main',
    ]);
  });

  it('join a branch with the one it follows by another name', () => {
    const followed = remote('trunk');
    const branches = [{ ...local('main'), upstream: { ref: followed.ref } }];
    const remoteBranches = [followed];
    expect(namesOf({ branches, remoteBranches })).toEqual(['current main']);
  });

  it('tell a branch of another worktree, a lone `HEAD` and a stash', () => {
    const branches = [{ ...local('side'), otherWorktree: '/work/side' }];
    const stash = { name: 'stash@{0}', message: 'WIP', commit: AT };
    const stashes = [{ ...stash, parent: OTHER }];
    const head = { kind: 'detached', commit: AT } as const;
    expect(namesOf({ head, branches, stashes })).toEqual([
      ...['detached HEAD', 'elsewhere side', 'stash stash@{0}'],
    ]);
    expect(labelsOf({ branches })[0]?.told).toContain('/work/side');
  });
});

describe('the title of a row', () => {
  it('is that of git, with the number of any pull request', () => {
    expect(rowTitle(words('Fix it (#763)', { number: 716 }))).toBe(
      'Fix it (#763)',
    );
    expect(rowTitle(words('Fix it (#7)', {}))).toBe('Fix it (#7)');
    expect(rowTitle(words('Fix it (#7)'))).toBe('Fix it (#7)');
  });

  it('is that of the pull request for a merge, once it is known', () => {
    const merge = 'Merge pull request #7 from o/branch';
    expect(rowTitle(words(merge, { title: 'Measure doors' }))).toBe(
      'Measure doors',
    );
    expect(rowTitle(words(merge, {}))).toBe(merge);
    // As in a fork, whose own numbers are others.
    const fork = 'Merge pull request #12 from o/branch';
    const other = { number: 900, title: 'Measure doors' };
    expect(rowTitle(words(fork, other))).toBe(fork);
    expect(rowTitle(words('Own words', { title: 'Measure doors' }))).toBe(
      'Own words',
    );
  });
});

describe('what is said of a row', () => {
  it('names the references, the pull request, the title, the author and the id', () => {
    const labels = labelsOf({ branches: [local('main')] });
    const facts = { id: AT, labels, isMerge: false, isCurrent: true };
    const spoken = spokenRow({ ...facts, words: words('Fix it (#7)', {}) });
    expect(spoken).toMatch(
      /^Current branch .main., Pull request #7, merged, Fix it \(#7\), Ann Example, aaaaaaa$/,
    );
    expect(spokenRow({ ...facts, words: undefined })).toMatch(
      /^Current branch .main., aaaaaaa$/,
    );
  });

  it('counts the changes that are there', () => {
    expect(changesText({ changed: 3, untracked: 0, conflicted: 1 })).toBe(
      '1 in conflict, 3 changed',
    );
  });
});

describe('how many references a row names', () => {
  it('follows the room of the titles, and is one at least', () => {
    const rooms = [
      ...[labelRoom(1382, 900), labelRoom(1000, 560)],
      ...[labelRoom(640, 354), labelRoom(440, 380)],
    ];
    expect(rooms).toEqual([3, 2, 1, 1]);
  });
});
