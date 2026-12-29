import type { Note, NoteAct } from '#vscode/features/graph/host';

/** What a button beside an outcome does; the number of its run is added when it is told. */
export type OutcomeAct =
  | Exclude<NoteAct, { readonly kind: 'open-terminal' | 'unfilter' }>
  | { readonly kind: 'open-terminal' };

/** Something that is found again by an id only. */
export interface FoundAgain {
  readonly id: string;
  /** Says what it was. */
  readonly line: string;
}

/** What can be done about an outcome. */
export interface OutcomeButton {
  readonly label: string;
  readonly act: OutcomeAct;
}

/** What is said after an operation. */
export interface Outcome {
  readonly tone: Note['tone'];
  readonly text: string;
  /** What the user needs beside it, a line each: which files, where they are, what to type. */
  readonly facts: readonly string[];
  /** What git and the hooks said; written by others. */
  readonly said?: string;
  /** `text` says the same in better words, so that `said` is only for the log. */
  readonly isSaidInLog?: true;
  /** All that is found again by an id only, a line of `facts` each. */
  readonly found: readonly FoundAgain[];
  /** None for what went well, which has no place for them. */
  readonly buttons: readonly OutcomeButton[];
  /** Whether something is said of it at all; the graph and the bar show the rest by themselves. */
  readonly isTold: boolean;
}
