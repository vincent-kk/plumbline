import { REVIEW_TEXT } from '../../constants/presentation';
import type { OpenState } from '../../types/review';
import type { ToHost } from '../../types/toHost';
import type { ToPage } from '../../types/toPage';
import type { UnsentDraft } from '../../types/unsent';
import { giveBack } from '../giveBack';
import type { OwnWork } from '../unsent/createOwnWork';
import { isSameWords, NO_WORDS } from '../unsent/words';

type DraftTold = Extract<ToPage, { kind: 'draft' }>;

/** The form of a review as the page shows it. */
export interface Form {
  /**
   * Gives what the page is to show. What the page says with an older `turn` was said about something else, by a user who had
   * not seen this yet.
   */
  told(open: OpenState): DraftTold;
  /**
   * Takes what the page says that its form holds.
   * @returns The same as if the page had been told it, or nothing when it was said about something else.
   */
  hear(
    open: OpenState,
    said: Extract<ToHost, { kind: 'draft' }>,
  ): DraftTold | undefined;
  /** The id of the last review that had arrived when the user was shown the form. */
  seen(): string | undefined;
  /** Takes it that the user knows now what has arrived, as after the end of a press was told. */
  know(open: OpenState): void;
  /** Whether a press was made on what the form shows now. */
  isShown(open: OpenState, turn: number): boolean;
}

/** Creates it over the unsent work, which keeps what the form holds. */
export function createForm(
  work: Pick<OwnWork, 'nameOf' | 'say' | 'waiting'>,
): Form {
  let turn = 0;
  /** What the page shows, and whose it is. */
  let shown:
    | {
        readonly name: string;
        readonly draft: UnsentDraft;
        /** The id of the last review that had arrived by then. */
        readonly taken?: string;
      }
    | undefined;
  const told: Form['told'] = (open) => {
    const { draft = NO_WORDS, taken } = work.waiting(open);
    const name = work.nameOf(open) ?? '';
    const isSame =
      shown?.name === name &&
      shown.draft.verdict === draft.verdict &&
      // Room alone is kept nowhere, and the user may be about to write after it.
      (shown.draft.body === draft.body ||
        [shown.draft.body, draft.body].every((body) => body.trim() === ''));
    if (!isSame) {
      const before = shown?.name === name ? shown.draft : NO_WORDS;
      const isGone =
        before.body.trim() === '' ||
        isSameWords(before, draft) ||
        isSameWords(before, taken);
      if (!isGone) {
        // Another window wrote over it. Nothing has the text any more but the page that is about to lose it.
        void giveBack(REVIEW_TEXT.replaced, before.body);
      }
      turn += 1;
      shown = { name, draft, ...(taken && { taken: taken.id }) };
    }
    const { body: message, verdict } = shown?.draft ?? draft;
    return { kind: 'draft', turn, verdict, message };
  };
  const isShown: Form['isShown'] = (open, asked) =>
    asked === turn && shown !== undefined && shown.name === work.nameOf(open);
  return {
    told,
    isShown,
    seen: () => shown?.taken,
    know: (open) => {
      const { taken } = work.waiting(open);
      if (shown !== undefined && shown.name === work.nameOf(open)) {
        shown = { ...shown, ...(taken && { taken: taken.id }) };
      }
    },
    hear: (open, { message, turn: asked, verdict }) => {
      if (shown === undefined || !isShown(open, asked)) {
        return undefined;
      }
      const draft = { verdict, body: message };
      shown = { ...shown, draft };
      work.say(open, draft);
      return { kind: 'draft', turn, verdict, message };
    },
  };
}
