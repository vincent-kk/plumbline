import type { Result } from '#core/tools/git';

/** A model that can be chosen. */
export interface ModelChoice {
  /** By which the one who is asked knows it. */
  readonly name: string;
  /** What it is called for people. */
  readonly label: string;
  /** How much it can be told to think, by the words of its maker; empty where it cannot be told, missing where nobody says. */
  readonly efforts?: readonly string[];
  /** Whether the name is that of a family, for which the one who is asked takes the newest model. */
  readonly isFamily?: true;
  /** The whole name of the model behind `name`, where that is another one and the one who is asked tells it. */
  readonly resolved?: string;
}

/** Why there is no list or no text. */
export type ModelFailure =
  /** No such program, or it could not be started. */
  | { readonly kind: 'not-found' }
  | { readonly kind: 'signed-out' }
  /** It would be paid for with an API key, though a subscription was chosen. */
  | { readonly kind: 'uses-key' }
  /** The user has set the program to ask somebody else than its maker, who was not named to them here. */
  | { readonly kind: 'other-provider' }
  /** The server takes the key for none of its own. */
  | { readonly kind: 'key-refused' }
  /** There is no such model for this user, or none was named where there is no usual one. */
  | { readonly kind: 'unknown-model' }
  /** The model does not take this effort. */
  | { readonly kind: 'refused-effort'; readonly words: string }
  /** No whole answer of the server came, by the code of the network. */
  | { readonly kind: 'unreachable'; readonly code: string }
  /** The model would have tools, or used one. */
  | { readonly kind: 'has-tools' }
  /** A limit is reached, or nothing is left to pay with. */
  | { readonly kind: 'limited'; readonly words: string }
  | { readonly kind: 'no-answer' }
  | { readonly kind: 'cancelled' }
  /** Everything else, in the words of the program, which can be none. */
  | { readonly kind: 'failed'; readonly words: string };

/** What a model is asked for. */
export interface AskedText {
  /**
   * The name of one of `models`, a family of them such as `opus` for its newest one, or a version of a family such as
   * `opus-5.5`; the usual one of the program when it is missing.
   */
  readonly model?: string;
  readonly effort?: string;
  /** What the model is to do. */
  readonly instructions: string;
  /** What it is to do it with. */
  readonly text: string;
  /** Is asked right before the text leaves, for finding the model can take a while; without it the text is wanted. */
  readonly isWanted?: () => Promise<boolean>;
}

/** Asks a model, through a program or at a server. Neither function rejects. */
export interface TextModel {
  /** Lists the models. No model is asked for it. */
  models(
    signal: AbortSignal,
  ): Promise<Result<readonly ModelChoice[], ModelFailure>>;
  /** Asks for one text. */
  write(
    asked: AskedText,
    signal: AbortSignal,
  ): Promise<Result<string, ModelFailure>>;
}
