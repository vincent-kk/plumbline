import type { Sha } from '#core/tools/git';
import type { GithubFailure, GithubRepository } from '#core/tools/github';
import { readTitles } from '../commits/readTitles';
import { readPullNumber } from '../rules/readPullNumber';
import type { TraceContext, TraceJob } from '../context/traceContext';
import { judgeTitle, type SaidOfCommit } from './judgeTitle';

/**
 * Looks at the titles of commits GitHub named no pull request for. GitHub does not know the pull
 * request of a commit that was rewritten after its merge, while the title still names it. All
 * numbers go in one request.
 * @param unnamed - The answers for these commits.
 * @param isContained - Whether the asked remote is known to contain the commits.
 * @param settle - Called with the answer to keep for each commit; not for one whose number could
 *   not be looked up.
 * @returns A failure that keeps other lookups from being answered too.
 */
export async function checkTitles(
  { runner, client }: Pick<TraceContext, 'runner' | 'client'>,
  { wt, signal, stop }: Pick<TraceJob, 'wt' | 'signal' | 'stop'>,
  repository: GithubRepository,
  unnamed: ReadonlyMap<Sha, SaidOfCommit>,
  isContained: boolean,
  settle: (commit: Sha, said: SaidOfCommit) => void,
): Promise<GithubFailure | undefined> {
  const titles = await readTitles(runner, wt, [...unnamed.keys()], signal);
  if (!titles.ok) {
    return undefined;
  }
  const open: { commit: Sha; number: number; authorTime: number }[] = [];
  for (const [commit, said] of unnamed) {
    const { title = '', authorTime = 0 } = titles.value.get(commit) ?? {};
    const number = readPullNumber(title);
    if (number === undefined || said.pulls.some((p) => p.number === number)) {
      settle(commit, said);
    } else {
      open.push({ commit, number, authorTime });
    }
  }
  if (open.length === 0) {
    return undefined;
  }
  const numbers = [...new Set(open.map(({ number }) => number))];
  const answer = await client.pullsByNumber(repository, numbers, stop);
  if (!answer.ok) {
    return answer.error.kind === 'failed' ? undefined : answer.error;
  }
  for (const { commit, number, authorTime } of open) {
    const said = unnamed.get(commit);
    const judged =
      said &&
      judgeTitle(said, { number, authorTime }, answer.value, isContained);
    if (judged !== undefined) {
      settle(commit, judged);
    }
  }
  return undefined;
}
