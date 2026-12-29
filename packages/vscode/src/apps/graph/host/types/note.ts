import type { Sha } from '@plumbline/core/tools/git';

/** An operation that a button beside a note begins. */
export type NoteOperation =
  | { readonly kind: 'operation'; readonly operation: 'fetch' }
  /** Removes the name here of a branch that its remote has no more. */
  | {
      readonly kind: 'operation';
      readonly operation: 'forget-remote-branch';
      readonly ref: string;
      readonly commit: Sha;
    };

/** What a button beside a note does. */
export type NoteAct =
  | { readonly kind: 'copy'; readonly text: string }
  /** Opens a terminal with the command that this run needs. */
  | { readonly kind: 'open-terminal'; readonly run: number }
  | NoteOperation
  /** Takes the filters away that hid the commit of a search, and goes to it. */
  | { readonly kind: 'unfilter'; readonly seek: number };

/** What the page has VS Code show at the edge of its window. */
export interface Note {
  /** `done` is a line of the status bar for some seconds, without buttons; it needs nothing of the user. */
  readonly tone: 'done' | 'attention' | 'failed';
  readonly text: string;
  /** All of it with the words of git and of a hook, for the log; a button shows that. */
  readonly output?: string;
  readonly buttons: readonly {
    readonly label: string;
    readonly act: NoteAct;
  }[];
}
