import type { GithubFailure } from '../../types/pulls';
import type { Changes } from '../../types/writing';
import type { QueryAnswer } from '../client/askQuery';
import type { Write } from '../client/sendWithToken';
import { asLimit } from '../http/asLimit';
import { classifyResponse } from '../http/classifyResponse';
import { graphqlFailure } from '../pulls/graphqlFailure';
import { parseJson } from '../pulls/parseJson';
import { buildWrite } from './buildWrite';
import { readWritten, type Written } from './readWritten';

/**
 * The reasons of a server that did nothing: it refused the request, or led to a place that was not followed. With 408 a
 * proxy on the way gave up, and GitHub can have done the work.
 */
const NOT_DONE = /^status-(?:3|4(?!08))/;

const isNotDone = (failure: GithubFailure) =>
  failure.kind === 'auth-required' ||
  failure.kind === 'rate-limited' ||
  (failure.kind === 'failed' && NOT_DONE.test(failure.reason));

/** Sends one request that writes, and tells what became of its parts. It is never repeated. */
export async function sendPart(
  write: Write,
  url: URL,
  pullRequestId: string,
  changes: Changes,
): Promise<Written> {
  /** What the answer said of each part, which the log is told as one failure. */
  let written: Written | undefined;
  const body = JSON.stringify(buildWrite(pullRequestId, changes));
  const answer = await write({ method: 'POST', url, body }, (response) => {
    const refused = classifyResponse(response);
    if (refused !== undefined) {
      return { ok: false, error: refused };
    }
    const parsed = (parseJson(response.body) ?? {}) as QueryAnswer;
    const failure = graphqlFailure(parsed.errors);
    // Only the error itself tells of a limit that nothing was done: the last request before one is done like any other.
    if (!parsed.data && failure?.kind === 'rate-limited') {
      return { ok: false, error: asLimit(failure, response) };
    }
    written = readWritten(parsed, changes);
    return written.failure === undefined
      ? { ok: true, value: undefined }
      : {
          ok: false,
          error: failure ?? { kind: 'failed', reason: 'malformed' },
        };
  });
  if (written !== undefined) {
    return written;
  }
  const isReview = changes.review !== undefined;
  return {
    arrived: { marks: [] },
    failure:
      !answer.ok && isNotDone(answer.error)
        ? { kind: 'not-sent', failure: answer.error }
        : { kind: 'unknown', isReview },
  };
}
