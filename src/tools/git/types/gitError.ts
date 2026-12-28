import type { GIT_ERROR } from '../constants/errorKinds';

/**
 * Why a git call failed. Every non-zero exit and every signal is a failure, whatever
 * git printed; the kinds follow cards `git-6` and `git-7`.
 */
export type GitError =
  /** No git executable was found on the search path. */
  | { kind: typeof GIT_ERROR.gitMissing }
  /** The installed git is older than the minimum version; `version` is the line it printed, such as `git version 2.40.0`. */
  | { kind: typeof GIT_ERROR.versionUnsupported; version: string }
  /** git refused the repository for its owner; shown to the user and never cached. */
  | { kind: typeof GIT_ERROR.dubiousOwnership }
  /** git exited 128 with a `fatal:` message, such as a missing path or a bad revision. */
  | { kind: typeof GIT_ERROR.fatal; code: 128; stderr: string }
  /** git exited 129: the arguments were not valid for the subcommand. */
  | { kind: typeof GIT_ERROR.usage; code: 129 }
  /** A background call with `--no-lazy-fetch` needed an object a partial clone has not fetched. */
  | { kind: typeof GIT_ERROR.dataNotFetched; stderr: string }
  /** Any other non-zero exit; the caller interprets codes that carry an answer. */
  | { kind: typeof GIT_ERROR.exit; code: number; stderr: string }
  /** git could not be started for a reason other than "not found"; `code` is the system error code. */
  | { kind: typeof GIT_ERROR.spawnFailed; code: string }
  /** git started but its output stream failed; `code` is the stream's error code, `EIO` when it has none. */
  | { kind: typeof GIT_ERROR.outputFailed; code: string }
  /** git ended on a signal that this layer did not send. */
  | { kind: typeof GIT_ERROR.killed; signal: string }
  /** The caller's abort signal stopped the call, while it waited or while it ran. */
  | { kind: typeof GIT_ERROR.cancelled };
