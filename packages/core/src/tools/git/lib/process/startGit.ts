import type { ChildProcess } from 'node:child_process';
import { Socket } from 'node:net';
import { Readable } from 'node:stream';
import {
  endTree,
  exitOf,
  isTreeAlive,
  launcherOf,
  startChild,
  systemKind,
  type EndOrder,
} from '#core/tools/platform';
import { UNNAMED_START_ERROR } from '../../constants/processEnds';
import type { ProcessEnd } from './classifyExit';
import { createErrorText } from './createErrorText';
import { outlivingGit } from './outlivingGit';
import { startFailure } from './startFailure';

/**
 * How long the processes of a stopped call may hold its output. One that ignores the signal, or
 * that left the group, must not keep a slot once git itself has ended. It is killed then. A read
 * leaves nothing, and a fetch at most a pack under a temporary name, which git passes over and removes later.
 */
const STOP_GRACE_MS = 5_000;

/**
 * How long the output of a write may stay open after git has ended. A hook can leave a program
 * running that holds it; what git itself said has arrived long before.
 */
const LEFT_OPEN_MS = 250;

/** What `startGit` needs to start one git process. */
export interface GitProcessRequest {
  /** Executable name or path, normally `git`. */
  readonly gitPath: string;
  /** Arguments after the executable, already pinned. */
  readonly argv: readonly string[];
  /** Working folder: the worktree top level. */
  readonly cwd: string;
  /** The complete child environment, already scrubbed. */
  readonly env: Readonly<Record<string, string>>;
  readonly stdin?: Uint8Array;
  /** Ends git and the processes it started when it fires, on macOS and Linux by SIGTERM first. */
  readonly signal?: AbortSignal;
  /**
   * The call changes the repository, so its end must be the end of what changes it. It ends with
   * git, although a program that git left behind holds the output; that one goes on, and what it
   * writes is dropped. After a stop it ends only when no program of the call is left. The end of a
   * long standard error is kept instead of its beginning.
   */
  readonly isWrite?: boolean;
  /** Whom a stop ends first on Windows, where nobody can be asked to end; all at once by default. */
  readonly stopOrder?: EndOrder;
  /** Open files that take standard output and standard error instead of this process. */
  readonly output?: Readonly<Record<'stdout' | 'stderr', number>>;
}

/** A started git process. */
export interface GitProcess {
  /** Standard output; empty when the process could not start, or writes into a file. */
  readonly stdout: Readable;
  /** Settles once the process has ended and its streams have closed. */
  readonly ended: Promise<ProcessEnd>;
  /** Sends the same without marking the call cancelled; for a consumer that stopped reading. */
  stop(): void;
  /** Tells whether git or a program that it started still runs. */
  isAlive(): boolean;
}

/**
 * Starts git and records how it ends. This is the only place that starts git.
 *
 * @param request - The pinned invocation and its inputs.
 * @returns The process; `ended` never rejects. A start failure, whether it throws
 *   (a file as the working folder, too many open files) or reports it later, ends as
 *   `spawnErrorCode`; `cwdMissing` tells a missing working folder from a missing git.
 */
export function startGit(request: GitProcessRequest): GitProcess {
  const kind = systemKind();
  const launcher = launcherOf(request.gitPath, request.env, kind);
  if ('failure' in launcher) {
    return notStarted(launcher.failure, request.cwd);
  }
  let child: ChildProcess;
  const { stdout = 'pipe', stderr = 'pipe' } = request.output ?? {};
  try {
    const file = outlivingGit(launcher.file, kind);
    child = startChild(file, [...launcher.args, ...request.argv], {
      cwd: request.cwd,
      env: request.env,
      stdio: ['pipe', stdout, stderr],
      ownGroup: true,
    });
  } catch (error) {
    return notStarted(
      (error as NodeJS.ErrnoException).code ?? UNNAMED_START_ERROR,
      request.cwd,
    );
  }
  const outputs = [child.stdout, child.stderr].filter((one) => one !== null);
  const isRead = request.output === undefined;
  if (child.stdin === null || (isRead && outputs.length < 2)) {
    return notStarted(UNNAMED_START_ERROR, request.cwd);
  }
  let cancelled = false;
  let hasEnded = false;
  /** git has ended by itself, and only what it left behind runs. */
  let isLeft = false;
  /** A write was stopped, and what it started is still ending. */
  let isEmptying = false;
  let grace: NodeJS.Timeout | undefined;
  const end = () => endTree(child, STOP_GRACE_MS, request.stopOrder ?? 'all');
  const stop = () => {
    // Once all have ended, the group's number may be given to another program.
    if (hasEnded || isLeft || isEmptying) {
      return;
    }
    if (request.isWrite === true) {
      isEmptying = true;
      void end().then(() => {
        // A group is empty before Node hears how git ended and reads its last output.
        setTimeout(leave, LEFT_OPEN_MS);
      });
      return;
    }
    void end();
    grace ??= setTimeout(() => {
      outputs.forEach((one) => one.destroy());
      finish();
    }, STOP_GRACE_MS);
  };
  const abort = () => {
    cancelled ||= !isLeft;
    stop();
  };
  if (request.signal?.aborted) {
    abort();
  } else {
    request.signal?.addEventListener('abort', abort, { once: true });
  }

  const errors = createErrorText(request.isWrite === true ? 'last' : 'first');
  child.stderr?.on('data', errors.add);
  // A git that exits before reading its input closes the pipe; that is not an error here.
  child.stdin.on('error', () => {});
  child.stdin.end(request.stdin);

  let spawnErrorCode: string | undefined;
  child.once('error', (error: NodeJS.ErrnoException) => {
    spawnErrorCode = error.code ?? UNNAMED_START_ERROR;
  });
  const { promise: ended, resolve } = Promise.withResolvers<ProcessEnd>();
  /** Called when all is closed, or by the grace timer for a git that does not end itself. */
  function finish() {
    hasEnded = true;
    clearTimeout(grace);
    request.signal?.removeEventListener('abort', abort);
    resolve({
      ...startFailure(spawnErrorCode, request.cwd),
      cancelled,
      ...exitOf(child),
      stderr: errors.text(),
    });
  }
  /** Ends a write without waiting for its output to close. */
  function leave() {
    if (!hasEnded) {
      finish();
      outputs.forEach(leaveOpen);
    }
  }
  child.once('close', () => {
    if (!isEmptying) {
      finish();
    }
  });
  if (request.isWrite === true) {
    child.once('exit', () => {
      if (!isEmptying) {
        isLeft = true;
        setTimeout(leave, LEFT_OPEN_MS);
      }
    });
  }
  return {
    ...{ stdout: child.stdout ?? Readable.from([]), ended, stop },
    isAlive: () => isTreeAlive(child),
  };
}

/** Lets a pipe be read on without keeping this process or what it brings. */
function leaveOpen(output: Readable): void {
  output.removeAllListeners('data');
  output.resume();
  if (output instanceof Socket) {
    output.unref();
  }
}

/**
 * @param code - The system error code of the failed start.
 * @param cwd - The working folder git was to start in.
 * @returns A process that produced nothing and ended with that start failure.
 */
function notStarted(code: string, cwd: string): GitProcess {
  const end = {
    ...startFailure(code, cwd),
    cancelled: false,
    exitCode: null,
    signal: null,
    stderr: '',
  };
  return {
    stdout: Readable.from([]),
    ended: Promise.resolve(end),
    stop: () => {},
    isAlive: () => false,
  };
}
