import type { Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { ChangePlace } from '#vscode/tools/revisions';
import type { LineStanding } from '#vscode/features/blame';

/** A commit to show. */
export interface CommitSubject {
  readonly kind: 'commit';
  readonly worktree: RepoWorktree;
  readonly commit: Sha;
  /** Whether blame passed over an ignored revision on the way to it. */
  readonly isIgnored?: boolean;
  /** Whether a shallow clone ends at it, so that the line it is shown for can be older. */
  readonly isCloneEnd?: boolean;
  /** The line that it is about, where the commit has it. */
  readonly place?: ChangePlace | undefined;
}

/** What the side bar is about, or what stands in the way of a commit. */
export type Subject =
  | CommitSubject
  | { readonly kind: 'none' }
  | Exclude<LineStanding, { readonly kind: 'commit' }>;
