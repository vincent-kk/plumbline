import type { RepoWorktree } from '@plumbline/tools/repo';
import type { CommitSpan } from './comparison';
import type { ChangedFile } from './pullDiff';

/** Lines counted from 0; `end` is the first one after them. */
export interface LineRange {
  readonly start: number;
  readonly end: number;
}

/** One change of a file: the removed lines of its old side, and the added ones of its new side. */
export interface Change {
  readonly base: LineRange;
  readonly head: LineRange;
}

/**
 * Why nothing is known of the comments of a file: no parser for its language, an error in its syntax, its size, or a
 * content that could not be read. The last also stands for a call that was cancelled.
 */
export type Unjudged = 'language' | 'syntax' | 'size' | 'unread';

export interface NotJudged {
  readonly kind: 'not-judged';
  readonly why: Unjudged;
}

/** The changes of one file that are in comments alone. */
export interface JudgedChanges {
  readonly kind: 'judged';
  /**
   * The changes of comments alone, in their order. A side without lines is empty, at the place where they would be.
   * Lines around a change are not among them, nor is a change with a directive such as `eslint-disable`.
   */
  readonly changes: readonly Change[];
  /**
   * Every change of the file is one of these, and nothing else of it changed. Not so for a file that was added,
   * deleted or renamed, or without a changed line.
   */
  readonly isCommentsOnly: boolean;
}

/** What is known of the comments of one file. */
export type CommentVerdict =
  | (JudgedChanges & {
      /**
       * Tells whether a text is the new one that was judged. In another text the same numbers are other lines. A byte
       * order mark and the kind of the line ends make no other text.
       */
      readonly isHead: (text: string) => boolean;
    })
  | NotJudged;

/** Both sides of a file without their comments. */
export interface WithoutComments {
  readonly kind: 'stripped';
  readonly base: string;
  readonly head: string;
  /** For each line of `base`, counted from 0, the one that it is in the file. */
  readonly baseLines: readonly number[];
  /** The same for `head`. */
  readonly headLines: readonly number[];
  /** Neither side had a comment to leave out, so that both texts are those of the file. */
  readonly isWhole: boolean;
}

/** Judges the comments of changed files. No call throws, and a file that is asked for again is answered at once. */
export interface CommentJudge {
  judge(
    wt: RepoWorktree,
    file: ChangedFile,
    signal: AbortSignal,
  ): Promise<CommentVerdict>;
  /**
   * Judges the files of one diff with few calls of git. They wait for a file that `judge` is asked for.
   * @param span - The commits whose diff the files are from.
   * @returns What `judge` gives for each, in the order of the files.
   */
  judgeAll(
    wt: RepoWorktree,
    span: CommitSpan,
    files: readonly ChangedFile[],
    signal: AbortSignal,
  ): Promise<readonly CommentVerdict[]>;
  /** Gives both texts without the lines of comments and without the comments behind code; directives stay. */
  withoutComments(
    wt: RepoWorktree,
    file: ChangedFile,
    signal: AbortSignal,
  ): Promise<WithoutComments | NotJudged>;
  /** Ends the thread of the compiler; calls that wait are answered as not judged. */
  dispose(): void;
}
