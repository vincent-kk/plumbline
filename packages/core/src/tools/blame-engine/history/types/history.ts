import type { Sha } from '#core/tools/git';

/** One commit of a file's history, with mapped names. */
export interface HistoryEntry {
  readonly commit: Sha;
  readonly authorName: string;
  readonly authorEmail: string;
  /** Author time in Unix seconds. */
  readonly authorTime: number;
  /** The first line of the message. */
  readonly summary: string;
}

/** A commit's header, stat and patch as `log -1` printed them. */
export interface CommitPatch {
  /** The text, ending at a whole line when the limit cut it. */
  readonly text: string;
  /** The limit cut the text. */
  readonly truncated: boolean;
}

/** One commit that changed a file. */
export interface FileChange extends HistoryEntry {
  /** The file's path in this commit; missing when it deleted the file, or git tells no path. */
  readonly path?: string;
  /**
   * The file in the parent, under another path when this commit renamed or copied it; missing when
   * the commit added the file, or git tells no path.
   */
  readonly previous?: { readonly commit: Sha; readonly path: string };
  /**
   * Set when a shallow clone left out what was before this commit: the file then looks added,
   * whatever the commit did.
   */
  readonly parentIsMissing?: true;
  /**
   * Set when the commit added the file as far as is known: it may have renamed and changed another one, which only
   * contents tell that a partial clone lacks. What is listed after it may then belong to another file.
   */
  readonly mayBeRenamed?: true;
}

/** The commits that changed a file, newest first. */
export interface FileHistory {
  readonly entries: readonly FileChange[];
  /** There were more commits than the limit. */
  readonly truncated: boolean;
}

/** How a reader may work. */
export interface ReadOptions {
  readonly signal?: AbortSignal;
  /** Whether git may fetch in a partial clone; only for what the user asked for. */
  readonly mayFetch?: boolean;
}

/** How the files of a commit are listed. */
export interface CommitFilesOptions extends ReadOptions {
  /**
   * False for a list whose lines nobody sees: git reads every content to count them, which takes most of the time
   * for a large commit. A partial clone counts them all the same.
   */
  readonly countsLines?: boolean;
}

/** One file a commit changed against its first parent. */
export interface CommitFile {
  readonly status: 'added' | 'deleted' | 'modified' | 'renamed' | 'retyped';
  /** The path in the commit; in its parent for a deleted file. Read as UTF-8. */
  readonly path: string;
  /** The path in the parent, only for a renamed file. */
  readonly oldPath?: string;
  /** Lines; both are missing for a binary file. */
  readonly additions?: number;
  readonly deletions?: number;
  /** Set when the lines were not counted, unasked or since a partial clone lacks the contents; it may be a file with a text. */
  readonly isUncounted?: true;
  /** git's file modes, such as `100755`; zeros on the side that has no file. */
  readonly oldMode: string;
  readonly newMode: string;
  /** Full ids of the contents; zeros on the side that has none, a commit for a submodule. */
  readonly oldId: Sha;
  readonly newId: Sha;
}

/** The files a commit changed. */
export interface CommitFiles {
  /** The first parent, which they are compared with; missing when there is none here. */
  readonly parent?: Sha;
  /**
   * Set when the commit has a parent that a shallow clone left out: every file then looks added,
   * whatever the commit did.
   */
  readonly parentIsMissing?: true;
  /** In git's order, at most as many as the limit. */
  readonly files: readonly CommitFile[];
  /** How many the commit changed; more than `files` holds when the limit cut them. */
  readonly total: number;
}

/** One commit that changed a line. */
export interface LineChange extends HistoryEntry {
  /**
   * The file's path in this commit. It and `line` are missing for a merge that wrote the line
   * unlike each of its parents: git does not tell the place there.
   */
  readonly path?: string;
  /** The line in this commit, from 1; the first that changed when it was several. */
  readonly line?: number;
  /** The same place in the parent; missing with `line`, and when this commit added the file. */
  readonly previous?: {
    readonly commit: Sha;
    readonly path: string;
    readonly line: number;
  };
  /**
   * Set when a shallow clone left out what was before this commit, so that nothing tells whether
   * it changed the line.
   */
  readonly parentIsMissing?: true;
}

/** Where a line comes from, as blame tells it. */
export interface LineOrigin {
  readonly commit: Sha;
  /** The file's path in that commit. */
  readonly path: Uint8Array;
  /** The line there, from 1. */
  readonly line: number;
  /** The content before the commit; missing when the commit added the file. */
  readonly previous?: { readonly commit: Sha; readonly path: Uint8Array };
}

/** A line after a commit, and before it. */
export interface LineDiff {
  readonly added: string;
  /** Missing when the commit put the line where none was. */
  readonly removed?: string;
}

/** Lines of a file in one commit, from the first to the last, itself among them. */
export interface LineRange {
  /** From 1. */
  readonly line: number;
  /** The same line when missing. */
  readonly lastLine?: number;
}

/** Lines to follow back from a commit. */
export type LinePlace = Pick<LineOrigin, 'commit' | 'path'> & LineRange;

/** How the history of lines is read. */
export interface LineHistoryOptions extends ReadOptions {
  /**
   * Called with all commits that were found so far, whenever there are more. git goes back to the beginning of
   * the history when lines have few changes, and the newest are there long before.
   */
  readonly onEntries?: (soFar: readonly LineChange[]) => void;
}

/** The commits that changed a line, or any of several, newest first. */
export interface LineHistory {
  readonly entries: readonly LineChange[];
  /** There are more changes than were read. */
  readonly truncated: boolean;
}
