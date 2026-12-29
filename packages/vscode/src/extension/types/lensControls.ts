import type { Blame, BlameSnapshot } from '#vscode/features/blame';
import type { BeforeOpening } from '../lib/commands/createTitleAnswer';
import type {
  HistoryActs,
  CommitPieces,
  SideBarSnapshot,
} from '#vscode/features/commit-details';
import type { PageWay } from '#vscode/tools/revisions';

/** The state of the lenses that a test in a real window reads. */
export interface LensSnapshot extends Omit<BlameSnapshot, 'documents'> {
  /** What each view of the side bar showed last. */
  readonly sideBar: SideBarSnapshot;
  readonly documents: readonly (BlameSnapshot['documents'][number] & {
    /** Code lens timing from when the document was shown, and the symbol lines resolved. */
    readonly codeLens?: {
      readonly firstProvideMs: number;
      readonly firstResolveMs?: number;
      readonly resolvedLines: readonly number[];
    };
  })[];
}

/** What the extension drives on the blame. */
type BlameControls = Omit<
  Blame,
  | 'cursor'
  | 'dispose'
  | 'documentOf'
  | 'onChange'
  | 'snapshot'
  | 'standInOf'
  | 'watchPulls'
>;

/** What the extension drives on the lenses besides disposing them. */
export interface LensControls extends BlameControls {
  /** The state of every open document, for tests. */
  snapshot(): LensSnapshot;
  /** Keeps `Commit Details` at its commit while the cursor moves, or lets it follow again. */
  pinCommitDetails(isPinned: boolean): void;
  /** Opens the file that a row of `Changed Files` names. */
  openChangedFile(asked: unknown): Promise<void>;
  /** Opens every file of the commit that `Changed Files` lists. */
  openChangedFiles(beforeOpening?: BeforeOpening): Promise<boolean>;
  /** Opens the files before or after those of a tab that has only some of a commit; `asked` is the address of that tab. */
  openOtherFilesOfCommit(
    way: PageWay,
    asked: unknown,
    beforeOpening?: BeforeOpening,
  ): Promise<boolean>;
  /** Draws the changed files again after `filesView` says something else. */
  filesViewChanged(): void;
  /** Tells that the settings about hosts are others now, by which a remote is a GitHub repository. */
  hostsChanged(): void;
  /** What `Commit Details` shows, for pages of other modules. */
  readonly commitPieces: CommitPieces;
  /** What the rows of the histories do. */
  readonly history: HistoryActs;
  /** Shows the history of the function that its argument, a `FunctionLink`, names in the side bar. */
  showFunctionHistory(args?: unknown): Promise<void>;
}
