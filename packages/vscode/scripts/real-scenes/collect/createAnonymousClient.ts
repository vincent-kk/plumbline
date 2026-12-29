import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Result } from '@plumbline/core/tools/git';
import type { GithubClient, GithubFailure } from '@plumbline/core/tools/github';
import {
  API_HEADERS,
  GITHUB_API,
} from '@plumbline/core/src/tools/github/constants/api';
import { askRest } from '@plumbline/core/src/tools/github/lib/client/askRest';
import { createSender } from '@plumbline/core/src/tools/github/lib/client/createSender';
import type { Ask } from '@plumbline/core/src/tools/github/lib/client/sendWithToken';
import type { ApiResponse } from '@plumbline/core/tools/https-request';
import { classifyResponse } from '@plumbline/core/src/tools/github/lib/http/classifyResponse';
import { parseJson } from '@plumbline/core/src/tools/github/lib/pulls/parseJson';
import { readRestPulls } from '@plumbline/core/src/tools/github/lib/pulls/readRestPulls';

/** The answers that stay true and are kept. */
const KEPT = [200, 404, 422];
const NOT_FOUND = 404;

/** What is kept of a pull request: only what the extension reads. */
const lean = (pull: Record<string, unknown>) => {
  const { number, title, state, merged_at, created_at, closed_at } = pull;
  const { ref, repo } = pull.base as { ref: string; repo: RestRepo | null };
  const { full_name, default_branch } = repo ?? {};
  return {
    ...{ number, title, state, merged_at, created_at, closed_at },
    base: { ref, repo: repo && { full_name, default_branch } },
  };
};
interface RestRepo {
  readonly full_name: string;
  readonly default_branch: string;
}

/**
 * Creates a client that asks GitHub's REST API without a sign-in and reads the answers with the
 * code of the extension. It keeps the answers in a folder, since GitHub gives only sixty an hour.
 * @returns The questions the lookups of pull requests ask, and how many requests were sent.
 */
export function createAnonymousClient(folder: string) {
  fs.mkdirSync(folder, { recursive: true });
  const sender = createSender();
  let sent = 0;
  const load = async (
    request: Parameters<Ask>[0],
    signal: Parameters<Ask>[1],
  ): Promise<Result<ApiResponse, GithubFailure>> => {
    const name = createHash('sha256').update(request.url.href).digest('hex');
    const file = path.join(folder, `${name.slice(0, 24)}.json`);
    if (fs.existsSync(file)) {
      const value = JSON.parse(fs.readFileSync(file, 'utf8')) as ApiResponse;
      return { ok: true, value };
    }
    sent += 1;
    const headers = API_HEADERS;
    const answer = await sender.send({ ...request, headers }, signal);
    if (!answer.ok || !KEPT.includes(answer.value.status)) {
      return answer;
    }
    const { status, body } = answer.value;
    const { link } = answer.value.headers;
    const parsed = parseJson(body);
    const kept =
      status !== 200
        ? parsed
        : Array.isArray(parsed)
          ? parsed.map(lean)
          : lean(parsed as Record<string, unknown>);
    const value = {
      ...{ status, body: JSON.stringify(kept) },
      headers: link === undefined ? {} : { link },
    };
    fs.writeFileSync(file, JSON.stringify(value));
    return { ok: true, value };
  };
  const ask: Ask = async (request, signal, read) => {
    const loaded = await load(request, signal);
    // Without a sign-in nothing can be written.
    const write = async () =>
      ({ ok: false, error: { kind: 'auth-required' } }) as const;
    return loaded.ok ? read(loaded.value, write) : loaded;
  };
  const { rest } = GITHUB_API;
  const client: Pick<
    GithubClient,
    'pullsOfCommit' | 'pullsOfCommits' | 'pullsByNumber'
  > = {
    pullsOfCommit: (repository, commit, signal) =>
      askRest({ addresses: GITHUB_API, ask, repository }, commit, signal),
    pullsOfCommits: async (repository, commits, signal) => {
      const answers = [];
      for (const commit of commits) {
        const answer = await askRest(
          { addresses: GITHUB_API, ask, repository },
          commit,
          signal,
        );
        if (!answer.ok) {
          return answer;
        }
        answers.push(...answer.value.commits);
      }
      return { ok: true, value: { commits: answers } };
    },
    pullsByNumber: async (repository, numbers, signal) => {
      const { owner, repo } = repository;
      const pulls = [];
      const noPulls: number[] = [];
      for (const number of numbers) {
        const url = new URL(`${rest}/repos/${owner}/${repo}/pulls/${number}`);
        const answer = await load({ method: 'GET', url }, signal);
        if (!answer.ok) {
          return answer;
        }
        if (answer.value.status === NOT_FOUND) {
          noPulls.push(number);
          continue;
        }
        const error = classifyResponse(answer.value);
        if (error !== undefined) {
          return { ok: false, error };
        }
        const read = readRestPulls([parseJson(answer.value.body)], repository);
        pulls.push(...(read?.pulls ?? []));
      }
      return { ok: true, value: { pulls, noPulls } };
    },
  };
  return { client, sent: () => sent };
}
