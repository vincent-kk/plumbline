import type {
  GitError,
  GitRunner,
  Result,
  Worktree,
} from '@plumbline/tools/git';

/** What the user has set. */
export interface MessageSettings {
  /** What the model is to do; the usual instructions when it is blank. */
  readonly instructions: string;
  /** The name of a language, or `auto` for that of the last commits. */
  readonly language: string;
  /** Rules for the files of which only the name is sent. */
  readonly namesOnly: readonly string[];
}

/** What a message is asked for. */
export interface MessageRequest {
  readonly wt: Worktree;
  /** What is in the message box; blank for nothing. */
  readonly hint: string;
  readonly settings: MessageSettings;
}

/** What a message is made with. `F` is why the one who writes has no text. */
export interface MessageParts<F> {
  readonly runner: GitRunner;
  /** Writes a text by instructions. It does not reject. */
  readonly write: (
    asked: { readonly instructions: string; readonly text: string },
    signal: AbortSignal,
  ) => Promise<Result<string, F>>;
}

/** A message, and what it was written without. */
export interface CommitMessage {
  readonly message: string;
  /** The files of which only the name was sent because of a rule of the user. */
  readonly namesOnly: readonly string[];
  /** The files of which not every line was sent because there was no room. */
  readonly shortened: readonly string[];
  /** It may not fit: since the changes were read a commit was made or something was staged, taken back or left in conflict. */
  readonly isOutdated: boolean;
}

/** Why there is no message. */
export type MessageFailure =
  | { readonly kind: 'no-changes' }
  /** Files are in conflict. */
  | { readonly kind: 'conflicts' }
  | { readonly kind: 'git'; readonly error: GitError }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'empty-answer' }
  | { readonly kind: 'long-answer' };
