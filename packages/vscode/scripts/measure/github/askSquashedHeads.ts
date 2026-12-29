import type {
  createGithubClient,
  GithubFailure,
  GithubRepository,
  PullsAnswer,
} from '@plumbline/core/tools/github';
import type { Result } from '@plumbline/core/tools/git';

/** Squash-merged pull requests of cli/cli from 2023 to 2026, and the commit each one became. */
export const SQUASHED: ReadonlyMap<number, string> = new Map([
  [7487, '8741b648a64fa0ee9f35d794d4a8184ef6cfdec4'],
  [11364, '21b08bdd2090c4d503125976bdbc33748701e448'],
  [12836, 'ff8873da07e291dcbe7043e953a23ad3329ccf18'],
  [13209, '082f15a8fd1419d95d9296161d3203842f3c9794'],
  [13421, 'e60f00e30880079adefd258c388c642b1e97ddf6'],
]);

/**
 * Asks for the pull requests of the head commits of `SQUASHED`, one commit at a time by REST and
 * by GraphQL. No branch of the base repository holds such a commit, so this tells whether GitHub
 * still names the merged pull request for it.
 * @param onFailure - Called with every failure; the pull request then counts as not found.
 * @returns How many became the commit that is known here, and how many each way found.
 */
export async function askSquashedHeads(
  client: ReturnType<typeof createGithubClient>,
  repository: GithubRepository,
  onFailure: (failure: GithubFailure) => void,
  signal: AbortSignal,
) {
  const seen = { landedAsKnown: 0, restFound: 0, graphqlFound: 0 };
  const names = (
    answer: Result<PullsAnswer, GithubFailure>,
    asked: number,
  ): number => {
    if (!answer.ok) {
      onFailure(answer.error);
      return 0;
    }
    const pulls = answer.value.commits.flatMap((one) => one.pulls);
    return pulls.some(
      ({ number, state }) => number === asked && state === 'merged',
    )
      ? 1
      : 0;
  };
  for (const [number, landed] of SQUASHED) {
    const facts = await client.openedPull(repository, number, signal);
    signal.throwIfAborted();
    if (!facts.ok) {
      onFailure(facts.error);
      continue;
    }
    const { head, merge } = facts.value?.facts ?? {};
    if (head === undefined) {
      continue;
    }
    seen.landedAsKnown += merge === landed ? 1 : 0;
    const rest = await client.pullsOfCommit(repository, head, signal);
    seen.restFound += names(rest, number);
    const graphql = await client.pullsOfCommits(repository, [head], signal);
    seen.graphqlFound += names(graphql, number);
    signal.throwIfAborted();
  }
  return seen;
}
