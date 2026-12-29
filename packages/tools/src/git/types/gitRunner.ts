import type { GitError } from './gitError';
import type { Result } from './result';

/** A full commit id: 40 hexadecimal digits for SHA-1, 64 for SHA-256. */
export type Sha = string;

/** The worktree a call runs in; git starts with its top level as the working folder. */
export interface Worktree {
  /** Absolute path of the worktree top level. */
  readonly root: string;
  /** The folder that all worktrees of the repository share; its calls count together in the pool. */
  readonly commonDir?: string;
}

/** Per-call options. */
export interface RunOptions {
  /** Bytes written to git's standard input, which is then closed. */
  readonly stdin?: Uint8Array;
  /** Stops the call while it waits for a pool slot or while git runs. */
  readonly signal?: AbortSignal;
  /**
   * Names the repository that the call counts for, when the folder it runs in does not: one repository has
   * only a part of the pool.
   */
  readonly share?: string;
  /** Milliseconds after its start in which git has to end; for a question that only takes longer when git hangs. */
  readonly limitMs?: number;
  /** The call runs without a user action: adds `--no-lazy-fetch` (card `git-5`). */
  readonly background?: boolean;
  /** The user asked for this call; required by subcommands that write to the repository (card `git-10`). */
  readonly userAction?: boolean;
}

/** Glob path rules for a path-filter call; each list may be empty. */
export interface PathFilter {
  /** Paths or globs to keep, passed as `:(glob)<rule>`. */
  readonly include: readonly string[];
  /** Paths or globs to drop, passed as `:(exclude,glob)<rule>`. */
  readonly exclude: readonly string[];
}

/** The single way the extension starts git. */
export interface GitRunner {
  /**
   * Reads the installed git version and remembers a success until the executable a
   * start would run changes (its path, inode, size or modification time).
   *
   * @returns The version such as `2.56.1`, `version-unsupported` below the minimum,
   *   or the failure that prevented reading it.
   */
  version(): Promise<Result<string, GitError>>;

  /**
   * Runs one git call with the pinned prefix and collects its output.
   *
   * @param args - The subcommand and its arguments; the first element must not start
   *   with `-`. Throws `TypeError` when it does, or when a writing subcommand lacks
   *   `userAction`.
   * @returns Standard output as bytes, or the failure.
   */
  run(
    wt: Worktree,
    args: readonly string[],
    options?: RunOptions,
  ): Promise<Result<Uint8Array, GitError>>;

  /**
   * Runs a call whose paths are glob rules, with the path-filter prefix (card `git-2`).
   *
   * @param args - The subcommand and its arguments without `--` or paths; throws
   *   `TypeError` under the same rules as `run`, or when `args` contains `--`.
   * @param filter - The rules, each given the magic prefix and placed after `--`.
   * @returns Standard output as bytes, or the failure.
   */
  runPathFiltered(
    wt: Worktree,
    args: readonly string[],
    filter: PathFilter,
    options?: RunOptions,
  ): Promise<Result<Uint8Array, GitError>>;

  /**
   * Runs one git call and yields standard output as it arrives, holding a pool slot
   * until the iteration ends or stops. With `limitMs`, output that is not read by the limit can be lost and the
   * call fail, also when git has ended by then: the limit counts the time of the reader too.
   *
   * @param args - As for `run`, and thrown synchronously under the same rules.
   * @returns The output chunks; the iteration throws `GitRunError` after the last
   *   chunk when the call failed.
   */
  stream(
    wt: Worktree,
    args: readonly string[],
    options?: RunOptions,
  ): AsyncIterable<Uint8Array>;
}
