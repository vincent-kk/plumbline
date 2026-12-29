import type * as vscode from 'vscode';
import { BLAME_SOURCE } from '@plumbline/core/tools/blame-engine';
import { POLICY } from '#vscode/features/blame/constants/policy';
import type { TextChange } from '../../edits/toLineEdits';
import type { StoreContext } from '../types/storeContext';
import { reloadDelay } from '../utils/reloadDelay';
import { blameText } from './blameText';
import { followEdit } from './followEdit';

/**
 * Follows a change event: moves the table along its changes, and finds out whether the text is the saved one, which VS
 * Code can tell later than the text.
 * @param context - The store's wiring.
 * @param document - The document of the event; one without a record is left alone.
 * @param changes - The event's changes; none when only its state is told.
 */
export function followChange(
  context: StoreContext,
  document: vscode.TextDocument,
  changes: readonly TextChange[],
): void {
  const { records, refresh } = context;
  const record = records.get(document.uri.toString());
  if (record === undefined) {
    return;
  }
  if (changes.length > 0) {
    followEdit(context, document, changes);
  }
  const { reload, savedTimer } = record;
  const isWaiting = savedTimer !== undefined && savedTimer === reload?.timer;
  clearTimeout(record.savedTimer);
  record.savedTimer = undefined;
  if (!document.isDirty) {
    // Only a file that another program wrote has another text and is clean.
    if (changes.length === 0) {
      record.savedTimer = setTimeout(
        () => void refresh(document),
        POLICY.savedStateMs,
      );
      return;
    }
    const now = performance.now();
    const blamedAt = reload?.blamedAt;
    const since = isWaiting ? reload.since : now;
    const timer = setTimeout(
      () => {
        const at = performance.now();
        record.reload = { blamedAt: at, since: at };
        void refresh(document);
      },
      reloadDelay({ blamedAt, since }, record.tookMs, now),
    );
    record.savedTimer = timer;
    record.reload = { blamedAt, since, timer };
    return;
  }
  if (changes.length === 0 && record.missed?.length === 0) {
    // The edit came before the blame began, which took the text for the saved one.
    record.missed = undefined;
  }
  const isOfText = record.answer?.source === BLAME_SOURCE.unsaved;
  // A running blame of the file ends with one of the unsaved text by itself.
  if (changes.length === 0 && !isOfText && record.requestedAt === undefined) {
    if (record.answer !== undefined) {
      record.answer = undefined;
      record.unsavedText = 'awaited';
    }
    void blameText(context, document);
  }
}
