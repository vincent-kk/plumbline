import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameSnapshot } from '../../types/blameSnapshot';
import { BLAME_PRIORITY } from '../../constants/blamePriority';
import { POLICY } from '../../constants/policy';
import type { TextChange } from '../edits/toLineEdits';
import { errorName } from '@plumbline/tools/safe-text';
import { createBlameScheduler } from '../schedule/createBlameScheduler';
import { createRecheckScheduler } from './createRecheckScheduler';
import { createWatchSet } from './createWatchSet';
import { refreshDocument } from './refresh/refreshDocument';
import { refreshMoved } from './refresh/refreshMoved';
import { refreshVersion } from './versions/refreshVersion';
import { sourceOf } from './versions/sourceOf';
import type { StoreContext, StoreDependencies } from './types/storeContext';
import { followChange } from './unsaved/followChange';
import { priorityFor } from './utils/editorPriority';
import { schedulerKeys } from './utils/schedulerKeys';

/** The log line of a blame that threw, before the name of its error. */
const BLAME_FAILED_LOG = 'blame failed';

/** The open file documents' blame state and the work that keeps it current. */
export interface DocumentStore {
  /** Locates, reads HEAD and blames a document; never rejects. */
  refresh(document: vscode.TextDocument): Promise<void>;
  /**
   * Reads a document that shows a version of a file, once the user enters it or rests the pointer on it. It is not read for
   * being in sight: one tab can hold thousands.
   * @returns Resolves once it was read; nothing for a file, and for a document that is read or has nothing to read.
   */
  enter(document: vscode.TextDocument): Promise<void> | undefined;
  /** Refreshes newly shown files, rechecks known ones, and stops hidden rechecks. */
  showNew(editors: readonly vscode.TextEditor[]): void;
  /** Stops a closed document's work and forgets its record. */
  close(document: vscode.TextDocument): void;
  /** Forgets hidden documents and refreshes the visible ones. */
  refreshAll(): void;
  /** Gives every document's blame work the priority of its editor now. */
  reprioritize(): void;
  /**
   * Moves a document's table along a change event, and then blames the text: the unsaved one once typing pauses, the
   * saved one once it is sure that it is.
   */
  changed(document: vscode.TextDocument, changes: readonly TextChange[]): void;
  /** The counters of the test snapshot. */
  counters(): Omit<BlameSnapshot, 'documents'>;
  /** Stops all work and every watch. */
  dispose(): void;
}

/**
 * Creates the document store over `records`. Work starts when a document is shown,
 * never on creation (card `sh-10`); a refresh replaced by a newer one is cancelled
 * and its result dropped.
 * @param records - The open documents' records by URI, which this store owns.
 * @param onChange - Called when a document's record settled, to draw it again.
 * @returns The store.
 */
