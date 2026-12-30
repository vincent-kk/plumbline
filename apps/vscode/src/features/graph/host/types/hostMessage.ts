import type { FilesView } from '#vscode/tools/page-kit';
import type { CommitFile } from '@plumbline/tools/blame-engine/history';
import type {
  Answer,
  OperationName,
  Operations,
  Refusal,
  RunningStep,
} from '@plumbline/features/graph/actions';
import type {
  GraphChanges,
  GraphPiece,
  GraphRefs,
} from '@plumbline/features/graph/data';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import type { Html } from '@plumbline/tools/safe-text';
import type { GitError, Sha } from '@plumbline/tools/git';
import type { LIMITS } from '../constants/limits';
import type { HOST_REFUSAL } from '../constants/refusals';
import type { GraphColumns, GraphFilters, GraphForm } from './graphForm';
import type { NoteAct } from './note';

/** Why the host did nothing. */
export type HostRefusal = (typeof HOST_REFUSAL)[keyof typeof HOST_REFUSAL];

/** What an answer carries. */
interface Answered {
  /** That of the message it answers. */
  readonly request: number;
}

/** What a row says besides its numbers. Others wrote it, so it is a text and nothing more. */
export interface RowText {
  readonly author: string;
  /** In Unix seconds. */
  readonly authorTime: number;
  readonly title: string;
}

/** What rows say that follow each other. */
export interface RowTexts {
  /** The row of the first text. */
  readonly first: number;
  readonly texts: readonly RowText[];
}

/** What is known of the pull request of a commit whose menu is open. */
export type KnownPull =
  /** One whose page can be opened, also while nobody has confirmed its number. */
  | { readonly kind: 'number'; readonly number: number }
  | { readonly kind: 'none' }
  /** The answer is on its way. */
  | { readonly kind: 'waiting' }
  /** GitHub is asked only when the user presses. */
  | { readonly kind: 'unasked' }
  /** Nobody can tell. Without a circumstance it was git that failed. */
  | ({ readonly kind: 'unknown' } & Pick<
      PullTrace,
      'circumstance' | 'host' | 'limitedUntil'
    > & {
        /** Where the sign-in for the host came from. */
        readonly authSource?: 'gh' | 'vscode';
      });

/** A file in a list. */
export interface ListedFile extends Pick<
  CommitFile,
  'status' | 'path' | 'oldPath' | 'additions' | 'deletions' | 'isUncounted'
> {
  /** Whether it has a text to compare; a submodule has none. */
  readonly canCompare: boolean;
}

/** Changed files. */
export interface FileList {
  readonly files: readonly ListedFile[];
  /** More than `files` holds when the limit cut them. */
  readonly total: number;
  /** A shallow clone left the parent out, so that every file looks added. */
  readonly parentIsMissing?: true;
}

/** How far a graph is read, and what is to be known about it. */
export interface GraphState {
  readonly reading: 'reading' | 'whole' | 'failed';
  /** The rows that were told; none in a whole graph is a repository without a commit. */
  readonly rows: number;
  /** Set with `failed`. */
  readonly error?: GitError['kind'];
  /** Set when the history ends at a row because a shallow clone was cut there; its flag tells which. */
  readonly isCut?: true;
  /** Set when the repository has no commit-graph, without which the first rows come late. */
  readonly isUnindexed?: true;
  /** Set while the system refuses the watch: a change can be told a minute late. */
  readonly isWatchLost?: true;
}

/**
 * An operation with what it is asked with, in the names and ids of `graph/actions`. A sentence about it
 * needs nothing that the page would have to remember.
 */
interface About<N extends OperationName> {
  readonly operation: N;
  readonly input: Operations[N]['input'];
}

/** What an operation would do, or why it can do nothing. */
export type PreviewTold<N extends OperationName> = Answered & {
  readonly kind: 'preview';
} & About<N> &
  (
    | {
        /** `run` needs it. */
        readonly preview: number;
        readonly facts: Operations[N]['facts'];
        /** The files whose text in an editor is not saved, by their paths in the worktree; missing without one. */
        readonly unsaved?: readonly string[];
        /** The remote has the branch no more that a push goes to, so that it would make it there again. */
        readonly isGoneThere?: true;
      }
    | { readonly refusal: Refusal }
    | { readonly error: GitError['kind'] }
  );

/** The run that is spoken of, and the preview that it was started with. */
interface OfRun {
  readonly run: number;
  readonly preview: number;
}

