import type { Sha } from '#core/tools/git';
import {
  type CommitPulls,
  type GithubRepository,
  repositoryName,
} from '#core/tools/github';
import type { RepoWorktree } from '#core/tools/repo';
import type { Author } from '../../types/authorPicture';
import type { CommitsOf } from '../../types/commitsOf';
import type { TraceContext } from '../context/traceContext';
import { createAskedAuthors } from './asking/createAskedAuthors';
import { createPictureNews } from './asking/createPictureNews';
import { findPushed } from './asking/findPushed';
import {
  requestPictures,
  type PictureClient,
  type PicturedAuthors,
} from './asking/requestPictures';
import { authorKey } from './authorKey';

/** What the pictures are asked for with. */
export interface PictureAskerOptions {
  readonly context: Pick<
    TraceContext,
    'mayAsk' | 'nowSeconds' | 'pauses' | 'pictures' | 'reach' | 'records'
  >;
  readonly client: PictureClient;
  /** Gives the commits of the views that show authors now. */
  readonly shown: () => readonly CommitsOf[];
  /** Gives the commits whose numbers are being looked up on GitHub; `look` is called when each lookup ends. */
  readonly lookedUp: () => readonly CommitsOf[];
  /** Called with a worktree that shows an author whose picture became known. */
  readonly onChange: (wt: RepoWorktree) => void;
  /** Called when a request ended, by which a limit can have begun. */
  readonly onEnd: () => void;
}

/** Asks GitHub for the pictures of the authors on the screen, and for nothing else. */
export interface PictureAsker {
  /**
   * Asks for the authors who have no picture, once it is known what is stored of them. Call it when something may have
   * been learned of them.
   * @param isRepeat - Whether the end of a limit led to it; a limit that its request meets leads to no other one.
   */
  look(isRepeat?: boolean): Promise<void>;
  /** Drops what has not left yet and is for no author on the screen. Call it when a view shows something else. */
  viewsChanged(): void;
  /** Ends all requests and forgets whom it asked for. */
  clear(): void;
}

/** Creates it. It changes no record of a commit, and what it remembers is of authors. */
export function createPictureAsker(options: PictureAskerOptions): PictureAsker {
  const { client, context, lookedUp, onChange, onEnd, shown } = options;
  const { mayAsk, nowSeconds, pauses, pictures, reach, records } = context;
  const asked = createAskedAuthors(nowSeconds);
  const news = createPictureNews(pictures, onChange);
  let ending = new AbortController();

  /** Gives a commit's author and the repository to ask, unless the picture is known or may not be asked for now. */
  const missingAt = (wt: RepoWorktree, commit: Sha, isRepeat: boolean) => {
    const { choice } = records.get(wt, commit);
    const author = pictures.authorOf(wt, commit);
    if (choice?.kind !== 'chosen' || author === undefined || !mayAsk()) {
      return undefined;
    }
    const { repository } = choice;
    return pictures.isMissing(author) &&
      asked.isFree(author, repository, isRepeat) &&
      pauses.find(repository) === undefined
      ? { author, repository }
      : undefined;
  };
  const authorsShown = () =>
    new Set(
      shown()
        .flatMap(({ commits, wt }) =>
          commits.map((commit) => pictures.authorOf(wt, commit)),
        )
        .filter((author) => author !== undefined)
        .map(authorKey),
    );
  /** Chooses a commit for each author who is still shown and is in no lookup of a number, by repository. */
  const choose = (pushed: readonly CommitsOf[], isRepeat: boolean) => {
    const open = authorsShown();
    const busy = new Set(
      lookedUp().flatMap(({ commits }) => commits.map(pictures.mailOf)),
    );
    const byName = new Map<
      string,
      { repository: GithubRepository; authors: Map<Sha, Author> }
    >();
    for (const { commits, wt } of pushed) {
      for (const commit of commits) {
        const found = missingAt(wt, commit, isRepeat);
        // A commit that is looked up may have no host yet, so the mail address alone counts.
        if (
          found !== undefined &&
          !busy.has(found.author.email) &&
          open.delete(authorKey(found.author))
        ) {
          const { author, repository } = found;
          const name = repositoryName(repository);
          const authors = byName.get(name)?.authors ?? new Map<Sha, Author>();
          byName.set(name, {
            repository,
            authors: authors.set(commit, author),
          });
        }
      }
    }
    return [...byName.values()];
  };
  const take = (
    author: Author,
    { authorPicture, isPictureRefused, known }: CommitPulls,
  ) => {
    if (authorPicture !== undefined) {
      pictures.learnOf(author, authorPicture);
    } else {
      asked.giveUp(author);
      if (known) {
        pictures.giveUpOf(author, isPictureRefused !== true);
      }
    }
    news.tell();
  };
  const send = async (whom: PicturedAuthors, isRepeat: boolean) => {
    const { authors, repository } = whom;
    const { signal } = ending;
    const unsent = new AbortController();
    const keys = new Set([...authors.values()].map(authorKey));
    const request = { repository, authors: keys, isRepeat, unsent };
    asked.begin(request);
    /** Many authors take several requests, and the user can turn the lookups or the pictures off between two of them. */
    const going: PictureClient = {
      pullsOfCommits: (...all) => {
        if (!mayAsk() || ![...authors.values()].some(pictures.isMissing)) {
          unsent.abort();
        }
        return client.pullsOfCommits(...all);
      },
    };
    const end = await requestPictures(
      going,
      whom,
      (author, said) => signal.aborted || take(author, said),
      { signal, unsent: unsent.signal },
    );
    if (signal.aborted) {
      return;
    }
    asked.end(request, end.kind);
    if (end.kind === 'limited') {
      // Whether the numbers may be asked for again at its end stays as it is: a limit of the pictures is none they met.
      const isMarked = !pauses.mayRepeat(repository);
      pauses.start(repository, end.failure, isMarked);
    }
    onEnd();
    void look(isRepeat);
  };
  const look = async (isRepeat = false) => {
    const { signal } = ending;
    const places = shown();
    const busy = lookedUp();
    // At the end of a limit the numbers go first, so that they meet the next one as if they were alone.
    if (places.length === 0 || (isRepeat && busy.length > 0)) {
      return;
    }
    const all = [...places, ...busy];
    await Promise.all(
      all.map(({ commits, wt }) => pictures.prepare(wt, commits)),
    );
    news.follow(shown());
    const missing = places.map(({ commits, wt }) => ({
      wt,
      commits: commits.filter((one) => missingAt(wt, one, isRepeat)),
    }));
    const pushed = await findPushed(reach, missing, signal);
    const prepared = new Set(all.flatMap(({ commits }) => commits));
    const isOther = lookedUp()
      .flatMap(({ commits }) => commits)
      .some((commit) => !prepared.has(commit));
    // Whose commit a lookup is about that began meanwhile is not known here; its end leads to another look.
    if (!isOther && !signal.aborted) {
      choose(pushed, isRepeat).forEach((whom) => void send(whom, isRepeat));
    }
  };
  return {
    look,
    viewsChanged: () => asked.keepOnly(authorsShown()),
    clear: () => {
      ending.abort();
      ending = new AbortController();
      asked.clear();
    },
  };
}
