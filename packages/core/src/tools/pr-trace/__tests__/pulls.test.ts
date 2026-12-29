// filid:contract AC-pr-trace-pulls
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PullRequestRef } from '#core/tools/github';
import { choosePull } from '../lib/lookup/choosePull';
import { orderPulls } from '../lib/lookup/orderPulls';
import { traceOf } from '../lib/records/traceOf';
import type { TraceRecord } from '../types/traceRecord';
import { UPSTREAM } from './helpers/historyFixture';
import { merged, NOW, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

const pull = (
  number: number,
  state: PullRequestRef['state'],
  extra: Partial<PullRequestRef> = {},
): PullRequestRef => ({
  number,
  state,
  baseRef: 'main',
  repository: { owner: 'Up', repo: 'R' },
  title: `Title ${number}`,
  createdAt: 100 + number,
  ...(state !== 'open' && { closedAt: 200 + number }),
  ...(state === 'merged' && { mergedAt: 300 + number }),
  ...extra,
});
const url = (number: number) => `https://github.com/Up/R/pull/${number}`;

/** What a trace tells after GitHub named these. */
const told = (
  pulls: readonly PullRequestRef[],
  more: Partial<TraceRecord> = {},
  known = true,
) => {
  const answer = { commit: 'a', known, complete: true, pulls };
  const choice = choosePull(answer, true);
  const github = {
    choice,
    pulls: orderPulls(pulls),
    isStored: false,
    isCurrent: true,
    askedAt: NOW,
  };
  return traceOf(
    {
      choice: {
        kind: 'chosen',
        remote: 'origin',
        repository: UPSTREAM,
        sameAsOrigin: true,
      },
      isPlaced: true,
      github,
      ...more,
    },
    NOW,
  ).pulls;
};
const LOCAL = { answer: { number: 7 }, isStored: false };

describe('the pull requests of a trace', () => {
  it('are the chosen one, then the others, no more than three', () => {
    expect(
      told([
        pull(1, 'closed'),
        pull(2, 'open'),
        pull(9, 'merged', { mergedAt: 50 }),
        pull(3, 'merged'),
      ]),
    ).toEqual([
      {
        number: 9,
        url: url(9),
        title: 'Title 9',
        state: 'merged',
        at: 50,
      },
      expect.objectContaining({ number: 3, at: 303 }),
      expect.objectContaining({ number: 2, state: 'open', at: 102 }),
    ]);
    const open = told([pull(1, 'closed'), pull(8, 'open'), pull(5, 'open')]);
    expect(open?.map(({ number }) => number)).toEqual([5, 8, 1]);
  });

  it('are told of once when two pages of an answer hold the same one', () => {
    const again = told([pull(9, 'merged'), pull(3, 'open'), pull(9, 'merged')]);
    expect(again?.map(({ number }) => number)).toEqual([9, 3]);
    const fork = { repository: { owner: 'fork', repo: 'R' } };
    expect(told([pull(9, 'open'), pull(9, 'open', fork)])).toHaveLength(2);
  });

  it('are told of also when none of them is an answer', () => {
    expect(told([pull(1, 'closed')])).toEqual([
      expect.objectContaining({ number: 1, state: 'closed', at: 201 }),
    ]);
    expect(told([], { local: LOCAL })).toBeUndefined();
  });

  it('lack what GitHub did not tell', () => {
    const bare = {
      title: undefined,
      createdAt: undefined,
      closedAt: undefined,
    };
    for (const state of ['open', 'closed'] as const) {
      expect(told([pull(1, state, bare)])).toEqual([
        { number: 1, url: url(1), state },
      ]);
    }
  });

  it('are the local one while GitHub named none', () => {
    const own = [
      {
        number: 7,
        url: 'https://github.com/o/r/pull/7',
      },
    ];
    const local = { local: LOCAL };
    expect(told([], { ...local, github: undefined })).toEqual(own);
    expect(told([], local, false)).toEqual(own);
    expect(
      told([], {
        ...local,
        choice: { kind: 'none', reason: 'remote-undecided' },
        github: undefined,
      }),
    ).toBeUndefined();
  });
});

describe('the titles of a commit seen again', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit();
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());

  it('come from the store without a request, on a remote or on none', async () => {
    const say = () => ({ pulls: [{ ...merged(12), title: 'Work **on** it' }] });
    const first = tracerFixture({ say });
    await on.show(first);
    const pulls = [
      {
        number: 12,
        url: 'https://github.com/o/r/pull/12',
        title: 'Work **on** it',
        state: 'merged',
        at: 1_700_000_000,
      },
    ];
    expect(on.trace(first)?.pulls).toEqual(pulls);
    for (const prune of [false, true]) {
      if (prune) {
        on.setRef('origin/main', on.main);
      }
      const next = tracerFixture({ store: first.store });
      await on.show(next);
      expect(on.trace(next)?.pulls).toEqual(pulls);
      expect(next.asked).toEqual([]);
    }
  });
});
