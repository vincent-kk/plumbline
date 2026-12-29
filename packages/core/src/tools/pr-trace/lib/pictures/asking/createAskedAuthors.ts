import {
  type GithubRepository,
  repositoryName,
  waitFor,
  waitLeft,
  type Wait,
} from '#core/tools/github';
import { PICTURE_REST_SECONDS } from '#core/tools/pr-trace/constants/traces';
import type { Author } from '#core/tools/pr-trace/types/authorPicture';
import { authorKey } from '../authorKey';
import type { PicturesEnd } from './requestPictures';

/** A request for the pictures of some authors, which is on its way or waits to leave. */
export interface PictureRequest {
  readonly repository: GithubRepository;
  /** By their keys. */
  readonly authors: ReadonlySet<string>;
  /** Whether the end of a limit led to it. */
  readonly isRepeat: boolean;
  /** Ends what has not left yet. */
  readonly unsent: AbortController;
}

/** Whom GitHub is or was asked for, whatever commit, view or worktree led to it. */
export interface AskedAuthors {
  /** Whether nothing that was asked keeps an author from being asked for. */
  isFree(
    author: Author,
    repository: GithubRepository,
    isRepeat: boolean,
  ): boolean;
  /** Remembers a request; its authors are not free until it ended. */
  begin(request: PictureRequest): void;
  /** Forgets it again. After a failure the repository rests for a while. */
  end(request: PictureRequest, how: PicturesEnd['kind']): void;
  /** Ends what has not left yet of the requests that are for none of some authors. */
  keepOnly(authors: ReadonlySet<string>): void;
  /** Remembers that GitHub answered without a picture; no other commit of the author is tried. */
  giveUp(author: Author): void;
  clear(): void;
}

/**
 * Creates the memory, in which everybody is free.
 * @param nowSeconds - Gives the time in Unix seconds.
 */
export function createAskedAuthors(nowSeconds: () => number): AskedAuthors {
  const requests = new Set<PictureRequest>();
  const givenUp = new Set<string>();
  const resting = new Map<string, Wait>();
  /** The hosts whose last limit was met by a request that the end of a limit had led to. */
  const repeated = new Set<string>();
  return {
    isFree: (author, repository, isRepeat) => {
      const key = authorKey(author);
      const rest = resting.get(repositoryName(repository));
      return (
        !givenUp.has(key) &&
        ![...requests].some(({ authors }) => authors.has(key)) &&
        waitLeft(rest, nowSeconds()) === undefined &&
        !(isRepeat && repeated.has(repository.host))
      );
    },
    begin: (request) => void requests.add(request),
    end: (request, how) => {
      const { isRepeat, repository } = request;
      requests.delete(request);
      if (how === 'failed') {
        const rest = waitFor(PICTURE_REST_SECONDS, nowSeconds());
        resting.set(repositoryName(repository), rest);
      }
      if (how === 'limited' && isRepeat) {
        repeated.add(repository.host);
      } else {
        repeated.delete(repository.host);
      }
    },
    keepOnly: (authors) =>
      [...requests]
        .filter((one) => ![...one.authors].some((key) => authors.has(key)))
        .forEach(({ unsent }) => unsent.abort()),
    giveUp: (author) => void givenUp.add(authorKey(author)),
    clear: () => {
      requests.clear();
      givenUp.clear();
      resting.clear();
      repeated.clear();
    },
  };
}
