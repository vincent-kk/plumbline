import { GIT_ERROR } from '../../constants/errorKinds';
import type { GitError } from '../../types/gitError';

/** How one git process ended, as `startGit` observed it. */
export interface ProcessEnd {
  /** System error code when the process could not be started, such as `ENOENT`. */
  readonly spawnErrorCode?: string;
  /** With `ENOENT`: the working folder was missing, not the git executable. */
  readonly cwdMissing?: boolean;
  /** The caller's abort signal fired before the process ended. */
  readonly cancelled: boolean;
  /** Exit code, or `null` when the process ended on a signal or never started. */
  readonly exitCode: number | null;
  /** Ending signal, or `null`. */
  readonly signal: string | null;
  /** The beginning of standard error, decoded as UTF-8. */
  readonly stderr: string;
}

/** The stderr texts of a `--no-lazy-fetch` call that needed an object not yet fetched (card `git-5`). */
const NOT_FETCHED_MESSAGES: readonly RegExp[] = [
  /from promisor remote/,
  /Cannot read blob/,
  /unable to read tree/,
  /unable to read [0-9a-f]{40}/,
  /bad tree object [0-9a-f]{40}/,
  /^fatal: git cat-file .*: bad file$/m,
];

/** The stderr fragment of a repository whose owner git does not trust. */
const DUBIOUS_OWNERSHIP_MARKER = 'detected dubious ownership';

/**
 * Classifies how a git process ended (card `git-6`). A non-zero exit or a signal is
 * a failure whatever git printed; the stderr text is English because the scrubbed
 * environment sets `LC_ALL=C`.
 *
 * @param end - The observed end of the process.
 * @param background - The call ran with `--no-lazy-fetch`; only then can it fail
 *   with `data-not-fetched`.
 * @returns The failure, or `undefined` when git exited 0.
 */
export function classifyExit(
  end: ProcessEnd,
  background: boolean,
): GitError | undefined {
  if (end.spawnErrorCode !== undefined) {
    return end.spawnErrorCode === 'ENOENT' && end.cwdMissing !== true
      ? { kind: GIT_ERROR.gitMissing }
      : { kind: GIT_ERROR.spawnFailed, code: end.spawnErrorCode };
  }
  if (end.cancelled) {
    return { kind: GIT_ERROR.cancelled };
  }
  if (end.exitCode === null) {
    return { kind: GIT_ERROR.killed, signal: end.signal ?? 'unknown' };
  }
  if (end.exitCode === 0) {
    return undefined;
  }
  if (end.exitCode === 128) {
    return classifyFatal(end.stderr, background);
  }
  if (end.exitCode === 129) {
    return { kind: GIT_ERROR.usage, code: 129 };
  }
  return { kind: GIT_ERROR.exit, code: end.exitCode, stderr: end.stderr };
}

/**
 * @param stderr - Standard error of a call that exited 128.
 * @param background - The call ran with `--no-lazy-fetch`.
 */
function classifyFatal(stderr: string, background: boolean): GitError {
  if (stderr.includes(DUBIOUS_OWNERSHIP_MARKER)) {
    return { kind: GIT_ERROR.dubiousOwnership };
  }
  if (
    background &&
    NOT_FETCHED_MESSAGES.some((message) => message.test(stderr))
  ) {
    return { kind: GIT_ERROR.dataNotFetched, stderr };
  }
  return { kind: GIT_ERROR.fatal, code: 128, stderr };
}