/** The step that a run is at. */
export type StepTold<N extends OperationName> = OfRun &
  About<N> & {
    readonly kind: 'step';
    readonly step: RunningStep;
    readonly canCancel: boolean;
    readonly canForceStop: boolean;
  };

type NeedsInput = Extract<Answer, { readonly kind: 'needs-input' }>;
type Cancelled = Extract<Answer, { readonly kind: 'cancelled' }>;
/** An answer as the page is told it: the command is the one for the shell of the user. */
export type HostAnswer<N extends OperationName = OperationName> =
  | Exclude<Answer<N>, NeedsInput | Cancelled>
  | (Omit<NeedsInput, 'command'> & {
      /** Missing when it cannot be written for that shell. */
      readonly command?: string;
    })
  | (Omit<Cancelled, 'locks'> & {
      readonly locks?: {
        readonly files: readonly string[];
        /** Missing when it cannot be written for that shell. */
        readonly command?: string;
      };
    })
  /** The repository could not be read after the run, so that nobody knows what it did. */
  | { readonly kind: 'unknown' };

/** How a run ended. */
export type RunEnded<N extends OperationName> = OfRun &
  About<N> & {
    readonly kind: 'run-ended';
    /** Those of the preview: the only place of the ids of what a run took away before it stopped. */
    readonly facts: Operations[N]['facts'];
    readonly answer: HostAnswer<N>;
    /** Set when it ended while no page showed the repository, or that was hidden. */
    readonly isLate?: true;
  };

/** What is told about an operation. */
export type OperationTold<N extends OperationName = OperationName> = {
  readonly [M in N]: PreviewTold<M> | StepTold<M> | RunEnded<M>;
}[N];

/**
 * Why the graph does not go to a commit: the filters hide it, no branch and no tag has it, one can have it before the end of a
 * shallow clone, this clone does not hold it, git could not tell, or its repository left the window.
 */
export type SeekEnd =
  'hidden' | 'apart' | 'cut-off' | 'missing' | 'unread' | 'no-repository';

/** A branch that the user can choose to see. */
export interface ListedBranch {
  /** The whole name, by which it is chosen. */
  readonly ref: string;
  /** Without `refs/heads/`, or without `refs/remotes/` and the remote. */
  readonly name: string;
  /** Of a remote-tracking branch; empty when it is in the folder of no remote. */
  readonly remote?: string;
  /** Where it leads to: a local and a remote one at the same commit can be one in the list. */
  readonly commit: Sha;
  /** The whole name of what a local one follows. */
  readonly upstream?: string;
  /** The top level of another worktree that has a local one checked out, so that it cannot be switched to here. */
  readonly otherWorktree?: string;
}

