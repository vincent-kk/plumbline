import { pullUrl, type GithubRepository } from '#core/tools/github';
import { SHOWN_PULLS_MAX } from '#core/tools/pr-trace/constants/traces';
import type { KnownPull } from '#core/tools/pr-trace/types/knownPull';
import type {
  PullDetail,
  PullTrace,
} from '#core/tools/pr-trace/types/pullTrace';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';

/** The time that tells most of a pull request in its state. */
const timeOf = ({ state, createdAt, closedAt, mergedAt }: KnownPull) =>
  ({ open: createdAt, closed: closedAt, merged: mergedAt })[state];

/** What a trace tells of a pull request; an unknown field is left out. */
function detailOf({ host }: GithubRepository, pull: KnownPull): PullDetail {
  const { number, repository, title, state } = pull;
  const at = timeOf(pull);
  return {
    number,
    url: pullUrl({ host, ...repository }, number),
    ...(title !== undefined && { title }),
    state,
    ...(at !== undefined && { at }),
  };
}

/**
 * Gives the pull requests a trace tells of: those GitHub named, or the one of the local rules
 * while it named none.
 * @param asked - The repository that is asked; its host serves the pages.
 */
export function pullDetails(
  { github, local }: TraceRecord,
  asked: GithubRepository | undefined,
): Pick<PullTrace, 'pulls'> {
  if (asked === undefined) {
    return {};
  }
  const { kind } = github?.choice ?? {};
  const isUnsaid =
    kind === undefined || kind === 'unknown-commit' || kind === 'incomplete';
  const answer = isUnsaid ? local?.answer : undefined;
  const own: readonly PullDetail[] =
    answer === undefined
      ? []
      : [{ number: answer.number, url: pullUrl(asked, answer.number) }];
  const said = isUnsaid ? [] : (github?.pulls ?? []);
  const pulls = [...own, ...said.map((pull) => detailOf(asked, pull))];
  return pulls.length === 0 ? {} : { pulls: pulls.slice(0, SHOWN_PULLS_MAX) };
}
