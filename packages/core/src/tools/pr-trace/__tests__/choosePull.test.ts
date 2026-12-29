// filid:contract AC-pr-trace-choice
import { describe, expect, it } from 'vitest';
import type { CommitPulls, PullRequestRef } from '#core/tools/github';
import { choosePull } from '../lib/lookup/choosePull';

const repository = { owner: 'o', repo: 'r' };
const merged = (number: number, mergedAt: number): PullRequestRef => ({
  number,
  state: 'merged',
  mergedAt,
  baseRef: 'main',
  repository,
});
const other = (number: number, state: 'open' | 'closed'): PullRequestRef => ({
  number,
  state,
  baseRef: 'main',
  repository,
});
const answer = (
  pulls: PullRequestRef[],
  extra: Partial<CommitPulls> = {},
): CommitPulls => ({
  commit: 'a'.repeat(40),
  known: true,
  complete: true,
  pulls,
  ...extra,
});
const PARTIAL = { complete: false };

describe('the pull request of an answer of GitHub', () => {
  it('is given with its own repository, not that of the first one', () => {
    const elsewhere = { owner: 'up', repo: 'r' };
    const lasting = { ...merged(2, 100), repository: elsewhere };
    expect(choosePull(answer([merged(1, 200), lasting]), true)).toMatchObject({
      repository: elsewhere,
    });
    const open = { ...other(2, 'open'), repository: elsewhere };
    expect(choosePull(answer([other(5, 'open'), open]), true)).toMatchObject({
      repository: elsewhere,
    });
  });

  it.each<[string, CommitPulls, object]>([
    [
      'the earliest merged one, not the first or the lowest',
      answer([
        other(1, 'open'),
        merged(5, 300),
        merged(9, 100),
        merged(7, 200),
      ]),
      { kind: 'merged', number: 9, mergedAt: 100, repository, certain: true },
    ],
    [
      'the lower number of two merged at the same time',
      answer([merged(9, 100), merged(7, 100)]),
      { kind: 'merged', number: 7, mergedAt: 100, repository, certain: true },
    ],
    [
      'the lowest open one when none is merged',
      answer([other(8, 'open'), other(3, 'closed'), other(6, 'open')]),
      { kind: 'open', number: 6, repository },
    ],
    [
      'none that lasts when all are closed',
      answer([other(3, 'closed')]),
      { kind: 'none', certain: false },
    ],
    ['none for an empty answer', answer([]), { kind: 'none', certain: true }],
    [
      'nothing for a commit GitHub does not have',
      answer([], { known: false }),
      { kind: 'unknown-commit' },
    ],
    [
      'an uncertain merged one when pages are left',
      answer([merged(5, 300), merged(9, 100)], PARTIAL),
      { kind: 'merged', number: 9, mergedAt: 100, repository, certain: false },
    ],
    [
      'a failure when pages are left and none is merged',
      answer([other(6, 'open')], PARTIAL),
      { kind: 'incomplete' },
    ],
    [
      'a failure when pages are left and all are closed',
      answer([other(6, 'closed')], PARTIAL),
      { kind: 'incomplete' },
    ],
  ])('is %s', (_, given, expected) => {
    expect(choosePull(given, true)).toEqual(expected);
  });

  it('is not sure that there is none when the remote may be the wrong one', () => {
    expect(choosePull(answer([]), false)).toEqual({
      kind: 'none',
      certain: false,
    });
    expect(choosePull(answer([merged(1, 200)]), false)).toMatchObject({
      kind: 'merged',
      certain: true,
    });
  });
});