/** Everything the page is told. */
export type HostMessage =
  /** A repository was opened; what the page showed before is over. */
  | {
      readonly kind: 'opened';
      readonly token: string;
      /** The names of the repositories of the window. */
      readonly repositories: readonly string[];
      /** Which of them it is; missing when there is none. */
      readonly place?: number;
      /**
       * Names it after the window was closed. The page only keeps it as the `repository` of its state, and it is
       * only compared with those of the window.
       */
      readonly key?: string;
      /** Why git could not tell of a repository of the window, which may be missing among these. */
      readonly unfound?: GitError['kind'];
      readonly filters: GraphFilters;
      readonly form: GraphForm;
      readonly columns: GraphColumns;
      readonly filesView: FilesView;
      readonly limits: typeof LIMITS;
    }
  /** The window has other repositories now; the page goes on with the one that it shows. */
  | {
      readonly kind: 'repositories';
      /** As in `opened`, and so are the others. */
      readonly repositories: readonly string[];
      readonly place: number;
      readonly unfound?: GitError['kind'];
    }
  /** Changed files are shown in another way now, whoever chose it. */
  | { readonly kind: 'files-view'; readonly filesView: FilesView }
  /**
   * The filters or the form are others now, by the request that it answers. A page that has asked for others since passes it
   * over, and waits for the answer to those.
   */
  | (Answered & {
      readonly kind: 'form';
      readonly filters: GraphFilters;
      readonly form: GraphForm;
    })
  /** The references to name, before any row that depends on them. */
  | {
      readonly kind: 'refs';
      /** Those that the filters leave. */
      readonly refs: GraphRefs;
      /** Names in `onlyBranches` that are no longer there. */
      readonly missing: readonly string[];
      readonly remotes: readonly string[];
      /** How far the present branch is from the one it follows, in commits. */
      readonly distance?: { readonly ahead: number; readonly behind: number };
      /**
       * The whole name of the one it follows, when a pull or a fetch of this window found that its remote has no such
       * branch any more. There is no distance then: nothing can be pulled from it, however far it is.
       */
      readonly goneUpstream?: string;
    }
  /** All branches to choose from, whatever the filters and the choice hide. It comes when they are others than before. */
  | {
      readonly kind: 'branches';
      /** The whole name of the one that is checked out; missing when none is, or while it has no commit. */
      readonly current?: string;
      /** The local ones first, and both in the order of git. */
      readonly branches: readonly ListedBranch[];
    }
  /** The next rows. A piece whose `firstRow` is 0 begins the graph with this count. */
  | {
      readonly kind: 'rows';
      readonly graph: number;
      readonly piece: GraphPiece;
      /** Those that are known already, also of rows before it, so that a page without a graph is drawn with titles. */
      readonly texts?: readonly RowTexts[];
    }
  /** From now on the page shows this graph and no longer the one before. */
  | {
      readonly kind: 'place';
      readonly graph: number;
    }
  /** Where the selected commits are in it. */
  | {
      readonly kind: 'selection';
      readonly graph: number;
      readonly rows: readonly number[];
      /** How many of them are not there; until the graph is whole they may still come. */
      readonly gone: number;
    }
  /**
   * The commits of the present branch that can be joined or moved, from the newest down to the first
   * merge. It comes again, whole, when more of them were read.
   */
  | {
      readonly kind: 'own';
      readonly graph: number;
      /** At most `LIMITS.rowsNamedMax`; none when `HEAD` is on no branch. */
      readonly rows: readonly number[];
    }
  | {
      readonly kind: 'state';
      readonly graph: number;
      readonly state: GraphState;
    }
  | ({
      readonly kind: 'texts';
      readonly graph: number;
    } & RowTexts)
  /** Whether the last rewrite in this window can be taken back now, and what it did. */
  | {
      readonly kind: 'undo';
      /** Missing when there is none, or when the branch went on since. */
      readonly of?: 'join' | 'move';
      /** The commit that it made last, by which it is asked for. */
      readonly commit?: Sha;
    }
  /** A button beside a note of the page was pressed; a copy is done by then. */
  | {
      readonly kind: 'note-act';
      readonly act: Exclude<NoteAct, { readonly kind: 'copy' }>;
    }
  /**
   * Another view named a commit: the page goes to it, or waits for its row. It comes again with a reason when there is
   * nothing to wait for any more.
   */
  | {
      readonly kind: 'seek';
      /** Names the search, of which only the last one counts. */
      readonly seek: number;
      readonly commit: Sha;
      readonly why?: SeekEnd;
    }
  /** What is not committed yet. */
  | {
      readonly kind: 'changes';
      readonly changes: GraphChanges;
    }
  /** What is known of the pull request of the commit that `follow-pull` named. It comes again, for the same request, when something else is known. */
  | (Answered & { readonly kind: 'pull-request'; readonly pull: KnownPull })
  | (Answered & {
      readonly kind: 'details';
      /** Names what is told here in later messages. */
      readonly details: number;
      readonly graph: number;
      readonly row: number;
      /** What `Commit Details` shows of the commit, made by the gates of `safe-text`. */
      readonly piece: Html;
      /** Missing while they are not read; `files` follows then. */
      readonly files?: FileList;
    })
  /** The files of a commit whose details were told before, or other ones after the repository changed. */
  | {
      readonly kind: 'files';
      readonly details: number;
      /** Missing when they could not be read. */
      readonly files?: FileList;
    }
  /** The piece of `Commit Details` is another one, as when a pull request was found. */
  | {
      readonly kind: 'piece';
      readonly details: number;
      readonly piece: Html;
    }
  | (Answered & {
      readonly kind: 'compared';
      readonly details: number;
      readonly graph: number;
      readonly rows: readonly [number, number];
      readonly files: FileList;
    })
  /** What was found; it comes again for a graph that was read anew. */
  | (Answered & {
      readonly kind: 'found';
      readonly graph: number;
      readonly state:
        /** The titles that are not known yet are read first. */
        'reading' | 'done' | 'bad-pattern' | 'too-slow';
      /** The rows from the top; none unless `done`. */
      readonly rows: Uint32Array<ArrayBuffer>;
    })
  | OperationTold
  /** A message that has no other answer was heard and done. */
  | (Answered & { readonly kind: 'done' })
  | (Answered & { readonly kind: 'refused'; readonly reason: HostRefusal });
