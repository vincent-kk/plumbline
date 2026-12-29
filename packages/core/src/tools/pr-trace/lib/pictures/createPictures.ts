import type { CacheStore } from '#core/tools/cache-store';
import type { Sha } from '#core/tools/git';
import {
  type GithubRepository,
  noreplyPicture,
  repositoryName,
} from '#core/tools/github';
import type { CommitMemory, RepoWorktree } from '#core/tools/repo';
import { RETRY_AFTER_SECONDS } from '../../constants/traces';
import type { Author, ReadMails } from '../../types/authorPicture';
import type { TraceRecords } from '../records/createRecords';
import { isResting } from '../records/isResting';
import { authorKey } from './authorKey';
import { createMailMemory } from './createMailMemory';
import { readAuthorPicture } from './entry/readAuthorPicture';
import { writeAuthorPicture } from './entry/writeAuthorPicture';

/** What the pictures are found with. */
export interface PictureSources {
  readonly records: Pick<TraceRecords, 'get'>;
  /** Holds the mail addresses. */
  readonly mails: CommitMemory<string>;
  readonly store: CacheStore;
  /** Gives what reads the mail addresses of authors; nothing while the user wants no pictures. */
  readonly mailReader: () => ReadMails | undefined;
  /** Gives the time in Unix seconds. */
  readonly nowSeconds: () => number;
  /** Called when a picture may have become known without a change of a record. */
  readonly onChange: (wt: RepoWorktree) => void;
}

/** The pictures of the authors of commits, by what was seen in this window and stored by any. */
export interface Pictures {
  /**
   * Finds out who wrote commits, and what is stored of those authors. It asks GitHub nothing, and does nothing while the
   * user wants no pictures.
   */
  prepare(wt: RepoWorktree, commits: readonly Sha[]): Promise<void>;
  /** Call it when the record of a commit changed: its picture is that of its author. */
  learn(wt: RepoWorktree, commit: Sha): void;
  /**
   * Gives those of some commits whose request should ask for the picture too: one for each author
   * who is known, has no picture yet and was not given up; none in a repository that refuses it.
   */
  wanted(
    wt: RepoWorktree,
    repository: GithubRepository,
    commits: readonly Sha[],
  ): ReadonlySet<Sha>;
  /** Remembers that a repository refuses the way of asking that tells a picture, until everything is forgotten. */
  refuse(repository: GithubRepository): void;
  /**
   * Remembers that asking about a commit brought no picture, until everything is forgotten.
   * @param isAnswered - Whether GitHub said that there is none, which is stored.
   */
  giveUp(wt: RepoWorktree, commit: Sha, isAnswered: boolean): void;
  /** Gives who wrote a commit; `undefined` until its mail address was read and its host is known. */
  authorOf(wt: RepoWorktree, commit: Sha): Author | undefined;
  /** Gives the mail address of a commit's author in lowercase, once it was read. */
  mailOf(commit: Sha): string | undefined;
  /**
   * Tells whether an author has no picture and may be asked for alone: the user wants pictures, and GitHub has not said that there
   * is none. That a repository refused a number and its picture together does not count, or one failure of the server would last.
   */
  isMissing(author: Author): boolean;
  /** Keeps and stores the picture that GitHub told of an author, unless a commit of theirs told one before. */
  learnOf(author: Author, picture: string): void;
  /** Does for an author what `giveUp` does for that of a commit. */
  giveUpOf(author: Author, isAnswered: boolean): void;
  /** Gives the address of a picture without a size, or `undefined` for none. */
  get(wt: RepoWorktree, commit: Sha): string | undefined;
  /** Forgets the pictures, not the mail addresses, which do not come from GitHub, nor what is stored. */
  clear(): void;
}

