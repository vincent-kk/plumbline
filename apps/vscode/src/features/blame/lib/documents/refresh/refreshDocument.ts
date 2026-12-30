import type * as vscode from 'vscode';
import { POLICY } from '#vscode/features/blame/constants/policy';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import { FILE_SCHEME } from '@plumbline/tools/repo';
import { hasNoHistory } from '../../rules/hasNoHistory';
import { statusFor } from '../../rules/statusFor';
import type { StoreContext } from '../types/storeContext';
import { beginRefresh } from './beginRefresh';
import { blameAtHead } from './blameAtHead';
import type { RefreshRun } from './refreshRun';
import { storeMarks } from './storeMarks';

/**
 * Locates, reads HEAD and blames a document, settling its record unless a newer
 * refresh or a close replaced this one.
 * @param context - The store's wiring.
 * @param document - The document; one that is not a file is only counted.
 * @returns Resolves once the record settled or the refresh was replaced; rejects
 *   with the error of a step that threw.
 */
export async function refreshDocument(
  context: StoreContext,
  document: vscode.TextDocument,
): Promise<void> {
  const { deps, readHead, refresh, refreshes, watches } = context;
  refreshes.started += 1;
  if (document.uri.scheme !== FILE_SCHEME) {
    return;
  }
  const begun = beginRefresh(context, document);
  const { abort, current, key, record, settle } = begun;
  /** What is known of the file by now. */
  let found: Pick<DocumentRecord, 'file' | 'head'> = {};
  const read = async () => {
    // Neither needs the other, and the first ones of a window start a process each.
    const checking = deps.checkGit();
    const locating = deps.locator.locate(document.uri.fsPath, abort.signal);
    locating.catch(() => undefined);
    const git = await checking;
    if (!git.ok) {
      settle({ status: statusFor(git.error) });
      return;
    }
    const located = await locating;
    if (abort.signal.aborted) {
      return;
    }
    if (!located.ok || located.value === undefined) {
      settle({ status: located.ok ? undefined : statusFor(located.error) });
      return;
    }
    const file = located.value;
    found = { file };
    watches.ensure(file.worktree);
    const [head, writtenAt, cut] = await Promise.all([
      readHead(file.worktree, abort.signal),
      deps.readWriteTime(document.uri.fsPath),
      deps.readCutCommits(file.worktree),
    ]);
    if (abort.signal.aborted) {
      return;
    }
    record.writtenAt = writtenAt;
    /** Asked only where git has no history. `HEAD` can have a file that is not on the disk, which is no new one. */
    const readIsNew = async () =>
      writtenAt !== undefined &&
      (await deps.isToBeCommitted(file.worktree, file.path, abort.signal));
    if (!head.ok) {
      settle({ file, status: statusFor(head.error) });
      return;
    }
    if (head.value === undefined) {
      settle({ file, isNew: await readIsNew() });
      return;
    }
    const at = head.value;
    found = { file, head: at };
    if (record.answer === undefined) {
      record.file = file;
    }
    // Before the blame reads the file: one that is written meanwhile has another mark than the answer.
    const fileMark = await deps.readFileMark(document.uri.fsPath);
    if (abort.signal.aborted) {
      return;
    }
    if (record.answer === undefined) {
      // Of the lines that arrive from now on; those of a blame that this one replaced stood there until here.
      record.cut = cut;
    }
    const blaming: NonNullable<DocumentRecord['blaming']> = {
      ...{ worktree: file.worktree, head: at },
    };
    record.blaming = blaming;
    const blamed = () => {
      if (record.blaming === blaming) {
        record.blaming = undefined;
      }
    };
    const run: RefreshRun = {
      document,
      key,
      record,
      file,
      at,
      current,
      blamed,
      engine: deps.engine,
    };
    const answer = await blameAtHead(context, run, abort.signal);
    if (answer === undefined || abort.signal.aborted) {
      return;
    }
    const markNow = await deps.readFileMark(document.uri.fsPath);
    const isNew =
      !answer.ok && hasNoHistory(answer.error) && (await readIsNew());
    const hasKey = answer.ok && answer.value.key !== undefined;
    // Only the answer of a file that is saved as at `HEAD` has a key. For any other one git reads the index and a merge that
    // goes on as well, which a change of the references can have moved.
    const isWritten = markNow !== fileMark;
    const isOutdated = blaming.isOvertaken === true && (isWritten || !hasKey);
    settle(
      answer.ok
        ? { file, head: head.value, answer: answer.value, cut, fileMark }
        : { file, head: head.value, status: statusFor(answer.error), isNew },
      isWritten,
    );
    if (isOutdated && current()) {
      // Something came while it ran, so this ends once nothing does any more.
      void refresh(document);
    } else if (isWritten && current()) {
      blamed();
      // A log can be written faster than it is blamed, and would else be blamed without a rest.
      const blameWritten = () => void refresh(document);
      // VS Code may have told of the write already, and then it is blamed sooner.
      record.savedTimer ??= setTimeout(blameWritten, POLICY.editPauseMs);
    } else if (answer.ok && answer.value.pendingStore && current()) {
      storeMarks(context, run, answer.value);
    } else {
      blamed();
    }
  };
  try {
    await read();
  } catch (error) {
    settle({ ...found, status: PRESENTATION.status.failed });
    throw error;
  } finally {
    begun.end();
  }
}