export function createDocumentStore(
  deps: StoreDependencies,
  records: Map<string, DocumentRecord>,
  onChange: (document: vscode.TextDocument) => void,
): DocumentStore {
  const refreshes = { started: 0, settled: 0, failed: [] as string[] };
  /** The versions that are being read. */
  const reading = new Map<string, Promise<void>>();
  /** Reads a document anew; a version only when it was entered before. */
  const readAnew = (document: vscode.TextDocument, isEntered = false) => {
    const key = document.uri.toString();
    const source = sourceOf(document.uri);
    if (source === undefined || source.shows === 'file') {
      return refreshDocument(context, document);
    }
    return isEntered || records.has(key)
      ? refreshVersion(context, document, source)
      : Promise.resolve();
  };
  const refresh = (document: vscode.TextDocument, isEntered = false) =>
    readAnew(document, isEntered).catch((error: unknown) => {
      deps.log(`${BLAME_FAILED_LOG} (${errorName(error)})`);
      refreshes.failed.push(
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error),
      );
    });
  const rechecks = createRecheckScheduler(
    deps,
    records,
    (key, work) =>
      scheduler.run(
        schedulerKeys.recheck(key),
        BLAME_PRIORITY.background,
        work,
      ),
    refresh,
  );
  /**
   * Reads HEAD and remembers it at once: a HEAD move ends every mask of the worktree
   * (card `km-4`), so a HEAD that comes back needs its recheck again, whether or not
   * the refresh that saw the move settled.
   */
  const readHead = async (wt: RepoWorktree, signal?: AbortSignal) => {
    const head = await deps.readHead(wt, signal);
    if (head.ok && head.value !== undefined) {
      rechecks.headSeen(wt.gitDir, head.value);
    }
    return head;
  };
  const watches = createWatchSet(deps, (gitDir, change) => {
    // These can change the answer at the same HEAD, so no running blame is kept.
    const restarts = change.shallow || change.grafts || change.gone;
    // Of a commit only the history behind it can become another one. What is gone is told as every change.
    const isOtherHistory = restarts && !change.gone;
    const documents = vscode.workspace.textDocuments.filter(({ uri }) => {
      const record = records.get(uri.toString());
      return (
        record?.file?.worktree.gitDir === gitDir &&
        (isOtherHistory || record.shows !== 'commit')
      );
    });
    if (restarts) {
      documents.forEach((document) => void refresh(document));
    } else {
      void refreshMoved(context, documents);
    }
  });
  const stop = (record: DocumentRecord | undefined) => {
    clearTimeout(record?.recheckTimer);
    clearTimeout(record?.editTimer);
    clearTimeout(record?.savedTimer);
    record?.refreshAbort?.abort();
  };
  /** Stops a document's work, its scheduled blames included, and forgets its record. */
  const drop = (key: string) => {
    stop(records.get(key));
    scheduler.cancel(key);
    scheduler.cancel(schedulerKeys.marks(key));
    scheduler.cancel(schedulerKeys.recheck(key));
    scheduler.cancel(schedulerKeys.contents(key));
    records.delete(key);
  };
  const scheduler = createBlameScheduler(
    {
      maxRunning: POLICY.maxRunningBlames,
      maxHidden: POLICY.maxHiddenBlames,
      maxBackground: POLICY.maxBackgroundBlames,
    },
    // Forgetting the record makes the document refresh when it is shown again.
    (key) => drop(schedulerKeys.documentOf(key)),
  );
  const context: StoreContext = {
    deps,
    records,
    scheduler,
    rechecks,
    watches,
    readHead,
    refresh,
    onChange,
    refreshes,
  };
  const enter = (document: vscode.TextDocument) => {
    const key = document.uri.toString();
    const source = sourceOf(document.uri);
    if (source === undefined || source.shows === 'file') {
      return undefined;
    }
    if (!records.has(key)) {
      const read = refresh(document, true).finally(() => {
        if (reading.get(key) === read) {
          reading.delete(key);
        }
      });
      reading.set(key, read);
    }
    return reading.get(key);
  };
  return {
    refresh: (document) => refresh(document),
    enter,
    showNew: (editors) => {
      for (const editor of editors) {
        const known = records.get(editor.document.uri.toString());
        // What failed or found nothing is never kept: a repository can be there again, or have come.
        const isWithout =
          known?.answer === undefined && known?.requestedAt === undefined;
        if (isWithout) {
          void refresh(editor.document);
        } else {
          rechecks.schedule(editor.document);
        }
      }
      for (const [key, record] of records) {
        if (
          record.recheckTimer !== undefined &&
          !editors.some((editor) => editor.document.uri.toString() === key)
        ) {
          clearTimeout(record.recheckTimer);
          record.recheckTimer = undefined;
        }
      }
    },
    close: (document) => drop(document.uri.toString()),
    refreshAll: () => {
      const visible = new Set(
        vscode.window.visibleTextEditors.map((editor) => editor.document),
      );
      for (const key of [...records.keys()]) {
        if (![...visible].some((document) => document.uri.toString() === key)) {
          drop(key);
        }
      }
      visible.forEach((document) => void refresh(document));
    },
    changed: (document, changes) => followChange(context, document, changes),
    reprioritize: () => {
      const shown = new Map(
        vscode.window.visibleTextEditors.map(
          ({ document }) =>
            [document.uri.toString(), priorityFor(document)] as const,
        ),
      );
      scheduler.setPriorities({
        get: (key) =>
          shown.get(schedulerKeys.documentOf(key)) ?? BLAME_PRIORITY.hidden,
      });
    },
    counters: () => {
      const changes = watches.changes();
      const state = scheduler.state();
      return {
        watchChanges: changes.count,
        lastChange: changes.last,
        refreshes,
        rechecks: rechecks.started,
        scheduler: {
          running: state.running.length,
          waiting: state.waiting.length,
          piledUp: state.piledUp,
        },
      };
    },
    dispose: () => {
      [...records.keys()].forEach(drop);
      watches.dispose();
    },
  };
}
