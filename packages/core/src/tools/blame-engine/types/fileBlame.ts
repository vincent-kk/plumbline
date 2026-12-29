import type { GIT_ERROR, GitError, Result, Sha } from '#core/tools/git';
import type { BlameKey, KeyError } from '#core/tools/key-memory';
import type { RepoWorktree } from '#core/tools/repo';
import type { BLAME_ERROR } from '../constants/errorKinds';
import type { BLAME_SOURCE } from '../constants/sources';
import type { IgnoreFileUse } from './blameSettings';

/** Consecutive final lines that blame gives one commit. */
export interface BlameGroup {
  /** The commit the lines come from; all zeros for lines that are not committed. */
  readonly commit: Sha;
  /** First line of the group in the commit's version of the file, counted from 1. */
  readonly origLine: number;
  /** First line of the group in the blamed file, counted from 1. */
  readonly finalLine: number;
  /** Lines in the group, at least one. */
  readonly count: number;
  /** The path in that commit, present only when it differs from the requested path. */
  readonly origPath?: Uint8Array;
  /** The commit is a boundary commit. */
  readonly boundary?: true;
  /** The commit before `commit` that `previous` names; absent for a root or boundary origin. */
  readonly previousCommit?: Sha;
  /** The path in `previousCommit`, present only when it differs from the requested path. */
  readonly previousPath?: Uint8Array;
  /** The lines changed in an ignored revision and were given to an earlier commit. */
  readonly ignored?: true;
  /** The lines changed in an ignored revision and no earlier commit could take them. */
  readonly unblamable?: true;
}

/** A file's line-to-commit table; it holds no names, mail, summaries or times. */
export interface FileBlame {
  /** Line count of the blamed content. */
  readonly lineCount: number;
  /** Groups in final line order, covering lines 1 to `lineCount` once. */
  readonly groups: readonly BlameGroup[];
}

/** Where an answer's table came from. */
export type BlameSource = (typeof BLAME_SOURCE)[keyof typeof BLAME_SOURCE];

/** A blame answer. */
export interface BlameAnswer {
  readonly blame: FileBlame;
  readonly source: BlameSource;
  /** The key, absent for a working tree blame. */
  readonly key?: BlameKey;
  /** How the table used the repository's ignore file; absent when none was considered. */
  readonly ignoreFile?: IgnoreFileUse;
  /**
   * The streamed table was not stored: it was made under an applied ignore file and
   * lacks git's line marks, so `blameWithMarks` stores the porcelain table (card `bl-7`).
   */
  readonly pendingStore?: true;
}

/** Why a file has no blame. */
export type BlameError =
  /** The output failed the strict check (card `bl-3`). */
  | { kind: typeof BLAME_ERROR.truncated }
  /** git finds no history for the path: it is not in `HEAD`, or not on the disk. */
  | { kind: typeof BLAME_ERROR.notBlameable }
  /**
   * A partial clone: blame waits for a user action (card `bl-10`). `missing` is the
   * object git named when a fetch-disabled blame lacked it.
   */
  | { kind: typeof BLAME_ERROR.deferredPartialClone; missing?: Sha }
  /** The user's fetch of missing objects failed; `reason` is the git failure's kind. */
  | { kind: typeof BLAME_ERROR.fetchFailed; reason: GitError['kind'] }
  /**
   * Any other failure of git or of the key. Missing data is left out, so that returning
   * it as it is does not compile: `asBlameError` says what it means for the repository.
   */
  | Exclude<KeyError, { kind: typeof GIT_ERROR.dataNotFetched }>;

/** Runs and stores blame (cards `bl-1` to `bl-6`, `km-3`, `km-4`). */
export interface BlameEngine {
  /**
   * The same requests for a file as a commit has it, which need no file on the disk and compare with none. What is remembered
   * of the files at `HEAD` stays.
   */
  readonly ofCommit: CommitBlame;
  /**
   * Blames `path` as the file stands: at `head` when the saved file equals `head`
   * (from the cache when it can), otherwise the working tree file. A blame at `head`
   * streams, and `onProgress` gets the groups as they arrive, in no line order, with
   * the file's line count (card `bl-2`).
   */
  blameFile(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    signal?: AbortSignal,
    onProgress?: (groups: readonly BlameGroup[], lineCount: number) => void,
  ): Promise<Result<BlameAnswer, BlameError>>;
  /**
   * Runs the porcelain blame at `head` that a `pendingStore` answer left, stores its
   * table with git's line marks under the current key, and answers it (card `bl-7`).
   * The lens runs it at the lowest priority.
   */
  blameWithMarks(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    signal?: AbortSignal,
  ): Promise<Result<BlameAnswer, BlameError>>;
  /**
   * Blames `path` at `head` again in the background and compares it with a cached
   * answer; a different table masks the path in this worktree.
   * @returns Whether the recheck found a difference.
   */
  recheck(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    signal?: AbortSignal,
  ): Promise<Result<boolean, BlameError>>;
  /**
   * The user's request in a partial clone (card `bl-10`): fetches what blaming `path`
   * needs, blames it, stores the result and unlocks the path for later requests. In
   * another repository it is `blameFile`.
   */
  fetchAndBlame(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    signal?: AbortSignal,
  ): Promise<Result<BlameAnswer, BlameError>>;
  /**
   * Blames `contents`, an edited document's unsaved text of `path`, with the chosen
   * options and without a revision (card `bl-11`). The answer is `unsaved`, has no key
   * and is never stored; a locked partial clone defers as `blameFile` does.
   */
  blameContents(
    wt: RepoWorktree,
    path: Uint8Array,
    contents: Uint8Array,
    signal?: AbortSignal,
  ): Promise<Result<BlameAnswer, BlameError>>;
}

/** What the screen shows of a commit; read per clone, never shared (card `bl-5`). */
export interface CommitInfo {
  /** The author name after the repository's mailmap. */
  readonly authorName: string;
  /** The author mail after the mailmap, without angle brackets. */
  readonly authorMail: string;
  /** Author time in Unix seconds. */
  readonly authorTime: number;
  /** The first line of the commit message. */
  readonly summary: string;
}

/** Reads and remembers commit display data per clone. */
export interface CommitInfoReader {
  /** Reads the commits not yet remembered with one `log` call; zero ids are skipped. */
  read(
    wt: RepoWorktree,
    commits: readonly Sha[],
  ): Promise<Result<Map<Sha, CommitInfo>, GitError>>;
}

/** What is asked for a file at a commit that is given; `head` is that commit. */
export type CommitBlame = Pick<
  BlameEngine,
  'blameFile' | 'blameWithMarks' | 'fetchAndBlame'
>;
