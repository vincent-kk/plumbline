import type * as vscode from 'vscode';
import { POLICY } from '#vscode/features/blame/constants/policy';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import type { StoreContext } from '../types/storeContext';
import { blameText } from '../unsaved/blameText';
import { settleRecord } from './settleRecord';

/** A refresh of a document that has begun. */
export interface BegunRefresh {
  /** The document's URI as text. */
  readonly key: string;
  readonly record: DocumentRecord;
  /** Aborts when a newer refresh or a close replaces this one. */
  readonly abort: AbortController;
  /** Whether no newer refresh or close replaced this one. */
  readonly current: () => boolean;
  /** Ends it with what was found, unless it was replaced; `isWritten` when the file was written since. */
  readonly settle: (
    patch: Partial<DocumentRecord>,
    isWritten?: boolean,
  ) => void;
  /** Has to be called once nothing of it runs any more. */
  readonly end: () => void;
}

/**
 * Begins a refresh of a document in the place of one that runs: makes its record when it has none, and draws it again once it
 * is slow.
 * @param context - The store's wiring.
 */
export function beginRefresh(
  context: StoreContext,
  document: vscode.TextDocument,
): BegunRefresh {
  const { onChange, rechecks, records, refreshes } = context;
  const key = document.uri.toString();
  const record = records.get(key) ?? {
    generation: 0,
    shownAt: performance.now(),
  };
  records.set(key, record);
  const generation = ++record.generation;
  record.refreshAbort?.abort();
  record.blaming = undefined;
  record.missed = document.isDirty ? undefined : [];
  const abort = new AbortController();
  record.refreshAbort = abort;
  // It would only do the same once more.
  clearTimeout(record.savedTimer);
  record.savedTimer = undefined;
  const { version } = document;
  const current = () =>
    record.generation === generation && records.get(key) === record;
  // Counted from here: git can already hang while the repository is looked for.
  const startedAt = performance.now();
  if (record.requestedAt !== undefined) {
    // One that is replaced each time would else never tell how long it takes.
    const ranMs = startedAt - record.requestedAt;
    record.tookMs = Math.max(record.tookMs ?? 0, ranMs);
  }
  record.requestedAt = startedAt;
  const slow = setTimeout(
    () => current() && onChange(document),
    POLICY.slowAfterMs,
  );
  const settle = (patch: Partial<DocumentRecord>, isWritten = false) => {
    if (current()) {
      refreshes.settled += 1;
      record.tookMs = performance.now() - startedAt;
      const stale = settleRecord(record, document, patch, version, isWritten);
      onChange(document);
      rechecks.schedule(document);
      if (stale) {
        void blameText(context, document);
      }
    }
  };
  return { key, record, abort, current, settle, end: () => clearTimeout(slow) };
}
