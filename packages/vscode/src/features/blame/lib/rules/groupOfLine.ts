import type * as vscode from 'vscode';
import { type BlameGroup, lineGroup } from '@plumbline/core/tools/blame-engine';
import type { DocumentRecord } from '../../types/documentRecord';
import { countedLines } from '../documents/utils/countedLines';
import { blameState } from './blameState';

/** The id that blame gives to a line that is not committed. */
const UNCOMMITTED = '0'.repeat(40);

/**
 * Finds what is known of a line of a document: its group in the table that is shown, or in a new file one of no commit.
 * @param line - The line, counted from 0.
 * @returns Nothing for a line that has not arrived, that git does not count, or of a document without a blame.
 */
export function groupOfLine(
  record: DocumentRecord | undefined,
  document: vscode.TextDocument,
  line: number,
): BlameGroup | undefined {
  const state = blameState(record, document.isDirty);
  if (state.kind === 'table') {
    return lineGroup(state.table, line + 1);
  }
  const at = line + 1;
  return state.kind === 'new' && at <= countedLines(document)
    ? { commit: UNCOMMITTED, origLine: at, finalLine: at, count: 1 }
    : undefined;
}
