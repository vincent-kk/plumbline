import type { CommentVerdict } from '@plumbline/core/features/pull-request/diff';
import type {
  OpenedPull,
  PullListKind,
  PullReview,
} from '@plumbline/core/tools/github';

/** A file of a made-up pull request, with both of its texts; a side is missing where the file is not there. */
export interface MadeUpFile {
  readonly path: string;
  readonly oldPath?: string;
  readonly before?: string | Uint8Array;
  readonly after?: string | Uint8Array;
  readonly newMode?: string;
  /** What GitHub knows of it for the user; `unviewed` when omitted. */
  readonly viewed?: 'viewed' | 'unviewed' | 'dismissed';
  /** The changes of its comments alone, as the product would find them; none when omitted. */
  readonly verdict?: Omit<
    Extract<CommentVerdict, { readonly kind: 'judged' }>,
    'isHead'
  >;
}

/** A commit of a made-up pull request, with the files that it changes and their texts. */
export interface MadeUpCommit {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  /** How many days ago it was made. */
  readonly days: number;
  readonly files: readonly MadeUpFile[];
}

/** A made-up pull request. */
export interface MadeUpPull {
  readonly number: number;
  readonly title: string;
  readonly author: string;
  /** How many days ago it changed last. */
  readonly days: number;
  readonly state: PullListKind['state'];
  readonly branch: string;
  /** As GitHub makes HTML of it. */
  readonly body: string;
  readonly base: string;
  readonly head: string;
  readonly review: PullReview;
  /** Whether the user is asked to review it. */
  readonly isRequested?: true;
  /** Whether the user wrote it. */
  readonly isMine?: true;
  readonly files: readonly MadeUpFile[];
  /** The newest first. */
  readonly commits: readonly MadeUpCommit[];
  readonly threads?: OpenedPull['threads'];
}
