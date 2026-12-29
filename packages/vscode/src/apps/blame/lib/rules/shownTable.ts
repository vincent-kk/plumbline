import type { FileBlame } from '@plumbline/core/tools/blame-engine';
import type { DocumentRecord } from '../../types/documentRecord';
import { partialTable } from './partialTable';

/**
 * Chooses the table of a document that lines are looked up in: its answer, or else what a
 * running blame streamed so far.
 * @param isDirty - Whether the document has unsaved edits; streamed lines belong to the
 *   saved text, so an edited document never shows them.
 */
export function shownTable(
  { answer, arrived, arrivedLineCount }: DocumentRecord,
  isDirty: boolean,
): FileBlame | undefined {
  if (answer !== undefined) {
    return answer.blame;
  }
  return arrived === undefined || arrivedLineCount === undefined || isDirty
    ? undefined
    : partialTable(arrived, arrivedLineCount);
}
