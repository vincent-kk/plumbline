import type { GitError, Result, Worktree } from '#core/tools/git';

/** A worktree as discovery found it; passes straight to the `git` runner. */
export interface RepoWorktree extends Worktree {
  /** The worktree's own git folder: `.git`, or `.git/worktrees/<name>` for a linked worktree. */
  readonly gitDir: string;
  /** The folder its references and objects live in; equal to `gitDir` in a main worktree. */
  readonly commonDir: string;
  /** A remote is a promisor, so blame must not run without a user action (card `bl-10`). */
  readonly partialClone: boolean;
}

/** A file and the worktree it belongs to. */
export interface LocatedFile {
  readonly worktree: RepoWorktree;
  /** The path from the worktree top level, as the bytes of git's prefix and the file name. */
  readonly path: Uint8Array;
}

/** Finds the worktree of a file and remembers the answer per folder (card `repo-1`). */
export interface RepoLocator {
  /**
   * @param filePath - Absolute path of a file on disk.
   * @param signal - Ends the wait. git is stopped once nobody waits for the answer about the folder.
   * @returns The file in its worktree, `undefined` outside any repository, or the
   *   failure, such as `dubious-ownership`, that the caller shows.
   */
  locate(
    filePath: string,
    signal?: AbortSignal,
  ): Promise<Result<LocatedFile | undefined, GitError>>;
  /**
   * Gives a worktree that was located in this session, also after a `forget` of everything.
   * @param gitDir - The worktree's git folder.
   */
  known(gitDir: string): RepoWorktree | undefined;
  /**
   * Hears of every worktree that `known` did not give before.
   * @returns What ends the listening.
   */
  onKnown(listener: (wt: RepoWorktree) => void): { dispose(): void };
  /**
   * Drops remembered answers: those of one worktree when its git folder vanished, or
   * all of them when the workspace folders changed.
   * @param gitDir - The worktree's git folder; omit it to forget everything.
   */
  forget(gitDir?: string): void;
}

/** What may have changed in a worktree's git folders (card `repo-2`). */
export interface RepoChange {
  readonly head: boolean;
  readonly refs: boolean;
  readonly shallow: boolean;
  readonly grafts: boolean;
  /** The worktree's git folder no longer exists. */
  readonly gone: boolean;
  /**
   * The system refuses the watch at the moment. It is opened again by itself, and until then a
   * change can be told a minute late.
   */
  readonly stopped: boolean;
}
