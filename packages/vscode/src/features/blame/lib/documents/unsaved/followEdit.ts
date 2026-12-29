import type * as vscode from 'vscode';
import type { FileBlame } from '@plumbline/core/tools/blame-engine';
import { POLICY } from '#vscode/features/blame/constants/policy';
import { moveTable } from '../../edits/moveTable';
import type { TextChange } from '../../edits/toLineEdits';
import type { StoreContext } from '../types/storeContext';
import { schedulerKeys } from '../utils/schedulerKeys';
import { blameText } from './blameText';
import { movedAnswer } from './movedAnswer';

/**
 * Moves a dirty document's table along a change event and waits for typing to pause.
 * @param context - The store's wiring.
 * @param document - The changed document; one without a record is left alone.
 * @param changes - The change event's changes.
 */
export function followEdit(
  context: StoreContext,
  document: vscode.TextDocument,
  changes: readonly TextChange[],
): void {
  const { deps, records, scheduler } = context;
  const record = records.get(document.uri.toString());
  if (record === undefined) {
    return;
  }
  clearTimeout(record.editTimer);
  // Until the file is read again, or a save would show for a moment when it was written before.
  record.writtenAt = deps.nowSeconds();
  scheduler.cancel(schedulerKeys.contents(document.uri.toString()));
  // What a running blame streamed belongs to the text before.
  record.arrived = undefined;
  const { answer } = record;
  const { lineCount } = document;
  const isLastEmpty = document.lineAt(lineCount - 1).text.length === 0;
  const move = (blame: FileBlame) =>
    moveTable(blame, changes, lineCount, isLastEmpty);
  record.missed?.push(move);
  if (answer !== undefined) {
    const moved = move(answer.blame);
    if (moved === undefined) {
      record.answer = undefined;
      record.unsavedText = 'awaited';
      void blameText(context, document);
      return;
    }
    record.answer = movedAnswer(answer, moved);
  }
  record.editTimer = setTimeout(
    () => void blameText(context, document),
    POLICY.editPauseMs,
  );
}
