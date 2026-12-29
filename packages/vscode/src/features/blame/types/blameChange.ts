import type { LineEdit } from '@plumbline/core/tools/blame-engine';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** What the blame tells of, to whoever shows something beside it. */
export type BlameChange =
  /** What is known of a document may be another now, or it is drawn again. */
  | { readonly kind: 'document'; readonly uri: string }
  /** The cursor is elsewhere, or something else is known of its line. */
  | { readonly kind: 'cursor' }
  /** Whole lines of a document were put in or taken out; told before `document`. */
  | {
      readonly kind: 'edit';
      readonly uri: string;
      readonly edits: readonly LineEdit[];
    }
  /** A repository may answer otherwise now; told before the blame itself reads it again. */
  | { readonly kind: 'repository'; readonly worktree: RepoWorktree }
  /** VS Code closed a document. */
  | { readonly kind: 'closed'; readonly uri: string };
