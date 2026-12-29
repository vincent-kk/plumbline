import { judgeTitle } from '@plumbline/core/src/tools/pr-trace/lib/titles/judgeTitle';
import type { MergedRestPull } from '../../measure/github/anonymousPulls';

/** A commit whose title names a pull request. */
export interface TitledCommit {
  readonly commit: string;
  /** When it was written, in Unix seconds. */
  readonly authorTime: number;
  readonly number: number;
}

/**
 * Judges commits by the numbers in their titles as the extension does when GitHub names no pull
 * request, and counts how that fits what GitHub says of these pull requests. A commit that is the
 * one the merge made shows whether the time is right where the answer is known.
 * @param pulls - Merged pull requests, all of them from the lowest number given.
 */
export function countTitles(
  commits: readonly TitledCommit[],
  pulls: readonly MergedRestPull[],
) {
  const byNumber = new Map(pulls.map((pull) => [pull.number, pull]));
  const lowest = Math.min(...byNumber.keys());
  const counts = {
    /** The commit the merge made, by whether it was written at the time of the merge. */
    landed: { sameTime: 0, otherTime: 0 },
    /** Another commit than the one the merge made. */
    moved: { sameTime: 0, otherTime: 0 },
    /** The number is of an issue, of nothing, or of one that was not merged. */
    notMerged: 0,
    /** The number is below those that were read. */
    notRead: 0,
  };
  const repository = { owner: 'o', repo: 'r' };
  const none = {
    choice: { kind: 'none', certain: true },
    ...{ pulls: [], askedAt: 0 },
  } as const;
  for (const { commit, authorTime, number } of commits) {
    const pull = byNumber.get(number);
    if (number < lowest) {
      counts.notRead += 1;
    } else if (pull === undefined) {
      counts.notMerged += 1;
    } else {
      const mergedAt = Date.parse(pull.merged_at) / 1000;
      const named = { number, state: 'merged', mergedAt, repository } as const;
      const answer = {
        pulls: [{ ...named, baseRef: 'main' }],
        noPulls: [],
      };
      const judged = judgeTitle(none, { number, authorTime }, answer, true);
      const isSame =
        judged?.choice.kind === 'merged' &&
        judged.choice.fromTitle === 'same-time';
      const kind = pull.merge_commit_sha === commit ? 'landed' : 'moved';
      counts[kind][isSame ? 'sameTime' : 'otherTime'] += 1;
    }
  }
  return counts;
}
