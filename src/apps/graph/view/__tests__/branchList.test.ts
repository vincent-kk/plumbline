// filid:contract AC-graph-view-branches
import { describe, expect, it } from 'vitest';
import { branchesOnTop } from '../lib/model/branches/branchesOnTop';
import { branchRows } from '../lib/model/branches/branchRows';
import { chosenBranches } from '../lib/model/branches/chosenBranches';
import { groupBranches } from '../lib/model/branches/groupBranches';
import { hasWords } from '../lib/model/branches/hasWords';
import { isChosen } from '../lib/model/branches/isChosen';
import { pressBranch } from '../lib/model/branches/pressBranch';
import type { BranchesTold } from '../types/branchRow';

const local = (name: string, commit: string, upstream?: string) => ({
  ...{ ref: `refs/heads/${name}`, name, commit },
  ...(upstream !== undefined && { upstream }),
});
const remote = (name: string, commit: string, on = 'origin') => ({
  ...{ ref: `refs/remotes/${on}/${name}`, name, commit, remote: on },
});
const told = (
  branches: BranchesTold['branches'],
  current?: string,
): BranchesTold => ({
  ...{ kind: 'branches', branches },
  ...(current !== undefined && { current: `refs/heads/${current}` }),
});
/** Four local branches, of which one is on the remote as it is here, and two of the remote alone. */
const USUAL = told(
  [
    ...[local('a', '1'), local('b', '2'), local('here', '3'), local('z', '4')],
    ...[remote('b', '2'), remote('far', '5'), remote('z', '6')],
  ],
  'here',
);
/** Names the lines of each group, as they stand in a list that opened with a choice. */
const listOf = (
  now: BranchesTold,
  chosen: readonly string[] = [],
  opened = now,
) => {
  const onTop = branchesOnTop(branchRows(opened), new Set(chosen));
  const {
    local: here,
    remote: far,
    top,
  } = groupBranches(branchRows(now), onTop);
  return [top, here, far].map((rows) => rows.map(({ name }) => name));
};
const B = 'refs/heads/b';
const FAR_B = 'refs/remotes/origin/b';

describe('the lines of the branches', () => {
  it('have one for a local branch and those of the remotes at its commit', () => {
    const rows = branchRows(
      told([
        ...[local('main', '1'), local('mine', '2', 'refs/remotes/up/theirs')],
        ...[remote('main', '1'), remote('main', '1', 'up')],
        ...[remote('theirs', '2', 'up'), remote('other', '1')],
      ]),
    );
    expect(rows.map(({ joined, name }) => [name, joined])).toEqual([
      [
        'main',
        [
          { remote: 'origin', name: 'origin/main' },
          { remote: 'up', name: 'up/main' },
        ],
      ],
      ['mine', [{ remote: 'up', name: 'up/theirs' }]],
      // The same commit alone joins nothing.
      ['origin/other', []],
    ]);
    expect(rows[0]?.refs).toEqual([
      ...['refs/heads/main', 'refs/remotes/origin/main'],
      'refs/remotes/up/main',
    ]);
  });

  it('have each branch once: with the one of its name, or else with the first that follows it', () => {
    const follows = 'refs/remotes/origin/main';
    const refsOf = (...here: readonly ReturnType<typeof local>[]) =>
      branchRows(told([...here, remote('main', '1')])).map(({ refs }) => refs);
    const [copy, other] = [
      local('copy', '1', follows),
      local('other', '1', follows),
    ];
    // As after `git switch -c copy origin/main`.
    expect(refsOf(copy, local('main', '1', follows), other)).toEqual([
      ...[['refs/heads/copy'], ['refs/heads/main', follows]],
      ['refs/heads/other'],
    ]);
    expect(refsOf(copy, local('main', '2'), other)).toEqual([
      ...[['refs/heads/copy', follows], ['refs/heads/main']],
      ['refs/heads/other'],
    ]);
  });

  it('name one in the folder of no remote as it is', () => {
    const [row] = branchRows(told([remote('loose', '1', '')]));
    expect(row).toMatchObject({ name: 'loose', kind: 'remote' });
  });
});

describe('the order of the list', () => {
  it('begins with the branch that is checked out, and has those of the remotes last', () => {
    expect(listOf(USUAL)).toEqual([
      ...[[], ['here', 'a', 'b', 'z'], ['origin/far', 'origin/z']],
    ]);
    expect(listOf(told(USUAL.branches))).toEqual([
      ...[[], ['a', 'b', 'here', 'z'], ['origin/far', 'origin/z']],
    ]);
  });

  it('has what was chosen below that one, the local ones first', () => {
    const chosen = ['refs/remotes/origin/far', 'refs/heads/z', B];
    expect(listOf(USUAL, chosen)).toEqual([
      ...[['here', 'b', 'z', 'origin/far'], ['a'], ['origin/z']],
    ]);
    // One that is chosen only on the remote is chosen.
    expect(listOf(USUAL, [FAR_B])[0]).toEqual(['here', 'b']);
  });

  it('is as without a choice when the one that is checked out is chosen alone', () => {
    expect(listOf(USUAL, ['refs/heads/here'])).toEqual(listOf(USUAL));
  });

  it('moves no line to another group while the list is open', () => {
    const parted = told(
      USUAL.branches.map((one) =>
        one.ref === FAR_B ? { ...one, commit: '9' } : one,
      ),
      'a',
    );
    // What has parted goes among those of the remotes, and another one that is checked out keeps its place.
    expect(listOf(parted, [B, FAR_B], USUAL)).toEqual([
      ...[
        ['here', 'b'],
        ['a', 'z'],
        ['origin/b', 'origin/far', 'origin/z'],
      ],
    ]);
    // Those that have met are where the local one stood, though the other one was on top.
    expect(listOf(USUAL, [FAR_B], parted)).toEqual([
      ...[['a'], ['b', 'here', 'z'], ['origin/far', 'origin/z']],
    ]);
  });
});

describe('what is chosen', () => {
  const row = { refs: [B, FAR_B] };

  it('is all of a line, and is let go of together', () => {
    const both = pressBranch(row, new Set());
    expect(both).toEqual([B, FAR_B]);
    expect(isChosen(row, new Set(both))).toBe(true);
    const more = pressBranch({ refs: ['x'] }, new Set(both));
    expect(more).toEqual([B, FAR_B, 'x']);
    expect(pressBranch(row, new Set(more))).toEqual(['x']);
    expect(pressBranch(undefined, new Set(more))).toEqual([]);
  });

  it('is a line of which one branch is chosen, and a press lets go of that', () => {
    const one = new Set([FAR_B, 'x']);
    expect(isChosen(row, one)).toBe(true);
    expect(pressBranch(row, one)).toEqual(['x']);
  });

  it('lacks a branch that is gone', () => {
    const chosen = chosenBranches([B, 'refs/heads/gone'], USUAL);
    expect([...chosen]).toEqual([B]);
  });
});

it('finds a name by all words that were typed, in any order', () => {
  const has = (query: string) => hasWords('origin/Fix/roof', query);
  expect(['', 'fix', 'ROOF origin', 'n/f'].map(has)).toEqual(
    Array(4).fill(true),
  );
  expect(['floor', 'fix floor'].map(has)).toEqual([false, false]);
});
