import { OBJECT_ID, type Result, type Sha } from '#core/tools/git';
import { MAX_PAGES, PULLS_PER_PAGE } from '../../constants/api';
import type {
  GithubFailure,
  PullRequestRef,
  PullsAnswer,
} from '../../types/pulls';
import type { RequestStop } from '../../types/requestStop';
import { classifyResponse } from '../http/classifyResponse';
import { parseJson } from '../pulls/parseJson';
import { readRestPulls } from '../pulls/readRestPulls';
import type { Endpoint } from './endpoint';

/** Whether a `Link` header names a further page. */
const NEXT_PAGE = /\brel="?next\b/i;

/** Whether a `Link` header is about pages at all, as on the last one. */
const PAGED = /\brel="?(?:first|prev|last)\b/i;

/** GitHub's words for a commit the repository does not have, with 404 or 422. */
const NO_SUCH_COMMIT = /No commit found/i;

const MALFORMED = {
  ok: false,
  error: { kind: 'failed', reason: 'malformed' },
} as const;

/**
 * Asks for the pull requests of one commit with REST, page after page while the `Link`
 * header names a next one, or, without a header about pages, while a page is full.
 * @param commit - A full commit id.
 * @returns The answer, or the failure of any request.
 * @throws TypeError (as a rejection) when `commit` is not a full object id, since it is
 *   part of the address.
 */
export async function askRest(
  { addresses, ask, repository }: Endpoint,
  commit: Sha,
  stop: RequestStop | undefined,
): Promise<Result<PullsAnswer, GithubFailure>> {
  if (!OBJECT_ID.test(commit)) {
    throw new TypeError('not a commit id');
  }
  const name = [repository.owner, repository.repo].map(encodeURIComponent);
  const address = `${addresses.rest}/repos/${name.join('/')}/commits/${commit}/pulls?per_page=${PULLS_PER_PAGE.rest}`;
  const pulls: PullRequestRef[] = [];
  let defaultBranch: string | undefined;
  let complete = false;
  for (let page = 1; page <= MAX_PAGES && !complete; page++) {
    const url = new URL(`${address}&page=${page}`);
    const answer = await ask({ method: 'GET', url }, stop, (response) => {
      const { status, headers, body } = response;
      if ((status === 404 || status === 422) && NO_SUCH_COMMIT.test(body)) {
        return { ok: true, value: undefined };
      }
      const error = classifyResponse(response);
      if (error !== undefined) {
        return { ok: false, error };
      }
      const page = readRestPulls(parseJson(body), repository);
      const link = String(headers.link);
      return page === undefined
        ? MALFORMED
        : { ok: true, value: { ...page, link } };
    });
    if (!answer.ok) {
      return answer;
    }
    const read = answer.value;
    if (read === undefined) {
      const commits = [{ commit, known: false, complete: true, pulls: [] }];
      return { ok: true, value: { commits } };
    }
    pulls.push(...read.pulls);
    defaultBranch ??= read.defaultBranch;
    const { link } = read;
    complete =
      !NEXT_PAGE.test(link) &&
      (read.pulls.length < PULLS_PER_PAGE.rest || PAGED.test(link));
  }
  return {
    ok: true,
    value: {
      commits: [{ commit, known: true, complete, pulls }],
      ...(defaultBranch === undefined ? {} : { defaultBranch }),
    },
  };
}
