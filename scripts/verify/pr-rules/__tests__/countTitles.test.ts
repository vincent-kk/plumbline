import { expect, it } from 'vitest';
import { countTitles } from '../countTitles';

it('counts each commit once, by its time and by whether the merge made it', () => {
  const at = Date.parse('2026-01-01T00:00:00Z') / 1000;
  const pulls = [12, 11].map((number) => ({
    number,
    merged_at: '2026-01-01T00:00:00Z',
    merge_commit_sha: `made-${number}`,
  }));
  const commit = (name: string, authorTime: number, number: number) => ({
    ...{ commit: name, authorTime, number },
  });
  expect(
    countTitles(
      [
        commit('made-12', at + 1, 12),
        commit('made-11', at + 900, 11),
        commit('other', at, 12),
        commit('later', at + 900, 12),
        commit('issue', at, 13),
        commit('old', at, 10),
      ],
      pulls,
    ),
  ).toEqual({
    landed: { sameTime: 1, otherTime: 1 },
    moved: { sameTime: 1, otherTime: 1 },
    notMerged: 1,
    notRead: 1,
  });
});
