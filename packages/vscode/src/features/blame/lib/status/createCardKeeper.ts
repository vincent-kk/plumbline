import type * as vscode from 'vscode';
import { COMMIT_READS } from '#vscode/tools/commit-facts';
import { POLICY } from '../../constants/policy';
import type { DocumentRecord } from '../../types/documentRecord';
import { shownEditor } from '../documents/utils/shownEditor';
import type { LineCard, LineCards } from '../hover/createLineCards';
import { lineKey, shownLine } from './shownLine';

/** Nothing of a card in a tooltip is open; its links show the hover of the line instead. */
const CLOSED = { isExpanded: false, hasAllPulls: false };

/**
 * Keeps the card of the line of the cursor ready, since VS Code asks for no tooltip when the pointer comes.
 * git is asked only once the cursor rests for longer, so that going through a file starts nothing.
 * @param records - The open documents' records, by URI.
 * @param cardOf - Makes the card of a line.
 * @param onCard - Called when the card is another one.
 * @returns `follow`, for anything that may have changed the card, and `of`, the card of a line by its `lineKey`,
 *   nothing until it was made.
 */
export function createCardKeeper(
  records: ReadonlyMap<string, DocumentRecord>,
  cardOf: LineCards,
  onCard: () => void,
): vscode.Disposable & {
  follow(): void;
  of(key: string | undefined): LineCard | undefined;
} {
  let kept: { readonly key: string; readonly card?: LineCard } = {
    key: '',
  };
  let timer: NodeJS.Timeout | undefined;
  let later: NodeJS.Timeout | undefined;
  const keyNow = () => lineKey(shownLine(records));
  const read = async (isLast = false) => {
    // The late read comes by its own timer; a first one that still waits must stay one that can be stopped.
    if (!isLast) {
      timer = undefined;
    }
    const editor = shownEditor(records);
    const key = keyNow();
    const { document, selection } = editor ?? {};
    const card =
      document &&
      selection &&
      (await cardOf({
        ...{ document, line: selection.active.line },
        viewOf: () => CLOSED,
      }));
    if (key !== keyNow()) {
      return;
    }
    if (!isLast) {
      clearTimeout(later);
      later = setTimeout(() => void read(true), POLICY.lateCardMs);
    }
    if (card?.value !== kept.card?.value) {
      kept = { key, ...(card && { card }) };
      onCard();
    }
  };
  return {
    follow: () => {
      const key = keyNow();
      if (key !== kept.key) {
        kept = { key };
        [timer, later].forEach(clearTimeout);
        timer = undefined;
      }
      timer ??= setTimeout(() => void read(), COMMIT_READS.restMs);
    },
    of: (key) => (key === kept.key ? kept.card : undefined),
    dispose: () => [timer, later].forEach(clearTimeout),
  };
}