/** Creates them; it sends nothing. */
export function createPictures(sources: PictureSources): Pictures {
  const { mailReader, nowSeconds, onChange, records, store } = sources;
  const byAuthor = new Map<string, string>();
  /** The authors who are not asked for with a number any more, and whether GitHub said that there is no picture. */
  const givenUp = new Map<string, boolean>();
  /** The authors whose picture a commit told; two commits can tell different ones, and the first one stays. */
  const told = new Set<string>();
  /** The repositories that refuse the way of asking that tells a picture. */
  const refusing = new Set<string>();
  /** The pictures the store has, as far as it was read; an author it has is looked up once. */
  const stored = new Map<string, Promise<string | undefined>>();
  /** Until when an author is not looked up again whom the store does not have; a new window looks before it can answer. */
  const missing = new Map<string, number>();
  const authorOf = (wt: RepoWorktree, commit: Sha): Author | undefined => {
    const { choice, authorHost } = records.get(wt, commit);
    const host = choice?.kind === 'chosen' ? choice.repository : authorHost;
    const email = mails.of(commit);
    return host && email ? { host, email } : undefined;
  };
  /** The user can turn the pictures off while something is on its way. */
  const isWanted = () => mailReader() !== undefined;
  const load = async (author: Author) => {
    if (!isWanted()) {
      return undefined;
    }
    const key = authorKey(author);
    const read = async () => {
      const found = await readAuthorPicture(store, author, nowSeconds());
      if (found?.picture !== undefined && !byAuthor.has(key)) {
        byAuthor.set(key, found.picture);
      } else if (found !== undefined && found.picture === undefined) {
        givenUp.set(key, true);
      } else if (found === undefined) {
        missing.set(key, nowSeconds() + RETRY_AFTER_SECONDS);
      }
      return found?.picture;
    };
    const until = missing.get(key);
    if (until !== undefined && !isResting(until, nowSeconds())) {
      missing.delete(key);
      stored.delete(key);
    }
    const loaded = stored.get(key) ?? read();
    stored.set(key, loaded);
    return loaded;
  };
  /** Stores what GitHub said, unless that is there already. */
  const save = async (author: Author, picture: string | undefined) => {
    const isKnown = picture !== undefined && (await load(author)) === picture;
    if (isWanted() && !isKnown) {
      stored.set(authorKey(author), Promise.resolve(picture));
      missing.delete(authorKey(author));
      await writeAuthorPicture(store, author, {
        ...(picture !== undefined && { picture }),
        askedAt: nowSeconds(),
      });
    }
  };
  const learnOf = (author: Author, picture: string) => {
    const key = authorKey(author);
    if (!told.has(key)) {
      byAuthor.set(key, picture);
      if (isWanted()) {
        told.add(key);
        void save(author, picture).catch(() => undefined);
      }
    }
  };
  const learn = (wt: RepoWorktree, commit: Sha) => {
    const picture = records.get(wt, commit).github?.picture;
    const author = authorOf(wt, commit);
    if (picture !== undefined && author !== undefined) {
      learnOf(author, picture);
    }
  };
  const giveUpOf = (author: Author, isAnswered: boolean) => {
    const key = authorKey(author);
    givenUp.set(key, isAnswered || givenUp.get(key) === true);
    if (isAnswered && !byAuthor.has(key)) {
      void save(author, undefined).catch(() => undefined);
    }
  };
  const mails = createMailMemory(mailReader, learn, sources.mails);
  /** The picture that the mail address of an author names by itself. */
  const namedBy = ({ email, host }: Author) => noreplyPicture(email, host);
  const pictureOf = (author: Author) =>
    namedBy(author) ?? byAuthor.get(authorKey(author));
  const get = (wt: RepoWorktree, commit: Sha) => {
    const author = authorOf(wt, commit);
    return (
      records.get(wt, commit).github?.picture ?? (author && pictureOf(author))
    );
  };
  const canTell = (repository: GithubRepository) =>
    isWanted() && !refusing.has(repositoryName(repository));
  return {
    prepare: async (wt, commits) => {
      if (!isWanted()) {
        return;
      }
      const seen = () => commits.map((commit) => get(wt, commit)).join();
      const before = seen();
      await mails.read(wt, commits);
      // An answer that came while the user wanted no pictures is not stored yet.
      commits.forEach((commit) => learn(wt, commit));
      const authors = commits
        .map((commit) => authorOf(wt, commit))
        .filter((one) => one !== undefined)
        .filter((author) => namedBy(author) === undefined);
      await Promise.all(authors.map(load));
      if (seen() !== before) {
        onChange(wt);
      }
    },
    learn,
    refuse: (repository) => {
      refusing.add(repositoryName(repository));
    },
    wanted: (wt, repository, commits) => {
      const byKey = new Map<string, Sha>();
      for (const commit of canTell(repository) ? commits : []) {
        const author = authorOf(wt, commit);
        const key = author && authorKey(author);
        if (
          key !== undefined &&
          !givenUp.has(key) &&
          !byKey.has(key) &&
          get(wt, commit) === undefined
        ) {
          byKey.set(key, commit);
        }
      }
      return new Set(byKey.values());
    },
    giveUp: (wt, commit, isAnswered) => {
      const author = authorOf(wt, commit);
      if (author !== undefined) {
        giveUpOf(author, isAnswered);
      }
    },
    giveUpOf,
    learnOf,
    authorOf,
    mailOf: (commit) => mails.of(commit),
    isMissing: (author) =>
      isWanted() &&
      pictureOf(author) === undefined &&
      givenUp.get(authorKey(author)) !== true,
    get,
    clear: () => {
      byAuthor.clear();
      givenUp.clear();
      stored.clear();
      missing.clear();
      told.clear();
      refusing.clear();
    },
  };
}
