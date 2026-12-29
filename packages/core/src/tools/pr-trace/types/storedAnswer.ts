import type { KnownPull, MergedPull } from './knownPull';
import type { LocalAnswer } from './localAnswer';
import type { PullChoice } from './pullChoice';

/** An answer the shared cache keeps for a commit and the repository asked (card `prt-8`). */
export type StoredAnswer =
  /** The merged pull requests GitHub named, the chosen one first; that choice never changes. */
  | {
      readonly kind: 'found';
      readonly pulls: readonly [MergedPull, ...MergedPull[]];
      /** As in `PullChoice`. */
      readonly fromTitle?: 'same-time' | 'other-time';
      /** The picture of the commit's author, when GitHub gave it. */
      readonly picture?: string;
    }
  /** GitHub named no pull request at this time, in Unix seconds. */
  | {
      readonly kind: 'none';
      readonly checkedAt: number;
      /** As in `PullChoice`. */
      readonly refuted?: number;
      /** As in `found`. */
      readonly picture?: string;
    }
  | {
      readonly kind: 'local';
      readonly answer: LocalAnswer;
      /** The name of the reference it was judged against (card `prt-9`). */
      readonly reference: string;
    }
  /**
   * Whether the local rules still have to answer for a commit GitHub answered for. Without it they are taken to have ended,
   * as in the stores of the versions before.
   */
  | { readonly kind: 'search'; readonly isOpen: boolean };

/**
 * What the writer of the cache takes. A `found` or `none` entry cannot be handed to it: it
 * decides itself whether an answer of GitHub is sure enough to be stored.
 */
export type StorableAnswer =
  | {
      readonly kind: 'github';
      readonly choice: PullChoice;
      /** Every pull request of the answer, the chosen one first. */
      readonly pulls: readonly KnownPull[];
      /** When GitHub was asked, in Unix seconds. */
      readonly askedAt: number;
      readonly picture?: string;
    }
  /** GitHub named something after "no pull request" was stored, which must not be read again. */
  | { readonly kind: 'no-longer-none' }
  | Extract<StoredAnswer, { readonly kind: 'local' | 'search' }>;
