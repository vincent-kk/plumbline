import type { GithubClient } from '#core/tools/github';
import { REWRITTEN_WITHIN_SECONDS } from '../../constants/traces';
import type { TraceRecord } from '../../types/traceRecord';
import { isMerged } from '../entry/isMerged';

/** What GitHub said about one commit. */
export type SaidOfCommit = Omit<
  NonNullable<TraceRecord['github']>,
  'isStored' | 'isCurrent'
>;

/** What GitHub said about some numbers. */
type SaidOfNumbers = Extract<
  Awaited<ReturnType<GithubClient['pullsByNumber']>>,
  { ok: true }
>['value'];

/**
 * Judges a commit GitHub named no merged pull request for by the number in its title.
 * @param said - That answer.
 * @param title - The number in the title, and when the commit was written, in Unix seconds. A
 *   squash merge writes it at the moment of the merge, and rewriting the history keeps it.
 * @param isContained - Whether the asked remote is known to contain the commit. Without it another
 *   repository may have given the number, so only the same time makes it sure.
 * @returns The answer to keep, or `undefined` when GitHub did not say what the number is.
 */
export function judgeTitle(
  said: SaidOfCommit,
  {
    number,
    authorTime,
  }: { readonly number: number; readonly authorTime: number },
  { pulls, noPulls }: SaidOfNumbers,
  isContained: boolean,
): SaidOfCommit | undefined {
  if (noPulls.includes(number)) {
    const certain = said.choice.kind === 'none' && said.choice.certain;
    return { ...said, choice: { kind: 'none', certain, refuted: number } };
  }
  const pull = pulls.find((one) => one.number === number);
  if (pull === undefined || !isMerged(pull)) {
    return pull && said;
  }
  const { mergedAt, repository } = pull;
  const isSameTime =
    Math.abs(authorTime - mergedAt) <= REWRITTEN_WITHIN_SECONDS;
  return {
    ...said,
    choice: {
      ...{ kind: 'merged', number, mergedAt, repository },
      certain: isContained || isSameTime,
      fromTitle: isSameTime ? 'same-time' : 'other-time',
    },
    pulls: [pull, ...said.pulls],
  };
}
