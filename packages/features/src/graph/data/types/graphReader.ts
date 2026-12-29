import type { GitError, Result, Sha } from '@plumbline/tools/git';
import type { RepoChange, RepoWorktree } from '@plumbline/tools/repo';
import type { CommitText } from './commitText';
import type { ChosenRefs, GraphRefs, RefChoice } from './graphRefs';
import type { GraphOrder, GraphPiece } from './graphRows';

/** What a graph shows. */
export interface GraphRequest {
  readonly worktree: RepoWorktree;
  readonly choice: RefChoice;
  readonly order: GraphOrder;
  readonly firstParentOnly: boolean;
}

/** Hears what differs from what was told before. */
export interface GraphListener {
  /** All references that git told of, whatever the choice leaves of them: once for each time they were read, after `onRefs`. */
  onFound?(refs: GraphRefs): void;
  /** The references to name, before any row that depends on them. */
  onRefs(chosen: ChosenRefs): void;
  /**
   * The next rows. A piece whose `firstRow` is 0 begins a new graph, which takes the place of
   * the one before; it has no rows when there is nothing to show.
   * The first piece that the reader tells at all has `HEAD` in it, since a graph is opened there.
   * @param texts - With that piece, those of its first rows, or of the rows around `HEAD` when it lies below them, by their commits: a screen that shows
   *   nothing yet would else be drawn without them. In the second case those of its first rows come with the next piece.
   */
  onPiece(piece: GraphPiece, texts?: ReadonlyMap<Sha, CommitText>): void;
}

/** Keeps the data of one graph up to date. */
export interface GraphReader {
  /**
   * Reads what a request needs and was not read yet. The read before it ends, except that
   * references that are being read are told first, and that rows both need are read once.
   * @param change - What a watch heard since the read before; without it anything may differ.
   * @returns Whether all was read; the failure is `cancelled` when a later read ended it.
   */
  read(
    request: GraphRequest,
    change?: RepoChange,
  ): Promise<Result<undefined, GitError>>;
  /** Ends a running read; nothing is told any more. */
  dispose(): void;
}
