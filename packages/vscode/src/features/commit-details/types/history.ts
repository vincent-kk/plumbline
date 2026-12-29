import type {
  FileHistory,
  LineChange,
} from '@plumbline/core/tools/blame-engine/history';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** One commit in the history of a file or a line; the line is there in the history of one. */
export type HistoryChange = FileHistory['entries'][number] &
  Pick<LineChange, 'line'>;

/** Commits, newest first. */
export interface ChangeList {
  readonly entries: readonly HistoryChange[];
  /** There are more than were read. */
  readonly truncated: boolean;
}

/** What a view says of one history in place of what it says of others. */
export interface SourceTexts {
  /** What the history is about, for the head of the view. */
  readonly about: string;
  /** Above a list without a commit. */
  readonly none: string;
  /** When git could not read it. */
  readonly unread: string;
}

/** What a history can be read of, for one place of the cursor. */
export interface HistorySource {
  readonly kind: 'source';
  /** Differs for every place that has another history. */
  readonly key: string;
  readonly worktree: RepoWorktree;
  readonly texts?: SourceTexts;
  /** How long the cursor must stay before the read starts. */
  readonly restMs: number;
  /** Gives the newest commit where it is known without the history. */
  first?(): Promise<HistoryChange | undefined>;
  /**
   * @param onEntries - Called with all that was found so far, whenever there is more.
   * @returns `undefined` when git could not read it.
   */
  read(
    signal: AbortSignal,
    onEntries: (soFar: ChangeList['entries']) => void,
  ): Promise<ChangeList | undefined>;
  /** Reads all of it and lets git fetch for that; only for a press of the user. */
  fetch?(signal: AbortSignal): Promise<ChangeList | undefined>;
}

/** What stands in for a history: a reason, or that the blame still runs. */
export type NoHistory =
  | { readonly kind: 'note'; readonly text: string }
  | { readonly kind: 'waiting' };

/** What a history shows. */
export type HistoryModel =
  | NoHistory
  | {
      readonly kind: 'rows';
      readonly key: string;
      readonly worktree: RepoWorktree;
      readonly texts?: SourceTexts;
      readonly list: ChangeList;
      /** Whether it is the history, and not only its newest commits. */
      readonly isWhole: boolean;
      /** Set when the history could not be read; the list has what is known all the same. */
      readonly isFailed?: true;
      /** How it stands with the rest that the user asked for. */
      readonly rest?: 'fetching' | 'failed';
      /** The commit that took the place of the row that the user pressed for it. */
      readonly restCommit?: string;
    };

/** A row: a commit, by which a command finds it again, or a remark. */
export type HistoryNode =
  | {
      readonly kind: 'change';
      /** The id of the view it stands in. */
      readonly view: string;
      readonly commit: string;
      readonly change: HistoryChange;
      /** Set for the one that VS Code shall take for a row that was there, and leave the focus on it. */
      readonly id?: string;
    }
  | {
      readonly kind: 'remark';
      /**
       * Tells the row from the others of its view. One whose text changes needs it, or VS Code takes it for another row
       * and drops its selection.
       */
      readonly id?: string;
      readonly icon: string;
      readonly text: string;
      readonly tooltip?: string;
      /** The id of a command, which acts on the active editor unless it has an argument. */
      readonly command?: string;
      /** What the command is told: the id of the view that the row stands in. */
      readonly argument?: { readonly view: string };
    };

/** What tells the history of a file from that of a line. */
export interface HistoryTexts {
  readonly id: string;
  /** The last row of a list that was cut. */
  readonly cut: string;
  /** Above a list without a commit. */
  readonly none: string;
  /** Shown when git could not read it. */
  readonly failed: Extract<HistoryNode, { kind: 'remark' }>;
}
