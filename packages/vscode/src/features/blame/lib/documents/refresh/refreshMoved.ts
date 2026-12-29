import type * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import type { StoreContext } from '../types/storeContext';
import { isVisible } from '../utils/isVisible';

/** Tells whether a document has a table and waits for none. */
const isAnswered = ({ answer, requestedAt }: DocumentRecord) =>
  answer !== undefined && requestedAt === undefined;

/**
 * Tells whether the table of a document is still right at a `HEAD`: that of a file which is saved as it is there, and was
 * not written since. Only such a table has a key. git reads the index and a merge that goes on as well for any other file, and
 * tells nobody of them.
 * @param fileMark - What `readFileMark` tells now.
 */
const isRight = (
  record: DocumentRecord,
  head: Sha,
  fileMark: string | undefined,
) =>
  record.head === head &&
  record.answer?.key !== undefined &&
  fileMark !== undefined &&
  record.fileMark === fileMark;

/**
 * Refreshes the open documents of a worktree after a HEAD or reference change. `HEAD` is read once for all of them: a fetch
 * moves references and leaves it where it is, and then the table of a file that is saved as at `HEAD` stays, and so does a
 * running blame of a clean document (card `bl-13`), which looks itself for what came meanwhile once it ends. Every other
 * document is refreshed.
 * @param context - The store's wiring.
 * @param documents - The documents of the changed worktree.
 * @returns Resolves once every document was refreshed or left as it is.
 */
export async function refreshMoved(
  { deps, onChange, readHead, records, refresh }: StoreContext,
  documents: readonly vscode.TextDocument[],
): Promise<void> {
  const known = documents.flatMap((document) => {
    const record = records.get(document.uri.toString());
    return record === undefined ? [] : [{ document, record }];
  });
  const [worktree] = known.flatMap(({ record }) => record.file?.worktree ?? []);
  if (worktree === undefined) {
    return;
  }
  const [read, marks] = await Promise.all([
    readHead(worktree).catch(() => undefined),
    Promise.all(
      known.map(({ document }) => deps.readFileMark(document.uri.fsPath)),
    ),
  ]);
  const head = read?.ok ? read.value : undefined;
  const work = known.map(({ document, record }, at) => {
    if (records.get(document.uri.toString()) !== record) {
      // It was closed meanwhile.
      return undefined;
    }
    const { blaming } = record;
    const isRunning = record.requestedAt !== undefined && !document.isDirty;
    if (isRunning && blaming !== undefined && blaming.head === head) {
      blaming.isOvertaken = true;
      return undefined;
    }
    if (
      head === undefined ||
      !isAnswered(record) ||
      !isRight(record, head, marks[at])
    ) {
      if (record.head !== head) {
        // The text of the new `HEAD`, which can be told after it, is no further write to rest from.
        record.reload = undefined;
      }
      return refresh(document);
    }
    if (isVisible(document)) {
      // What is drawn beside the table can depend on the references.
      onChange(document);
    }
    return undefined;
  });
  await Promise.all(work);
}
