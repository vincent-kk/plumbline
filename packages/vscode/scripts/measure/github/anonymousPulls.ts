import type { Result } from '@plumbline/core/tools/git';
import type {
  GithubFailure,
  GithubRepository,
  PullFacts,
} from '@plumbline/core/tools/github';
import { API_HEADERS } from '@plumbline/core/src/tools/github/constants/api';
import { createSender } from '@plumbline/core/src/tools/github/lib/client/createSender';
import { classifyResponse } from '@plumbline/core/src/tools/github/lib/http/classifyResponse';
import { parseJson } from '@plumbline/core/src/tools/github/lib/pulls/parseJson';
import { readPullFacts } from '@plumbline/core/src/tools/github/lib/reviewer/readPullFacts';

/** A pull request as REST gives it, as far as it is read here. */
interface RestPull {
  readonly number?: unknown;
  readonly title?: unknown;
  readonly state?: unknown;
  readonly merged?: unknown;
  readonly merge_commit_sha?: unknown;
  readonly base?: { readonly ref?: unknown; readonly sha?: unknown };
  readonly head?: { readonly sha?: unknown };
  readonly changed_files?: unknown;
  readonly additions?: unknown;
  readonly deletions?: unknown;
}

/** A merged pull request of a REST list, as far as it is read here. */
export interface MergedRestPull {
  readonly number: number;
  readonly merged_at: string;
  readonly merge_commit_sha: string | null;
}

/** Puts a REST answer in the form of GraphQL, so that the extension's own reader checks it. */
const asGraphql = (pull: RestPull) => ({
  number: pull.number,
  title: pull.title,
  state: pull.merged === true ? 'MERGED' : String(pull.state).toUpperCase(),
  baseRefName: pull.base?.ref,
  baseRefOid: pull.base?.sha,
  headRefOid: pull.head?.sha,
  // Before the merge REST names a trial merge here.
  mergeCommit: pull.merged === true ? { oid: pull.merge_commit_sha } : null,
  changedFiles: pull.changed_files,
  additions: pull.additions,
  deletions: pull.deletions,
});

/**
 * Creates the questions about public pull requests that need no sign-in. They go through the
 * extension's own transport, start no `gh` and send no token. GitHub answers sixty an hour.
 * @param address - The REST address, without a slash at the end.
 * @param signal - Ends a running request.
 */
export function createAnonymousPulls(
  address: string,
  { owner, repo }: GithubRepository,
  signal: AbortSignal,
) {
  const sender = createSender();
  const ask = async (path: string): Promise<Result<unknown, GithubFailure>> => {
    const url = new URL(`${address}${path}`);
    const request = { method: 'GET', url, headers: API_HEADERS } as const;
    const answer = await sender.send(request, signal);
    if (!answer.ok) {
      return answer;
    }
    const error = classifyResponse(answer.value);
    return error === undefined
      ? { ok: true, value: parseJson(answer.value.body) }
      : { ok: false, error };
  };
  const mustAsk = async (path: string) => {
    const answer = await ask(path);
    signal.throwIfAborted();
    if (!answer.ok) {
      const { error } = answer;
      const why = 'reason' in error ? error.reason : error.kind;
      throw new Error(`GitHub did not answer: ${why}`);
    }
    return answer.value;
  };
  const pulls = `/repos/${owner}/${repo}/pulls`;
  return {
    /**
     * Asks how many requests are left, which itself counts as none.
     * @throws Error (as a rejection) when they are fewer than `needed`; it says when to try again.
     */
    requireLeft: async (needed: number): Promise<void> => {
      const { resources } = (await mustAsk('/rate_limit')) as {
        resources: { core: { remaining: number; reset: number } };
      };
      const { remaining, reset } = resources.core;
      if (remaining < needed) {
        throw new Error(
          `${needed} requests are needed and GitHub answers ${remaining} more without a sign-in; run this again after ${new Date(reset * 1000).toISOString()}`,
        );
      }
    },
    /** Gives the numbers of the open ones that changed last. */
    openNumbers: async (count: number): Promise<readonly number[]> => {
      const page = `state=open&sort=updated&direction=desc&per_page=${count}`;
      const listed = (await mustAsk(`${pulls}?${page}`)) as {
        number: number;
      }[];
      return listed.map(({ number }) => number);
    },
    /** Gives a page of a hundred closed ones that were merged, the newest number first. */
    mergedPulls: async (page: number): Promise<readonly MergedRestPull[]> => {
      const query = `state=closed&sort=created&direction=desc&per_page=100&page=${page}`;
      const listed = (await mustAsk(`${pulls}?${query}`)) as (Omit<
        MergedRestPull,
        'merged_at'
      > & { readonly merged_at: string | null })[];
      return listed.flatMap(({ merged_at, ...pull }) =>
        merged_at === null ? [] : { ...pull, merged_at },
      );
    },
    /** Gives what a diff needs, as the client of the extension does. */
    pullFacts: async (
      number: number,
    ): Promise<Result<PullFacts, GithubFailure>> => {
      const answer = await ask(`${pulls}/${number}`);
      if (!answer.ok) {
        return answer;
      }
      const pull = (answer.value ?? {}) as RestPull;
      const value = readPullFacts(asGraphql(pull), number);
      return value === undefined
        ? { ok: false, error: { kind: 'failed', reason: 'malformed' } }
        : { ok: true, value };
    },
  };
}
