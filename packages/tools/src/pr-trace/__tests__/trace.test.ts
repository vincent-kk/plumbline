// filid:contract AC-pr-trace-trace
import { describe, expect, it } from 'vitest';
import { isSettled } from '../lib/records/isSettled';
import { outdate } from '../lib/records/outdate';
import { traceOf } from '../lib/records/traceOf';
import type { PullChoice } from '../types/pullChoice';
import type { TraceRecord } from '../types/traceRecord';
import { UPSTREAM } from './helpers/historyFixture';
import { NOW, withoutPulls } from './helpers/tracerFixture';

const DAY = 86_400;
const PLACED: TraceRecord = {
  isPlaced: true,
  choice: {
    kind: 'chosen',
    remote: 'origin',
    repository: UPSTREAM,
    sameAsOrigin: true,
  },
};
const LOCAL = { answer: { number: 7 }, isStored: false } as const;
const said = (choice: PullChoice, isStored = false): TraceRecord => ({
  ...PLACED,
  github: { choice, pulls: [], isStored, isCurrent: true, askedAt: NOW },
});
const nowhere = (reason: string, host?: string): TraceRecord =>
  ({
    ...PLACED,
    choice: { kind: 'none', reason, ...(host && { host }) },
  }) as TraceRecord;
const MERGED = {
  kind: 'merged',
  number: 12,
  mergedAt: 1,
  repository: { owner: 'Up', repo: 'R' },
  certain: true,
} as const;
const OPEN = { ...MERGED, kind: 'open' } as const;
const UP = 'https://github.com/Up/R/pull/12';
const OWN = 'https://github.com/o/r/pull/7';

describe('what is shown for a commit', () => {
  it.each<[string, TraceRecord, object]>([
    [
      'a commit nobody was asked about',
      PLACED,
      {
        host: 'github.com',
        isStored: false,
        circumstance: 'not-looked-up',
      },
    ],
    [
      'a merged pull request, in the repository it lives in',
      said(MERGED, true),
      {
        grade: 'confirmed',
        number: 12,
        url: UP,
        host: 'github.com',
        isStored: true,
      },
    ],
    [
      'another number than the local one',
      { ...said(MERGED), local: LOCAL },
      {
        grade: 'confirmed',
        number: 12,
        url: UP,
        localNumber: 7,
        host: 'github.com',
        isStored: false,
      },
    ],
    [
      'the same number as the local one',
      { ...said({ ...MERGED, number: 7 }), local: LOCAL },
      {
        grade: 'confirmed',
        number: 7,
        url: 'https://github.com/Up/R/pull/7',
        host: 'github.com',
        isStored: false,
      },
    ],
    [
      'a merged one beside unread pages',
      said({ ...MERGED, certain: false }),
      {
        grade: 'unconfirmed',
        number: 12,
        url: UP,
        host: 'github.com',
        isStored: false,
      },
    ],
    [
      'an open one',
      said(OPEN),
      {
        grade: 'open',
        number: 12,
        url: UP,
        host: 'github.com',
        isStored: false,
      },
    ],
    [
      'no pull request, against the local number',
      { ...said({ kind: 'none', certain: true }), local: LOCAL },
      { grade: 'none', localNumber: 7, host: 'github.com', isStored: false },
    ],
    [
      'a commit GitHub does not have',
      { ...said({ kind: 'unknown-commit' }), local: LOCAL },
      {
        grade: 'unconfirmed',
        number: 7,
        url: OWN,
        host: 'github.com',
        isStored: false,
        circumstance: 'not-on-remote',
      },
    ],
    [
      'unread pages without a merged one',
      said({ kind: 'incomplete' }),
      { host: 'github.com', isStored: false, circumstance: 'unreachable' },
    ],
    [
      'a doubtful stored local number while GitHub cannot be asked',
      {
        ...PLACED,
        local: { answer: { number: 7, note: 'outer' }, isStored: true },
        state: 'unreachable',
      },
      {
        grade: 'unconfirmed',
        number: 7,
        note: 'outer',
        url: OWN,
        host: 'github.com',
        isStored: true,
        circumstance: 'unreachable',
      },
    ],
    [
      'a local number without a repository',
      { ...nowhere('remote-undecided'), local: LOCAL },
      {
        grade: 'unconfirmed',
        number: 7,
        isStored: false,
        circumstance: 'remote-undecided',
      },
    ],
    [
      'an alias',
      nowhere('host-undecided', 'work'),
      { isStored: false, circumstance: 'host-undecided', host: 'work' },
    ],
    [
      'no remote on GitHub',
      nowhere('no-github-remote'),
      { isStored: false, circumstance: 'unsupported-host' },
    ],
  ])('is right for %s', (_, record, trace) => {
    const shown = traceOf(record, NOW);
    expect(withoutPulls(shown)).toEqual(trace);
    // The page of the repository that is asked, also when the pull request lives in another.
    expect(shown.repositoryUrl).toBe(
      record.choice?.kind === 'chosen' ? 'https://github.com/o/r' : undefined,
    );
  });

  it('is asked for again until an answer of the present references came', () => {
    const none = said({ kind: 'none', certain: true });
    const closed = said({ kind: 'none', certain: false });
    const cases: [TraceRecord, boolean, boolean][] = [
      [PLACED, false, false],
      [{ ...PLACED, local: LOCAL }, false, false],
      [nowhere('not-on-remote'), false, false],
      [
        { ...nowhere('not-on-remote'), local: { isStored: false } },
        true,
        false,
      ],
      [said(MERGED), true, true],
      [said({ ...MERGED, certain: false }), true, false],
      [said(OPEN), true, false],
      // Its commit may be on another remote now, which only git has to tell.
      [none, true, false],
      [closed, true, false],
      [said({ kind: 'unknown-commit' }), true, false],
    ];
    for (const [record, before, after] of cases) {
      expect(isSettled(record, NOW)).toBe(before);
      expect(isSettled(outdate(record, 'references'), NOW)).toBe(after);
    }
    expect(isSettled(none, NOW + DAY - 1)).toBe(true);
    expect(isSettled(none, NOW + DAY)).toBe(false);
    expect(isSettled(said(MERGED), NOW + 400 * DAY)).toBe(true);
  });

  it('is asked for again when the clock was set back past its time', () => {
    const none = said({ kind: 'none', certain: true });
    expect(isSettled(none, NOW - 1)).toBe(false);
  });

  it('keeps a local number when the references change, but not in another history, and not that there was none', () => {
    const base = { ...said(OPEN), retryAt: NOW };
    const numbered = { ...base, local: LOCAL };
    expect(outdate(numbered, 'history').local).toBeUndefined();
    expect(outdate(numbered, 'references')).toMatchObject({
      local: LOCAL,
      github: { ...base.github, isCurrent: false },
      retryAt: undefined,
    });
    const none = { ...base, local: { isStored: false } };
    expect(outdate(none, 'references').local).toBeUndefined();
  });
});
