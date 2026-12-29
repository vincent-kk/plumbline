import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { CommitActName } from '#vscode/features/commit-details';
import type { GraphColumns, GraphFilters, GraphForm } from './graphForm';
import type { Note } from './note';
import type { PageChoices, PageInputs } from './pageInput';

/** What every message but the first carries. */
interface Said {
  /** That of `opened`. */
  readonly token: string;
  /** The page's own count of its messages, which an answer repeats. */
  readonly request: number;
}

/** What a message carries that names rows. */
interface OfGraph {
  /** The count of the graph they are rows of. */
  readonly graph: number;
}

/** What is looked for in the titles, the authors, the ids and the names of the references. */
export interface Search {
  /** Nothing ends the search. */
  readonly text: string;
  readonly isCaseSensitive: boolean;
  /** Whether it is a regular expression. */
  readonly isPattern: boolean;
}

/** Asks what an operation would do. It changes nothing. */
type PreviewAsked = {
  readonly [N in OperationName]: Said &
    OfGraph & {
      readonly kind: 'preview';
      readonly operation: N;
      readonly input: PageInputs[N];
    };
}[OperationName];

/** Has it done after the user agreed. */
type RunAsked = {
  readonly [N in OperationName]: Said & {
    readonly kind: 'run';
    /** The number of the preview that the user saw; it can be used once. */
    readonly preview: number;
    readonly operation: N;
    readonly choice: PageChoices[N];
  };
}[OperationName];

/** What can be asked for about a run that goes on, or that ended last. */
type RunWord =
  /** Ends it, unless a local step runs. */
  | 'cancel'
  /** Opens a terminal with the command of `needs-input` in it; the user has to start it. */
  | 'open-terminal';

type RunSpokenOf =
  | {
      readonly [K in RunWord]: Said & {
        readonly kind: K;
        readonly run: number;
      };
    }[RunWord]
  /** Stops a local step, for a hook that never ends; another one that runs by then goes on. */
  | (Said & {
      readonly kind: 'force-stop';
      readonly run: number;
      /** The name that was told with the step. */
      readonly step: string;
    });

/** Everything the page may say. */
export type PageMessage =
  /** The page can hear, also after VS Code made it anew. The answer is `opened`. */
  | { readonly kind: 'ready' }
  /** Opens another repository, by its place in `opened`. */
  | (Said & { readonly kind: 'choose-repository'; readonly place: number })
  | (Said & { readonly kind: 'filter'; readonly filters: GraphFilters })
  | (Said & { readonly kind: 'form'; readonly form: GraphForm })
  | (Said & { readonly kind: 'columns'; readonly columns: GraphColumns })
  /** Has changed files shown as a list or as a tree everywhere; `files-view` tells of it. */
  | (Said & { readonly kind: 'files-view'; readonly isList: boolean })
  | (Said & { readonly kind: 'refresh' })
  /**
   * Tells which rows are on the screen. Their texts follow with those of `LIMITS.textMargin` rows before and after them, which
   * the page draws ahead.
   */
  | (Said &
      OfGraph & {
        readonly kind: 'visible';
        readonly first: number;
        /** The last one, itself among them. */
        readonly last: number;
      })
  /** Tells which commits are selected, so that they are found again in another graph. */
  | (Said &
      OfGraph & { readonly kind: 'select'; readonly rows: readonly number[] })
  | (Said & OfGraph & { readonly kind: 'details'; readonly row: number })
  /** Asks for the files that differ between two commits, the older one first. */
  | (Said &
      OfGraph & {
        readonly kind: 'compare';
        readonly rows: readonly [number, number];
      })
  /** Names a file by its path. Its place in the list that the page shows tells it from another one that reads the same. */
  | (Said & {
      readonly kind: 'file';
      /** The number that came with the list. */
      readonly details: number;
      readonly file: number;
      readonly path: string;
      readonly act: 'open-change' | 'open-file' | 'copy-path';
    })
  /** A button in the piece of `Commit Details` was pressed. */
  | (Said & {
      readonly kind: 'piece-act';
      readonly details: number;
      readonly name: CommitActName;
      /** Which one of several, as the button says. */
      readonly at?: number;
    })
  /** The menu of a commit is open: `pull-request` tells of it until `leave-pull`, or until another one is followed. */
  | (Said & OfGraph & { readonly kind: 'follow-pull'; readonly row: number })
  | (Said & { readonly kind: 'leave-pull' })
  /** Asks GitHub about the commit that is followed, since the user pressed for it. */
  | (Said & {
      readonly kind: 'look-up-pull';
      /** The request that followed it. */
      readonly follow: number;
    })
  /** Opens the page of the pull request that the menu of the commit named, whatever is known by now. */
  | (Said &
      OfGraph & {
        readonly kind: 'open-pull';
        readonly row: number;
        readonly number: number;
      })
  | (Said & { readonly kind: 'search'; readonly search: Search })
  /** Opens the view of VS Code in which conflicts are solved. */
  | (Said & { readonly kind: 'open-source-control' })
  /** Has VS Code show something; `note-act` tells of a button that was pressed there. */
  | (Said & Note & { readonly kind: 'notify' })
  /** Takes away the filters that hid the commit of this `seek`, and looks for it again. */
  | (Said & { readonly kind: 'unfilter'; readonly seek: number })
  /** Runs the command that writes the commit-graph. */
  | (Said & { readonly kind: 'optimize' })
  | PreviewAsked
  | RunAsked
  | RunSpokenOf;
