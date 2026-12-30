import type * as vscode from 'vscode';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import type { BlameDependencies } from '#vscode/features/blame/types/blameDependencies';
import type { BlameScheduler } from '../../schedule/createBlameScheduler';
import type { createRecheckScheduler } from '../createRecheckScheduler';
import type { createWatchSet } from '../createWatchSet';

/** What a document store uses of what the lenses are given. */
export type StoreDependencies = Pick<
  BlameDependencies,
  | 'checkGit'
  | 'engine'
  | 'isToBeCommitted'
  | 'locator'
  | 'log'
  | 'maskEra'
  | 'nowSeconds'
  | 'readCutCommits'
  | 'readFileMark'
  | 'readHead'
  | 'readWriteTime'
  | 'recheckDelayMs'
  | 'resetKeys'
  | 'watch'
>;

/** What the units of a document store read; `createDocumentStore` wires it. */
export interface StoreContext {
  readonly deps: StoreDependencies;
  /** The open documents' records by URI, which the store owns. */
  readonly records: Map<string, DocumentRecord>;
  /** Runs the documents' blame work by priority. */
  readonly scheduler: BlameScheduler;
  /** The background rechecks of cached answers. */
  readonly rechecks: ReturnType<typeof createRecheckScheduler>;
  /** The HEAD and reference watches. */
  readonly watches: ReturnType<typeof createWatchSet>;
  /** Reads HEAD and remembers it for the rechecks. */
  readonly readHead: BlameDependencies['readHead'];
  /** Refreshes a document; never rejects. */
  readonly refresh: (document: vscode.TextDocument) => Promise<void>;
  /** Called when a document's record settled, to draw it again. */
  readonly onChange: (document: vscode.TextDocument) => void;
  /** The refresh counters of the test snapshot, updated in place. */
  readonly refreshes: { started: number; settled: number };
}
