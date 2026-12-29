import * as vscode from 'vscode';
import type { BlameGroup } from '@plumbline/core/tools/blame-engine';
import type { DocumentRecord } from '../../types/documentRecord';
import { shownEditor } from '../documents/utils/shownEditor';
import { blameState } from '../rules/blameState';
import { groupOfLine } from '../rules/groupOfLine';
import { readLineLink } from './readLineLink';

/** What an action acts on: a document with a file, its line and the line's group. */
export interface ActionTarget {
  readonly document: vscode.TextDocument;
  /** With the `HEAD` of the running blame while there is no answer. */
  readonly record: DocumentRecord & Required<Pick<DocumentRecord, 'file'>>;
  /** The line, counted from 0. */
  readonly line: number;
  readonly group: BlameGroup | undefined;
  /** Whether the line is known to have another commit than the link names. */
  readonly isChanged?: boolean;
}

/** The document and line of a link, or of the cursor for a call without one. */
const placeOf = (
  records: ReadonlyMap<string, DocumentRecord>,
  args: unknown,
  editorOf: typeof shownEditor,
) => {
  if (typeof args === 'object' && args !== null && 'uri' in args) {
    const link = readLineLink(args);
    const document = vscode.workspace.textDocuments.find(
      ({ uri }) => uri.toString() === link?.uri,
    );
    return link && document && { ...link, document };
  }
  const editor = editorOf(records);
  return (
    editor && { document: editor.document, line: editor.selection.active.line }
  );
};

/**
 * Finds an action's target from a link's argument, a `LineLink`, or for a call without one
 * from the cursor line of the editor that the user is in.
 * @param editorOf - Gives that editor; `shownFileEditor` for what is told of files alone.
 * @returns The target, without a group when the line has another commit than the link names;
 *   `undefined` for a malformed link and for a document that is closed or has no located file.
 */
export function resolveTarget(
  records: ReadonlyMap<string, DocumentRecord>,
  args: unknown,
  editorOf = shownEditor,
): ActionTarget | undefined {
  const place = placeOf(records, args, editorOf);
  const record = place && records.get(place.document.uri.toString());
  if (place === undefined || record?.file === undefined) {
    return undefined;
  }
  const { document, line } = place;
  const { kind } = blameState(record, document.isDirty);
  const group = groupOfLine(record, document, line);
  const isOther = 'commit' in place && place.commit !== group?.commit;
  const head = record.head ?? record.blaming?.head;
  return {
    document,
    record: { ...record, file: record.file, ...(head && { head }) },
    line,
    group: isOther ? undefined : group,
    isChanged: isOther && (kind === 'table' || kind === 'new'),
  };
}
