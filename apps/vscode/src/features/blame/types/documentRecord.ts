import type { TextEditor } from 'vscode';
import type { VersionSource } from './documentSource';
import type { LineSpan } from './lineSpan';
import type {
  BlameAnswer,
  BlameGroup,
  FileBlame,
} from '@plumbline/tools/blame-engine';
import type { Sha } from '@plumbline/tools/git';
import type { LocatedFile, RepoWorktree } from '@plumbline/tools/repo';
import type { StatusText } from '../lib/rules/statusFor';

/** What the lenses know of one open file document. */
export interface DocumentRecord {
  /** Bumped by every refresh; a result of an older refresh is dropped. */
  generation: number;
  file?: LocatedFile;
  /** What a document shows that is no file on the disk. */
  shows?: VersionSource['shows'];
  head?: Sha;
  answer?: BlameAnswer;
  /**
   * The commits at which a shallow clone ended when the table was asked for, to which git gives every older line too. It goes with
   * the table that is shown, since the clone can be deepened while that stays.
   */
  cut?: ReadonlySet<Sha> | undefined;
  /** What `readFileMark` told of the file just before `answer` was asked for. */
  fileMark?: string | undefined;
  status?: StatusText;
  /** Set when git finds no history because the file is still to be committed, and does not ignore it. */
  isNew?: boolean;
  /** When the file was last written, in Unix seconds, or last edited until it was read again; unset when that is not known. */
  writtenAt?: number | undefined;
  /** The user fetches what its blame lacks, whatever refreshes the document meanwhile. */
  isFetching?: true;
  /** Set once a refresh came to its end, whatever it found; before that nothing is known. */
  isSettled?: true;
  readonly shownAt: number;
  /** The editor of the document the user was in last, and when they came there. */
  lastActive?: { readonly editor: TextEditor; readonly at: number };
  firstTextMs?: number;
  lineEnd?: { line: number; text: string };
  /** Ranges the last `setDecorations` call for this document passed. */
  decorationRanges?: number;
  /** What whole-file blame last drew: ranges per band. */
  fileBlame?: { bands: number[] };
  /** Where the column of commits was drawn last, and how many lines of it tell of one; unset without the column. */
  commitColumn?: { lines: readonly LineSpan[]; commits: number } | undefined;
  /** Stops the git work of a refresh that a newer refresh replaced. */
  refreshAbort?: AbortController;
  recheckTimer?: NodeJS.Timeout;
  /** The latest recheck of this record; an earlier one it replaced leaves its slot alone. */
  recheckRun?: symbol;
  /**
   * Where the running blame, or the marks run after it, started; a reference change at
   * the same `HEAD` keeps it (card `bl-13`). Unset when none runs.
   */
  blaming?: {
    readonly worktree: RepoWorktree;
    readonly head: Sha;
    /** Set once such a change came while the blame ran, after which its answer may be one of before. */
    isOvertaken?: true;
  };
  /** When the running blame request started (`performance.now()`); unset when none runs. */
  requestedAt?: number;
  /** Milliseconds that the last refresh took, or at least took when it was replaced before its end. */
  tookMs?: number;
  /** The groups the running blame streamed so far, in arrival order. */
  arrived?: BlameGroup[];
  /**
   * What moves the table of the running blame along each edit since it began, in their order; unset where it began with
   * unsaved text, to which its table does not belong.
   */
  missed?: ((blame: FileBlame) => FileBlame | undefined)[];
  /** The line count of the file the running blame streams. */
  arrivedLineCount?: number;
  /**
   * Set where the table went because it could not follow an edit: whether the blame of the unsaved text is still to come,
   * or there is none before the next save.
   */
  unsavedText?: 'awaited' | 'unread';
  /** Blames the unsaved text once typing pauses (card `bl-11`). */
  editTimer?: NodeJS.Timeout;
  /**
   * Refreshes a changed document that VS Code still calls clean, unless it is told to be dirty before, or one whose file was
   * written while it was blamed.
   */
  savedTimer?: NodeJS.Timeout;
  /** Set once VS Code read the text again since the file was written. The times are of `performance.now()`. */
  reload?: {
    /** When it was blamed last for that. */
    readonly blamedAt?: number | undefined;
    /** When the first write was told that waits for its blame. */
    readonly since: number;
    /** The `savedTimer` that such a write set; another one was set for another reason. */
    readonly timer?: NodeJS.Timeout | undefined;
  };
}
