import type * as vscode from 'vscode';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import type { VersionSource } from '#vscode/features/blame/types/documentSource';
import { hasNoHistory } from '../../rules/hasNoHistory';
import { statusFor } from '../../rules/statusFor';
import { beginRefresh } from '../refresh/beginRefresh';
import { blameAtHead } from '../refresh/blameAtHead';
import type { RefreshRun } from '../refresh/refreshRun';
import { storeMarks } from '../refresh/storeMarks';
import type { StoreContext } from '../types/storeContext';
import { blameIndexText } from './blameIndexText';
import { locateVersion } from './locateVersion';

/**
 * Blames a document that shows a file as git has it, settling its record as `refreshDocument` does. One of a commit is blamed
 * there and never again by itself; one of the index is followed by the watch of its worktree. No time is kept for the lines of the
 * index that no commit has: that of the file on the disk can be a later one.
 * @param context - The store's wiring.
 * @param document - The document.
 * @param source - What it shows.
 * @returns Resolves once the record settled or the refresh was replaced; rejects with the error of a step that threw.
 */
export async function refreshVersion(
  context: StoreContext,
  document: vscode.TextDocument,
  source: VersionSource,
): Promise<void> {
  const { deps, readHead, refreshes, watches } = context;
  refreshes.started += 1;
  const begun = beginRefresh(context, document);
  const { abort, current, key, record, settle } = begun;
  record.shows = source.shows;
  const isOfIndex = source.shows === 'index';
  /** What is known of the file by now. */
  let found: Pick<DocumentRecord, 'file' | 'head'> = {};
  const read = async () => {
    const locating = locateVersion(deps.locator, source.place, abort.signal);
    locating.catch(() => undefined);
    const git = await deps.checkGit();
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
    if (isOfIndex) {
      watches.ensure(file.worktree);
    }
    const readIsNew = async () =>
      isOfIndex &&
      (await deps.isToBeCommitted(file.worktree, file.path, abort.signal));
    const [head, cut] = await Promise.all([
      !isOfIndex && source.commit !== undefined
        ? ({ ok: true, value: source.commit } as const)
        : readHead(file.worktree, abort.signal),
      deps.readCutCommits(file.worktree),
    ]);
    if (abort.signal.aborted) {
      return;
    }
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
      // Lines that arrive are told of before it settles.
      record.file = file;
      record.cut = cut;
    }
    const blaming = { worktree: file.worktree, head: at };
    record.blaming = blaming;
    const blamed = () => {
      if (record.blaming === blaming) {
        record.blaming = undefined;
      }
    };
    const run: RefreshRun = {
      ...{ document, key, record, file, at, current, blamed },
      engine: deps.engine.ofCommit,
    };
    const answer = isOfIndex
      ? await blameIndexText(context, run, abort.signal)
      : await blameAtHead(context, run, abort.signal);
    if (abort.signal.aborted) {
      return;
    }
    if (answer === undefined) {
      blamed();
      settle(found);
      return;
    }
    const isNew =
      !answer.ok && hasNoHistory(answer.error) && (await readIsNew());
    settle(
      answer.ok
        ? { ...found, answer: answer.value, cut }
        : { ...found, status: statusFor(answer.error), isNew },
    );
    if (answer.ok && answer.value.pendingStore && current()) {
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
