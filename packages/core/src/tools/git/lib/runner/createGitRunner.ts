import { systemKind } from '#core/tools/platform';
import { GIT_ERROR } from '../../constants/errorKinds';
import { UNNAMED_STREAM_ERROR } from '../../constants/processEnds';
import { GIT_SUBCOMMAND } from '../../constants/subcommands';
import type { GitError } from '../../types/gitError';
import type { GitRunner, RunOptions, Worktree } from '../../types/gitRunner';
import type { Result } from '../../types/result';
import { buildInvocation } from '../invocation/buildInvocation';
import { scrubEnvironment } from '../invocation/scrubEnvironment';
import { buildPathFilteredInvocation } from '../pathFilter/buildPathFilteredInvocation';
import { classifyExit } from '../process/classifyExit';
import { createSemaphore } from '../process/createSemaphore';
import { mostForOne, poolSize } from '../process/poolSize';
import { readOutput } from '../process/readOutput';
import { startGit, type GitProcess } from '../process/startGit';
import { executableStamp } from '../version/executableStamp';
import { meetsMinimumVersion } from '../version/meetsMinimumVersion';
import { parseGitVersion } from '../version/parseGitVersion';
import { GitRunError } from './gitRunError';

/** Inputs of `createGitRunner`; the layer reads nothing from the process itself. */
export interface GitRunnerOptions {
  /** The environment to scrub for every git process, normally `process.env`. */
  readonly environment: Readonly<Record<string, string | undefined>>;
  /** Processors available to the extension host, such as `os.availableParallelism()`. */
  readonly processorCount: number;
  /** The `plumbline.git.maxProcesses` setting; `undefined` when unset. */
  readonly maxProcesses?: number;
  /** The git executable; `git` from the search path by default. */
  readonly gitPath?: string;
  /**
   * Called when a started git process ends, with only what a log line may hold
   * (card `sh-12`): never arguments, paths or git's messages.
   */
  readonly onRunEnd?: (record: RunEndRecord) => void;
}

/** What the run observer learns of one ended git process. */
export interface RunEndRecord {
  readonly durationMs: number;
  /** The exit code, or `null` when git ended on a signal or never started. */
  readonly exitCode: number | null;
  /** The failure kind, or `undefined` for a success. */
  readonly errorKind: GitError['kind'] | undefined;
}

/** The git executable, found on the search path. */
const DEFAULT_GIT = 'git';

/** Working folder of `git version`, which reads no repository. */
const VERSION_CWD = '/';

/**
 * Creates the extension's git runner: one pool, one scrubbed environment and the
 * pinned invocation for every call (cards `git-1` to `git-13`).
 *
 * @param options - Environment, processor count, the pool setting and the executable.
 * @returns The runner; it holds no process until a call is made.
 */
export function createGitRunner(options: GitRunnerOptions): GitRunner {
  const env = scrubEnvironment(options.environment);
  const size = poolSize(options.processorCount, options.maxProcesses);
  const slots = createSemaphore(size, mostForOne(size));
  const gitPath = options.gitPath ?? DEFAULT_GIT;
  let knownVersion: string | undefined;
  let knownStamp: string | undefined;

  /**
   * Waits for a slot, starts git and its limit. `finish` ends the limit and gives the slot
   * back, and is due once git has ended.
   * @returns The process, or `undefined` when the call was cancelled while it waited.
   */
  const begin = async (
    wt: Worktree,
    argv: string[],
    runOptions: RunOptions,
  ) => {
    const release = await slots.acquire(
      ...([
        runOptions.signal,
        runOptions.share ?? wt.commonDir ?? wt.root,
      ] as const),
    );
    if (release === undefined) {
      return undefined;
    }
    const started = performance.now();
    let child: GitProcess;
    try {
      child = startGit({
        gitPath,
        argv,
        cwd: wt.root,
        env,
        stdin: runOptions.stdin,
        signal: runOptions.signal,
      });
    } catch (error) {
      release();
      throw error;
    }
    const limit =
      runOptions.limitMs === undefined
        ? undefined
        : setTimeout(child.stop, runOptions.limitMs);
    const finish = () => {
      clearTimeout(limit);
      release();
    };
    return { child, started, finish };
  };

  const execute = async (
    wt: Worktree,
    argv: string[],
    runOptions: RunOptions,
  ): Promise<Result<Uint8Array, GitError>> => {
    const begun = await begin(wt, argv, runOptions);
    if (begun === undefined) {
      return { ok: false, error: { kind: GIT_ERROR.cancelled } };
    }
    const { child, started, finish } = begun;
    const report = (
      exitCode: number | null,
      errorKind: GitError['kind'] | undefined,
    ) =>
      options.onRunEnd?.({
        durationMs: performance.now() - started,
        exitCode,
        errorKind,
      });
    try {
      const output = await readOutput(child.stdout);
      if (!output.ok) {
        child.stop();
        const { cancelled, exitCode } = await child.ended;
        const failure: GitError = cancelled
          ? { kind: GIT_ERROR.cancelled }
          : output.error;
        report(exitCode, failure.kind);
        return { ok: false, error: failure };
      }
      const end = await child.ended;
      const error = classifyExit(end, runOptions.background === true);
      report(end.exitCode, error?.kind);
      return error === undefined ? output : { ok: false, error };
    } finally {
      finish();
    }
  };

  async function* streamOutput(
    wt: Worktree,
    argv: string[],
    runOptions: RunOptions,
  ): AsyncGenerator<Uint8Array> {
    const begun = await begin(wt, argv, runOptions);
    if (begun === undefined) {
      throw new GitRunError({ kind: GIT_ERROR.cancelled });
    }
    const { child, finish } = begun;
    let finished = false;
    try {
      try {
        for await (const chunk of child.stdout) {
          yield chunk as Buffer;
        }
      } catch (error) {
        child.stop();
        const { code = UNNAMED_STREAM_ERROR } = error as NodeJS.ErrnoException;
        throw new GitRunError(
          (await child.ended).cancelled
            ? { kind: GIT_ERROR.cancelled }
            : { kind: GIT_ERROR.outputFailed, code },
        );
      }
      const error = classifyExit(
        await child.ended,
        runOptions.background === true,
      );
      finished = true;
      if (error !== undefined) {
        throw new GitRunError(error);
      }
    } finally {
      if (!finished) {
        child.stop();
        await child.ended;
      }
      finish();
    }
  }

  return {
    async version() {
      const stamp = executableStamp(gitPath, env, systemKind());
      if (knownVersion !== undefined && stamp === knownStamp) {
        return { ok: true, value: knownVersion };
      }
      const result = await execute(
        { root: VERSION_CWD },
        buildInvocation([GIT_SUBCOMMAND.version], {}),
        {},
      );
      if (!result.ok) {
        return result;
      }
      const output = Buffer.from(result.value).toString('utf8').trim();
      const parsed = parseGitVersion(output);
      if (parsed === undefined || !meetsMinimumVersion(parsed)) {
        return {
          ok: false,
          error: { kind: GIT_ERROR.versionUnsupported, version: output },
        };
      }
      knownVersion = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
      knownStamp = stamp;
      return { ok: true, value: knownVersion };
    },
    run(wt, args, runOptions = {}) {
      return execute(wt, buildInvocation(args, runOptions), runOptions);
    },
    runPathFiltered(wt, args, filter, runOptions = {}) {
      return execute(
        wt,
        buildPathFilteredInvocation(args, filter, runOptions),
        runOptions,
      );
    },
    stream(wt, args, runOptions = {}) {
      return streamOutput(wt, buildInvocation(args, runOptions), runOptions);
    },
  };
}
