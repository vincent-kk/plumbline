// filid:contract AC-blame-view-hover-pulls
import { describe, expect, it } from 'vitest';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import { pullLines } from '../lib/hover/card/pullLines';
import {
  commitOf,
  DAY,
  decoded,
  frameOf,
  NOW,
  REPOSITORY,
  seen,
} from './helpers/hoverValues';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

type Pull = NonNullable<PullTrace['pulls']>[number];

const pull = (number: number, more: Partial<Pull> = {}): Pull => ({
  number,
  url: `${REPOSITORY}/pull/${number}`,
  title: 'Measure walls',
  state: 'merged',
  at: NOW - 2 * DAY,
  ...more,
});
const traceOf = (
  pulls: readonly Pull[],
  more: Partial<PullTrace> = {},
): PullTrace => ({ ...GRADE_TRACES.confirmed, pulls, ...more });
const rows = (trace: PullTrace, isShort = false, hasAllPulls = false) =>
  pullLines(
    commitOf({ trace }),
    frameOf({ view: { isExpanded: false, hasAllPulls } }),
    isShort,
  );
const read = (...asked: Parameters<typeof rows>) => rows(...asked).map(seen);

describe('the pull requests of the hover', () => {
  it.each([
    ['open', '(git-pull-request) Measure walls #12 opened 2 days ago'],
    ['closed', '(git-pull-request-closed) Measure walls #12 closed 2 days ago'],
    ['merged', '(git-merge) Measure walls #12 merged 2 days ago'],
  ] as const)('tell what GitHub says of one that is %s', (state, text) => {
    const [row = ''] = rows(traceOf([pull(12, { state })]));
    expect(seen(row)).toBe(text);
    expect(row).toContain(`--vscode-plumbline-pullRequest-${state}Foreground`);
    expect(row).toContain(`](${REPOSITORY}/pull/12 "Measure walls")`);
  });

  it('cut a long title, and never the number and the state', () => {
    const title = `${'Walls that lean "the other way" '.repeat(5)}\\`;
    const [row = ''] = rows(traceOf([pull(12, { title })]));
    expect(seen(row)).toMatch(
      /^\(git-merge\) Walls .*… #12 merged 2 days ago$/,
    );
    expect(decoded(row)).toContain('"the other way" \\")');
  });

  it('are cut for the button that looks up again, which ends the last row', () => {
    const title = 'Walls that lean the other way '.repeat(5);
    const lengthOf = (trace: PullTrace) =>
      /^\([\w-]+\) (.*)…/.exec(read(trace)[0] ?? '')?.[1]?.length ?? 0;
    const open = [pull(12, { title, state: 'open' })];
    const alone = traceOf(open, { grade: 'open' });
    expect(read(alone)[0]).toMatch(/\(refresh\)$/);
    const above = traceOf(open, { grade: 'open', localNumber: 7 });
    expect(read(above)[0]).not.toContain('(refresh)');
    expect(lengthOf(alone)).toBeLessThan(lengthOf(above));
  });

  it('tell in the tooltip how a rewritten commit was matched, after a title that is cut', () => {
    const rewritten =
      'This commit was rewritten after the merge and is matched by the time of the merge';
    const others = [pull(12), pull(9)];
    const [found = '', other = ''] = rows(
      traceOf(others, { isRewritten: true }),
    );
    expect(found).toContain(`"Measure walls · ${rewritten}")`);
    expect(other).not.toContain(rewritten);
    const [long = ''] = rows(
      traceOf([pull(12, { title: 'wall '.repeat(999) })]),
    );
    expect(/"((?:wall ?)+)"\)/.exec(decoded(long))?.[1]).toHaveLength(500);
  });

  it.each([
    ['confirmed', '(git-merge) PR #12 Confirmed'],
    ['unconfirmed', '(git-merge) PR #12 Unconfirmed (refresh)'],
    ['open', '(git-pull-request) PR #12 Open (refresh)'],
    ['none', '(circle-slash) No pull request (refresh)'],
  ] as const)('tell the grade %s while no title is known', (grade, text) => {
    expect(read(GRADE_TRACES[grade])).toEqual([text]);
  });

  it('keep the doubt about one whose state is known', () => {
    expect(read(traceOf([pull(12)], { grade: 'unconfirmed' }))[0]).toContain(
      '#12 merged 2 days ago · Unconfirmed',
    );
  });

  it('give no grade to another one than the one that was found', () => {
    const { url } = pull(13);
    const others: Pull[] = [pull(12), { number: 13, url }];
    expect(read(traceOf(others)).slice(1)).toEqual([
      '(git-pull-request) PR #13 ',
    ]);
  });

  it('do not link a number of a repository that is not known', () => {
    const [row = ''] = rows({
      grade: 'unconfirmed',
      number: 12,
      isStored: false,
    });
    expect(seen(row)).toContain('PR #12 Unconfirmed');
    expect(row).not.toContain('https://');
  });

  it('tell the other number the history names, and what is doubtful', () => {
    const [first = '', second = ''] = rows(
      traceOf([pull(12)], { localNumber: 7, note: 'outer' }),
    );
    expect(seen(second)).toBe('(git-commit) The history names PR #7');
    expect(first).toContain('title="Number of an enclosing merge"');
    expect(seen(first)).toMatch(/\(info\)$/);
  });

  it('are three at most, or one, with a button for the others', () => {
    const four = traceOf([12, 11, 10, 9].map((number) => pull(number)));
    expect(read(four)).toHaveLength(3);
    expect(read(four)[2]).toMatch(/#10 merged 2 days ago 1 more$/);
    expect(read(four, true)).toEqual([
      expect.stringMatching(/#12 merged 2 days ago 3 more$/),
    ]);
    const asked = { ...commitOf().target, isExpanded: false };
    expect(rows(four, true)[0]).toContain(
      `command:view?${encodeURIComponent(JSON.stringify([{ ...asked, hasAllPulls: true }]))} "Show All Pull Requests")`,
    );
    expect(read(four, true, true)).toHaveLength(4);
    expect(read(four, true, true)[3]).toMatch(/ Show fewer$/);
  });
});
