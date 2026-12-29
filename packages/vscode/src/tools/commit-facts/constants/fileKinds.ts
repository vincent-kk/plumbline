import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';

/** The kinds of change that are told apart, by git's letters. */
export type FileKind = 'A' | 'M' | 'R' | 'D';

/** git's letter for each kind of change; another type of file is a modified one. */
export const FILE_KIND: Readonly<Record<CommitFile['status'], FileKind>> = {
  added: 'A',
  modified: 'M',
  retyped: 'M',
  renamed: 'R',
  deleted: 'D',
};

/** The name of each kind of change, and the color of git's own mark for it. */
export const FILE_KINDS = {
  A: { word: 'added', color: 'gitDecoration.addedResourceForeground' },
  M: { word: 'modified', color: 'gitDecoration.modifiedResourceForeground' },
  R: { word: 'renamed', color: 'gitDecoration.renamedResourceForeground' },
  D: { word: 'deleted', color: 'gitDecoration.deletedResourceForeground' },
} as const satisfies Record<FileKind, object>;

/** What is said of a file whose changed lines are not counted. */
export const UNCOUNTED = 'Its line counts are not in this clone.';
