import type { PullRequestRef } from '../../types/pulls';
import type { GithubRepository } from '../../types/remote';
import { isPullNumber } from './isPullNumber';
import { readBranchName } from './readBranchName';
import { readFullName } from './readFullName';
import { readPullExtras } from './readPullExtras';

/** The parts of a REST pull request this module reads; none is trusted to be there. */
interface RestPull {
  readonly number?: unknown;
  readonly state?: unknown;
  readonly merged_at?: unknown;
  readonly title?: unknown;
  readonly created_at?: unknown;
  readonly closed_at?: unknown;
  readonly base?: {
    readonly ref?: unknown;
    readonly repo?: {
      readonly full_name?: unknown;
      readonly default_branch?: unknown;
    } | null;
  };
}

/** One page of pull requests. */
export interface PullsPage {
  readonly pulls: readonly PullRequestRef[];
  /** The asked repository's default branch, when an entry lives there. */
  readonly defaultBranch?: string;
}

/** Reads one entry, or `undefined` when a needed field is missing or of another type. */
function readPull(pull: RestPull): PullRequestRef | undefined {
  const { number, state, merged_at: merged, base } = pull;
  const repository = readFullName(base?.repo?.full_name);
  const mergedAt = Date.parse(String(merged)) / 1000;
  if (
    !isPullNumber(number) ||
    (state !== 'open' && state !== 'closed') ||
    typeof base?.ref !== 'string' ||
    repository === undefined ||
    (merged !== null && !Number.isFinite(mergedAt))
  ) {
    return undefined;
  }
  const extras = readPullExtras(pull.title, pull.created_at, pull.closed_at);
  const shared = { number, baseRef: base.ref, repository, ...extras };
  return merged === null
    ? { ...shared, state }
    : { ...shared, state: 'merged', mergedAt };
}

/**
 * Reads the body of `GET /repos/{owner}/{repo}/commits/{sha}/pulls`.
 * @param body - The parsed JSON.
 * @param asked - The repository asked; a pull request can live in its upstream.
 * @returns The page, or `undefined` when the body is not a list of pull requests.
 */
export function readRestPulls(
  body: unknown,
  asked: GithubRepository,
): PullsPage | undefined {
  if (!Array.isArray(body)) {
    return undefined;
  }
  const entries: readonly (RestPull | null)[] = body;
  const pulls = entries.map((entry) => readPull(entry ?? {}));
  if (!pulls.every((pull) => pull !== undefined)) {
    return undefined;
  }
  const askedName = `${asked.owner}/${asked.repo}`.toLowerCase();
  const own = entries
    .map((entry) => entry?.base?.repo)
    .find((repo) => String(repo?.full_name).toLowerCase() === askedName);
  const defaultBranch = readBranchName(own?.default_branch);
  return { pulls, ...(defaultBranch !== undefined && { defaultBranch }) };
}
