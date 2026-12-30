import type { LineOrigin } from '@plumbline/tools/blame-engine/history';
import type { Sha } from '@plumbline/tools/git';
import type { LocatedFile, RepoWorktree } from '@plumbline/tools/repo';
import type { StatusText } from '../lib/rules/statusFor';

/** What is known of the commit of a line, or what stands in the way of one. */
export type LineStanding =
  | {
      readonly kind: 'commit';
      readonly worktree: RepoWorktree;
      readonly commit: Sha;
      /** Whether blame passed over an ignored revision on the way to it. */
      readonly isIgnored: boolean;
      /** Whether a shallow clone ends at the commit, so that the line can be older. */
      readonly isCloneEnd: boolean;
    }
  | { readonly kind: 'uncommitted' }
  /** The blame of the line has not arrived. */
  | { readonly kind: 'running' }
  | { readonly kind: 'status'; readonly status: StatusText }
  /** It has none, for this reason. */
  | { readonly kind: 'without'; readonly why: string };

/** The line of the cursor in a file of a repository. */
export interface CursorLine {
  /** The document, by URI. */
  readonly uri: string;
  /** Counted from 0. */
  readonly line: number;
  readonly file: LocatedFile;
  /** The `HEAD` of its blame, also of one that still runs; missing while it is not known. */
  readonly head?: Sha;
  readonly standing: LineStanding;
  /** Where its commit has the line; missing without a group of blame. */
  readonly origin?: LineOrigin;
}

/** What stands in for the history of a document whose `HEAD` is not known. */
export type StandIn =
  | { readonly kind: 'waiting' }
  | { readonly kind: 'note'; readonly text: string };
