import type { FileKind, TextPart } from '#vscode/tools/commit-facts';
import type { Sha } from '@plumbline/tools/git';
import type { PullWords } from '#vscode/tools/pull-words';

/** An icon with what it says. */
export interface Note {
  readonly icon: string;
  readonly text: string;
}

/** A pull request in `Commit Details`. */
export interface ShownPull extends Pick<
  PullWords,
  'name' | 'tail' | 'tip' | 'note'
> {
  /** Whether the reviewer can open it. */
  readonly canReview: boolean;
  readonly icon: string;
  /** Its state, which has a color of its own; missing while it is not known. */
  readonly state?: 'open' | 'closed' | 'merged';
  readonly number: number;
  readonly url?: string;
}

/** A commit as `Commit Details` tells of it, in plain texts. */
export interface ShownCommit {
  readonly kind: 'commit';
  /** Names what is shown; the page sends it back with each act. */
  readonly key: string;
  readonly commit: Sha;
  readonly author: string;
  readonly when: string;
  /** The picture of the author, to be drawn as it is; missing when the user wants none. */
  readonly picture?: string;
  /** The pull request that brought the commit, for the first row. */
  readonly brought?: ShownPull;
  readonly title: readonly TextPart[];
  /** The lines of the message below its title, without empty ones. */
  readonly body: readonly {
    readonly parts: readonly TextPart[];
    /** Whether an empty line stood before it. */
    readonly startsParagraph: boolean;
  }[];
  readonly isIgnored: boolean;
  readonly isOnGithub: boolean;
  /** Set where the branch graph tells of it, which has no button that leads there. */
  readonly isInGraph?: true;
  /** The changed files: by kind, their number alone, or why they are not counted. */
  readonly files?:
    | { readonly byKind: Readonly<Record<FileKind, number>> }
    | { readonly total: number }
    | { readonly note: Note };
  /** That the line can be older than the commit. It stands before the pull requests: the view is mostly too low for what is below them. */
  readonly doubt?: Note;
  readonly pulls: readonly ShownPull[];
  /** That there is no pull request, or another number that the history names. */
  readonly notes: readonly Note[];
  readonly circumstance?: Note & {
    readonly detail?: string;
    /** Shows the icon alone. */
    readonly isWaiting: boolean;
  };
  readonly canSignIn: boolean;
  readonly canLookUp: boolean;
  /** The commits that the message names, each once; a button of the page tells which by its place. */
  readonly named: readonly Sha[];
}

/** What `Commit Details` shows. */
export type DetailsModel =
  | ShownCommit
  | { readonly kind: 'empty' }
  | { readonly kind: 'waiting' }
  | ({ readonly kind: 'note' } & Note);
