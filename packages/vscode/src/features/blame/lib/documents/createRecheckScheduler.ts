import type * as vscode from 'vscode';
import { BLAME_SOURCE } from '@plumbline/core/tools/blame-engine';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import { createRecheckMemory, type RecheckMemory } from './createRecheckMemory';
import { isVisible } from './utils/isVisible';

/** So many of the rechecks that were started are told, the last ones. */
const STARTED_TOLD = 100;

/**
 * Creates the background recheck of cached answers (cards `km-3`, `km-4`): once per
 * worktree, path, HEAD, options and mask era, for a visible document that is a file, `recheckDelayMs` after it is shown.
 * A recheck that finds the table wrong refreshes the document.
 * @param records - The open documents' records, by URI; each pending recheck's timer
 *   lives on its record.
 * @param run - Runs a document's recheck as background work once a blame slot is free
 *   (card `bl-13`), replacing the document's earlier one; `undefined` when cancelled.
 * @param refresh - Refreshes a document after a recheck found its table wrong.
 * @returns `schedule` for a shown document, `headSeen` for a `HEAD` just read, and the last rechecks started, as `<document uri> <HEAD>`, in order.
 */
export function createRecheckScheduler(
  deps: Pick<BlameDependencies, 'engine' | 'maskEra' | 'recheckDelayMs'>,
  records: ReadonlyMap<string, DocumentRecord>,
  run: <T>(
    key: string,
    work: (signal: AbortSignal) => Promise<T>,
  ) => Promise<T | undefined>,
  refresh: (document: vscode.TextDocument) => Promise<void>,
): {
  schedule(document: vscode.TextDocument): void;
  headSeen: RecheckMemory['headSeen'];
  readonly started: readonly string[];
} {
  const rechecked = createRecheckMemory();
  const started: string[] = [];
  const schedule = (document: vscode.TextDocument) => {
    const record = records.get(document.uri.toString());
    const { file, head } = record ?? {};
    if (
      record?.answer?.source !== BLAME_SOURCE.cache ||
      record.shows !== undefined ||
      file === undefined ||
      head === undefined ||
      record.recheckTimer !== undefined
    ) {
      return;
    }
    const options = record.answer.key?.options ?? '';
    const slot = [file.worktree.gitDir, file.path, head, options] as const;
    const ran = () => rechecked.has(slot, deps.maskEra(file.worktree));
    if (ran() || !isVisible(document)) {
      return;
    }
    record.recheckTimer = setTimeout(() => {
      record.recheckTimer = undefined;
      const current =
        records.get(document.uri.toString()) === record &&
        record.head === head &&
        record.answer?.source === BLAME_SOURCE.cache;
      if (!current || !isVisible(document) || ran()) {
        return;
      }
      rechecked.add(slot, deps.maskEra(file.worktree));
      const own = Symbol('recheck');
      record.recheckRun = own;
      // A recheck that did not compare, because it failed or was cancelled, may run
      // again; one that a newer recheck replaced leaves the slot to the newer one.
      const forget = () => {
        if (record.recheckRun === own) {
          rechecked.delete(slot);
        }
      };
      void run(document.uri.toString(), (signal) => {
        started.push(`${document.uri.toString()} ${head}`);
        started.splice(0, started.length - STARTED_TOLD);
        return deps.engine.recheck(file.worktree, file.path, head, signal);
      }).then((found) => {
        if (!found?.ok) {
          forget();
        } else if (found.value) {
          void refresh(document);
        }
      }, forget);
    }, deps.recheckDelayMs);
  };
  return {
    schedule,
    headSeen: rechecked.headSeen,
    started,
  };
}
