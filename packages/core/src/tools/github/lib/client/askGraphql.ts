import type { Result, Sha } from '#core/tools/git';
import { MAX_PAGES } from '../../constants/api';
import type {
  CommitPulls,
  GithubFailure,
  PullsAnswer,
} from '../../types/pulls';
import type { RequestStop } from '../../types/requestStop';
import { asLimit } from '../http/asLimit';
import { classifyResponse } from '../http/classifyResponse';
import { buildPullsQuery, type AskedCommit } from '../pulls/buildPullsQuery';
import { parseJson } from '../pulls/parseJson';
import { readGraphqlPulls } from '../pulls/readGraphqlPulls';
import type { Endpoint } from './endpoint';

/**
 * Asks for the pull requests of several commits with GraphQL: one request, and further
 * ones only for the commits whose pull requests did not fit in a page.
 * @param commits - Full commit ids; an id given twice is asked once.
 * @returns One answer per commit, or the failure of any request.
 * @throws TypeError (as a rejection) for an id that is not a full object id.
 */
export async function askGraphql(
  { addresses, ask, repository }: Endpoint,
  commits: readonly Sha[],
  stop: RequestStop | undefined,
): Promise<Result<PullsAnswer, GithubFailure>> {
  const url = new URL(addresses.graphql);
  const found = new Map<Sha, CommitPulls>();
  let defaultBranch: string | undefined;
  let asked: AskedCommit[] = [...new Set(commits)].map((commit) => ({
    commit,
  }));
  for (let page = 1; page <= MAX_PAGES && asked.length > 0; page++) {
    const body = buildPullsQuery(repository, asked);
    const request = { method: 'POST', url, body } as const;
    const count = asked.length;
    const answer = await ask(request, stop, (response) => {
      const refused = classifyResponse(response);
      if (refused !== undefined) {
        return { ok: false, error: refused };
      }
      const read = readGraphqlPulls(
        parseJson(response.body),
        count,
        repository,
      );
      return 'kind' in read
        ? { ok: false, error: asLimit(read, response) }
        : { ok: true, value: read };
    });
    if (!answer.ok) {
      return answer;
    }
    const read = answer.value;
    defaultBranch ??= read.defaultBranch;
    const unfinished: AskedCommit[] = [];
    read.pages.forEach(({ next, ...page }, index) => {
      const commit = asked[index]?.commit ?? '';
      const before = found.get(commit)?.pulls ?? [];
      const complete = next === undefined;
      found.set(commit, {
        ...page,
        commit,
        complete,
        pulls: [...before, ...page.pulls],
      });
      if (!complete) {
        unfinished.push({ commit, after: next });
      }
    });
    asked = unfinished;
  }
  const value: PullsAnswer = {
    commits: [...found.values()],
    ...(defaultBranch === undefined ? {} : { defaultBranch }),
  };
  return { ok: true, value };
}
