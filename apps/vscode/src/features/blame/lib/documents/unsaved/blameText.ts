import type * as vscode from 'vscode';
import { contentBytes } from '@plumbline/tools/blame-engine';
import type { StoreContext } from '../types/storeContext';
import { priorityFor } from '../utils/editorPriority';
import { fitsDocument } from '../utils/fitsDocument';
import { schedulerKeys } from '../utils/schedulerKeys';

/**
 * Blames a dirty document's text at once, in the place of a blame after the pause, and keeps the answer while the text
 * is unchanged.
 * @param context - The store's wiring.
 * @param document - The document; a clean one or one without a file is left alone.
 * @returns Resolves once the answer is kept or dropped; a failed blame is dropped.
 */
export async function blameText(
  context: StoreContext,
  document: vscode.TextDocument,
): Promise<void> {
  const { deps, records, scheduler, onChange } = context;
  const key = document.uri.toString();
  const record = records.get(key);
  const bytes = contentBytes(document.getText(), document.encoding);
  if (record?.file === undefined || !document.isDirty) {
    return;
  }
  clearTimeout(record.editTimer);
  /** Tells that the text has no blame before the next save, where one was waited for. */
  const giveUp = () => {
    if (record.unsavedText === 'awaited') {
      record.unsavedText = 'unread';
      onChange(document);
    }
  };
  if (bytes === undefined) {
    giveUp();
    return;
  }
  const file = record.file;
  const version = document.version;
  const [answer, cut] = await Promise.all([
    scheduler
      .run(schedulerKeys.contents(key), priorityFor(document), (signal) =>
        deps.engine.blameContents(file.worktree, file.path, bytes, signal),
      )
      .catch(() => ({ ok: false }) as const),
    deps.readCutCommits(file.worktree),
  ]);
  const isOfNow =
    records.get(key) === record &&
    document.version === version &&
    document.isDirty;
  // One that was cancelled gives nothing: whoever cancelled it blames the text again, or needs it no more.
  if (answer === undefined || !isOfNow) {
    return;
  }
  if (answer.ok && fitsDocument(answer.value.blame.lineCount, document)) {
    record.answer = answer.value;
    record.cut = cut;
    record.status = undefined;
    record.unsavedText = undefined;
    onChange(document);
  } else {
    giveUp();
  }
}
