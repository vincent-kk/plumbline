import type { Sha } from '#core/tools/git';
import type {
  CommitPulls,
  GithubClient,
  GithubFailure,
  GithubRepository,
  PullsAnswer,
} from '#core/tools/github';
import type { Author } from '#core/tools/pr-trace/types/authorPicture';
import { createPullsLookup } from '../../lookup/createPullsLookup';

/** The one way of asking that tells a picture. */
export type PictureClient = Pick<GithubClient, 'pullsOfCommits'>;

/** What stands for REST, by which a lookup asks again for the number that GraphQL refused: it tells no picture. */
const NOT_BY_REST = {
  ok: false,
  error: { kind: 'failed', reason: 'no-picture' },
} as const;

/** Whom a repository is asked for. */
export interface PicturedAuthors {
  readonly repository: GithubRepository;
  /** By the commit that is asked about, one of each. */
  readonly authors: ReadonlyMap<Sha, Author>;
}

/** What kept GitHub from answering for all: a limit, or a failure; nothing when only `unsent` did. */
export type PicturesEnd =
  | { readonly kind: 'limited'; readonly failure: GithubFailure }
  | { readonly kind: 'failed' | 'done' };

/**
 * Asks GitHub about commits for the pictures of their authors alone. Each call has a lookup of its own, because what a
 * lookup remembers of failures decides how the next numbers are asked for.
 * @param onAnswer - Called with what GitHub said of an author's commit, as it comes.
 * @param stop - Ends it: at any time, or what has not left yet.
 */
export async function requestPictures(
  client: PictureClient,
  { authors, repository }: PicturedAuthors,
  onAnswer: (author: Author, said: CommitPulls) => void,
  stop: { readonly signal: AbortSignal; readonly unsent: AbortSignal },
): Promise<PicturesEnd> {
  /** When the request after a failed one is ended before it leaves, the lookup tells only of that. */
  let hasFailed = false;
  const lookup = createPullsLookup({
    pullsOfCommit: () => Promise.resolve(NOT_BY_REST),
    pullsOfCommits: async (...all) => {
      const answer = await client.pullsOfCommits(...all);
      hasFailed ||= !answer.ok && answer.error.kind !== 'cancelled';
      return answer;
    },
  });
  const left = new Map(authors);
  const take = ({ commits }: PullsAnswer) =>
    commits.forEach((said) => {
      const author = left.get(said.commit);
      if (author !== undefined && left.delete(said.commit)) {
        onAnswer(author, said);
      }
    });
  const failure = await lookup(repository, [...authors.keys()], take, stop, {
    commits: new Set(authors.keys()),
    // The repository rests then, and the numbers find out by themselves.
    onRefused: () => undefined,
  });
  if (failure?.kind === 'rate-limited') {
    return { kind: 'limited', failure };
  }
  const isCut = left.size > 0 && (hasFailed || !stop.unsent.aborted);
  return { kind: isCut ? 'failed' : 'done' };
}
