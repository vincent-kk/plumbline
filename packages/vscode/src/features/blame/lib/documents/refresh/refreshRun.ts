import type * as vscode from 'vscode';
import type { CommitBlame } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import type { LocatedFile } from '@plumbline/core/tools/repo';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';

/** One refresh of a document from the point its file and HEAD are known. */
export interface RefreshRun {
  /** The refreshed document. */
  readonly document: vscode.TextDocument;
  /** The document's URI as text. */
  readonly key: string;
  /** The document's record, which the refresh updates. */
  readonly record: DocumentRecord;
  /** The document's file in its worktree. */
  readonly file: LocatedFile;
  /** What blames it: the file on the disk, or the file at a commit. */
  readonly engine: CommitBlame;
  /** The commit the blame starts at. */
  readonly at: Sha;
  /** Whether no newer refresh or close replaced this one. */
  readonly current: () => boolean;
  /** Unsets the record's running blame, if it is still this one. */
  readonly blamed: () => void;
}
