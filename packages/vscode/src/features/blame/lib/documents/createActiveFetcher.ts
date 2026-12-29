import * as vscode from 'vscode';
import { BLAME_ERROR } from '@plumbline/core/tools/blame-engine';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import { statusFor } from '../rules/statusFor';
import { shownEditor } from './utils/shownEditor';

/** The log line of a failed fetch, before its reason. */
const FETCH_FAILED_LOG = 'blame fetch failed';

/** The reason logged when the fetch threw. */
const THROWN_REASON = 'error';

/**
 * Creates the user's fetch for a document of a partial clone (card `bl-10`):
 * one at a time per document, `Fetching blame data` while it runs, a refresh when it
 * answers, and `Blame fetch failed` with a log line when it fails or throws. Closing
 * the document cancels its fetch without a status or a log line.
 * @param records - The open documents' records, by URI.
 * @param refresh - Refreshes the document once the fetch answered.
 * @param showStatus - Brings up to date what tells of the status.
 * @returns `fetch`, the fetch of a document by its URI, and `fetchActive`, of the one the status bar tells
 *   of, which never reject, and `close`, for a document VS Code closed.
 */
export function createActiveFetcher(
  deps: Pick<BlameDependencies, 'engine' | 'log'>,
  records: ReadonlyMap<string, DocumentRecord>,
  refresh: (document: vscode.TextDocument) => Promise<void>,
  showStatus: () => void,
): {
  fetch(uri: string): Promise<void>;
  fetchActive(): Promise<void>;
  close(document: vscode.TextDocument): void;
} {
  const fetching = new Map<string, AbortController>();
  const fetch = async (key: string) => {
    const document = vscode.workspace.textDocuments.find(
      ({ uri }) => uri.toString() === key,
    );
    const record = records.get(key);
    if (
      document === undefined ||
      record?.file === undefined ||
      record.head === undefined ||
      fetching.has(key)
    ) {
      return;
    }
    const abort = new AbortController();
    fetching.set(key, abort);
    record.isFetching = true;
    record.status = PRESENTATION.status.fetching;
    showStatus();
    let reason: string;
    try {
      const { engine } = deps;
      // Of a version nothing is on the disk that could be compared.
      const asked = record.shows === undefined ? engine : engine.ofCommit;
      const answer = await asked
        .fetchAndBlame(
          ...([record.file.worktree, record.file.path] as const),
          ...([record.head, abort.signal] as const),
        )
        .catch(() => undefined);
      record.isFetching = undefined;
      if (abort.signal.aborted) {
        return;
      }
      if (answer?.ok) {
        await refresh(document);
        return;
      }
      if (answer === undefined) {
        reason = THROWN_REASON;
        record.status = PRESENTATION.status.fetchFailed;
      } else {
        const { error } = answer;
        reason =
          error.kind === BLAME_ERROR.fetchFailed ? error.reason : error.kind;
        record.status = statusFor(error);
      }
    } finally {
      if (fetching.get(key) === abort) {
        fetching.delete(key);
      }
    }
    deps.log(`${FETCH_FAILED_LOG} (${reason})`);
    showStatus();
  };
  return {
    fetch,
    fetchActive: () =>
      fetch(shownEditor(records)?.document.uri.toString() ?? ''),
    close: (document) => {
      const key = document.uri.toString();
      fetching.get(key)?.abort();
      fetching.delete(key);
    },
  };
}
