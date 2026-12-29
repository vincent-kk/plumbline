import type { WriteCall } from './writeCall';

/** The repository a call changes. */
export interface WriteTarget {
  /** Absolute path of the worktree top level, where git runs. */
  readonly root: string;
  /** The git folder that all worktrees of the repository share. */
  readonly commonDir: string;
}

/**
 * What a call does while it runs: talk to a remote, change this repository, or only make
 * objects that nothing refers to yet.
 */
export type WriteStep = 'network' | 'local' | 'compute';

/** How a call ended. `text` is what git and the hooks said, without credentials. */
export type WriteEnd =
  /** git ended by itself; the caller reads the code. */
  | {
      readonly kind: 'exited';
      readonly exitCode: number;
      readonly stdout: Uint8Array;
      readonly text: string;
      /**
       * What a local step said on standard output when it failed with an empty `text`, cut and masked like that. `git
       * rebase --continue` gives its reason only there. What talks to a remote prints lists for a program.
       */
      readonly said?: string;
    }
  /** Stopped by `cancel`, stopped by `force`, or ended by a signal from elsewhere. */
  | {
      readonly kind: 'cancelled' | 'forced' | 'killed';
      readonly text: string;
    }
  /** git could not be started; `code` is the system's. */
  | { readonly kind: 'not-started'; readonly code: string };

/** The ways to stop a call. */
export interface WriteStops {
  /** Heard while nothing of this repository changes; a local step goes on to its end. */
  readonly cancel?: AbortSignal;
  /**
   * Heard in every step, for a hook that never ends. What a local step leaves then may be a
   * state that git itself does not know how to end.
   */
  readonly force?: AbortSignal;
}

/** Runs one call of a held repository. */
export type WriteOne = (
  call: WriteCall,
  stops?: WriteStops,
) => Promise<WriteEnd>;

/** The single way the extension changes a repository for the user. */
export interface GitWriter {
  /**
   * Keeps every other write out of a repository while `body` runs its calls one by one.
   * @returns What `body` gave, or `held: false` at once when a write runs there already.
   * @throws TypeError (as a rejection) in a workspace the user does not trust, because hooks run
   *   code of the repository.
   */
  hold<T>(
    target: WriteTarget,
    body: (write: WriteOne) => Promise<T>,
  ): Promise<
    { readonly held: true; readonly value: T } | { readonly held: false }
  >;
}
