// filid:contract AC-blame-view-pulls
import { describe, expect, it } from 'vitest';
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

/** Gives the rows of the hover for a commit and the titles of its pull requests, #12 first and #9 after it. */
const rowsOf = (summary: string, ...titles: string[]) => {
  const pulls = titles.map((title, at) => {
    const number = [12, 9][at] ?? 0;
    return {
      ...{ number, title, url: `${REPOSITORY}/pull/${number}` },
      state: 'merged' as const,
      at: NOW - 2 * DAY,
    };
  });
  const { info } = commitOf();
  const trace = { ...GRADE_TRACES.confirmed, pulls };
  const hover = commitOf({ info: { ...info, summary }, trace });
  return pullLines(hover, frameOf(), false);
};

describe('the line about a pull request', () => {
  it('has no title when it is that of the commit, and leads to the page by the number', () => {
    const alone = '(git-merge) #12 merged 2 days ago';
    ['Measure walls', 'Measure walls (#12)', ' Measure  walls (#12) '].forEach(
      (summary) => {
        const [row = ''] = rowsOf(summary, 'Measure walls ');
        expect(seen(row)).toBe(alone);
        expect(decoded(row)).toContain(`[#12](${REPOSITORY}/pull/12 `);
      },
    );
    expect(rowsOf('Walls (#7)', 'Walls (#7)').map(seen)).toEqual([alone]);
  });

  it('has every title that is another one, also beside one that is the same', () => {
    ['measure walls', 'Measure walls (#7)', 'Measure walls and…', ''].forEach(
      (summary) =>
        expect(rowsOf(summary, 'Measure walls').map(seen)).toEqual([
          '(git-merge) Measure walls #12 merged 2 days ago',
        ]),
    );
    expect(rowsOf('Measure walls', 'Measure walls', 'Doors').map(seen)).toEqual(
      [
        '(git-merge) #12 merged 2 days ago',
        '(git-merge) Doors #9 merged 2 days ago',
      ],
    );
  });
});
