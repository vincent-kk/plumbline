import type { Sha } from '@tools/git';
import type { RepoWorktree } from '@tools/repo';
import type { ChangePlace } from '@tools/revisions';
import type { LineStanding } from '@apps/blame';

/** A commit to show. */
export interface CommitSubject {
  readonly kind: 'commit';
  readonly worktree: RepoWorktree;
  readonly commit: Sha;
  /** Whether blame passed over an ignored revision on the way to it. */
  readonly isIgnored?: boolean;
  /** The line that it is about, where the commit has it. */
  readonly place?: ChangePlace | undefined;
}

/** What the side bar is about, or what stands in the way of a commit. */
export type Subject =
  | CommitSubject
  | { readonly kind: 'none' }
  | Exclude<LineStanding, { readonly kind: 'commit' }>;
