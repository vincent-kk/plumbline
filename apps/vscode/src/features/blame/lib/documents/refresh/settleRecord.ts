import type * as vscode from 'vscode';
import type { FileBlame } from '@plumbline/tools/blame-engine';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import { movedAnswer } from '../unsaved/movedAnswer';
import { fitsDocument } from '../utils/fitsDocument';

/**
 * Stops the record's pending recheck and replaces its refresh state with `patch`.
 * @param record - The record of a refresh that is still current.
 * @param document - The record's document.
 * @param patch - The new state; a field it omits is unset. That data is missing is not told while it is
 *   fetched.
 * @param version - The document's version when the refresh began.
 * @param isWritten - Whether the file was written since. git can have read the text of before or after that.
 * @returns Whether the patch's answer is not of the document's text. The table that followed the edits stays then, at
 *   the same `HEAD`; without one the answer's is moved along the edits since the refresh began, unless `isWritten`.
 */
export function settleRecord(
  record: DocumentRecord,
  document: vscode.TextDocument,
  patch: Partial<DocumentRecord>,
  version: number,
  isWritten: boolean,
): boolean {
  clearTimeout(record.recheckTimer);
  record.recheckTimer = undefined;
  // A table of other text than the edited document's is not shown (card `bl-11`).
  const stale =
    patch.answer !== undefined &&
    (document.isDirty || document.version !== version);
  const { answer } = patch;
  const isMisfit = answer && !fitsDocument(answer.blame.lineCount, document);
  const kept = patch.head === record.head ? record.answer : undefined;
  const table =
    answer && document.isDirty && !isWritten
      ? record.missed?.reduce<FileBlame | undefined>(
          (blame, move) => blame && move(blame),
          answer.blame,
        )
      : undefined;
  const moved = kept ?? (answer && table && movedAnswer(answer, table));
  const staleText = {
    answer: moved,
    ...(kept && { cut: record.cut }),
    unsavedText: moved ? undefined : ('awaited' as const),
  };
  Object.assign(
    record,
    {
      file: undefined,
      head: undefined,
      answer: undefined,
      cut: undefined,
      fileMark: undefined,
      status: undefined,
      isNew: undefined,
      requestedAt: undefined,
      arrived: undefined,
      arrivedLineCount: undefined,
      missed: undefined,
      unsavedText: undefined,
      isSettled: true,
    },
    patch,
    stale ? staleText : isMisfit ? { answer: undefined } : {},
  );
  const { deferred, fetching } = PRESENTATION.status;
  // Until the fetch ends every other refresh finds the data missing.
  if (record.isFetching && record.status === deferred) {
    record.status = fetching;
  }
  return stale;
}
