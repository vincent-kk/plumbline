// The only code in src/ that spawns git outside the git invocation layer: it builds
// scripted test repositories with a deterministic environment, and is itself test
// scaffolding. Everything a test observes goes through the invocation layer instead.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { RepoWorktree } from '#core/tools/repo';
import { gitPath } from './gitPath';
import { isWindows } from './system';

/** Unix time of tick 0; each commit advances the shared clock by one minute. */
const EPOCH_SECONDS = Date.UTC(2026, 0, 1) / 1000;

/** Ends at once and leaves the message as it is; that of the user would wait for them. */
const NO_EDITOR = 'true';

/** Far above what any call here needs on a loaded machine. */
const LIMIT_MS = 60_000;

/** Outcome of one helper git process. */
export interface HelperGitOutcome {
  /** Exit code, or `null` when git was killed by a signal. */
  readonly code: number | null;
  readonly stdout: Buffer;
  readonly stderr: string;
}

/** Options for one helper git process. */
export interface HelperGitOptions {
  /** Bytes or text written to git's standard input. */
  readonly input?: string | Buffer;
  /** Variables added on top of the deterministic environment. */
  readonly env?: Readonly<Record<string, string>>;
  /** Return a failed outcome instead of throwing. It hides no git that had to be ended. */
  readonly allowFail?: boolean;
  /** How long git may take before it is ended, in milliseconds; a minute when missing. */
  readonly limitMs?: number;
  /** Working directory; defaults to the repository root. */
  readonly cwd?: string;
}

/**
 * A git repository created by a test script in its own temporary folder.
 *
 * Construct one with {@link TestRepository.create}, derive clones or linked
 * worktrees with {@link TestRepository.adopt}, and call {@link TestRepository.dispose}
 * on the first one when the test ends: that removes the whole temporary folder. Its paths are written as git writes them,
 * which Node reads on every system.
 */
export class TestRepository {
  /**
   * @param root - Absolute path of the worktree top level (or the bare repository).
   * @param tempRoot - Temporary folder that holds this repository and its siblings.
   * @param clock - Commit-date counter shared by every repository of one test.
   */
  private constructor(
    readonly root: string,
    private readonly tempRoot: string,
    private readonly clock: { tick: number },
  ) {}

  /**
   * Initializes an empty repository on branch `main` in a new temporary folder.
   *
   * @param options.bare - Create a bare repository.
   * @param options.refFormat - Store references in reftable instead of files.
   * @returns The repository; the caller owns its {@link dispose}.
   */
  static create(
    options: { bare?: boolean; refFormat?: 'reftable' } = {},
  ): TestRepository {
    const tempRoot = gitPath(
      fs.realpathSync.native(
        fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-test-')),
      ),
    );
    const root = path.posix.join(tempRoot, 'repo');
    fs.mkdirSync(root);
    const repository = new TestRepository(root, tempRoot, { tick: 0 });
    repository.run([
      'init',
      '-q',
      '-b',
      'main',
      ...(options.bare ? ['--bare'] : []),
      ...(options.refFormat ? [`--ref-format=${options.refFormat}`] : []),
    ]);
    return repository;
  }

  /**
   * Wraps a repository that git created next to this one (a clone or a linked
   * worktree), sharing this repository's temporary folder and clock.
   *
   * @param name - Folder name under the shared temporary folder.
   * @returns The wrapped repository; disposing the original removes it too.
   */
  adopt(name: string): TestRepository {
    return new TestRepository(this.sibling(name), this.tempRoot, this.clock);
  }

  /**
   * @param name - Folder name under the shared temporary folder.
   * @returns Its absolute path; the folder need not exist yet.
   */
  sibling(name: string): string {
    return path.posix.join(this.tempRoot, name);
  }

  /** @returns The main worktree as discovery would find it; a linked, a bare and a partial one differ from it. */
  worktree(): RepoWorktree {
    const gitDir = path.posix.join(this.root, '.git');
    return { root: this.root, gitDir, commonDir: gitDir, partialClone: false };
  }

  /**
   * Runs git in this repository with the deterministic environment.
   *
   * @param args - Arguments after `git`.
   * @returns The outcome; throws when git exits non-zero unless `allowFail` is set, and always when it did not end in time.
   */
  run(
    args: readonly string[],
    options: HelperGitOptions = {},
  ): HelperGitOutcome {
    const { limitMs = LIMIT_MS } = options;
    // A commit would else tidy in the background, and change `.git` while a test reads it.
    const result = spawnSync('git', ['-c', 'maintenance.auto=false', ...args], {
      cwd: options.cwd ?? this.root,
      input: options.input,
      env: {
        ...TestRepository.deterministicEnvironment(this.clock.tick),
        ...options.env,
      },
      maxBuffer: 1 << 28,
      // One that can be ignored would leave this call waiting.
      ...{ timeout: limitMs, killSignal: 'SIGKILL' },
    });
    const { error } = result;
    if (error && 'code' in error && error.code === 'ETIMEDOUT') {
      throw new Error(
        `git ${args.join(' ')} was ended after ${limitMs / 1000} s: ${result.stderr.toString()}`,
      );
    }
    const outcome = {
      code: result.status,
      stdout: result.stdout,
      stderr: result.stderr.toString(),
    };
    if (outcome.code !== 0 && !options.allowFail) {
      throw new Error(
        `git ${args.join(' ')} failed (${outcome.code}): ${outcome.stderr}`,
      );
    }
    return outcome;
  }

  /**
   * @param args - Arguments after `git`.
   * @returns Standard output with surrounding whitespace removed; throws on failure.
   */
  text(args: readonly string[], options: HelperGitOptions = {}): string {
    return this.run(args, options).stdout.toString().trim();
  }

  /**
   * Writes a file in the worktree, creating its folders.
   *
   * @param relativePath - Path from the worktree top level.
   * @param content - File content.
   */
  write(relativePath: string, content: string | Buffer): void {
    const file = path.join(this.root, relativePath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }

  /**
   * Makes a file one that can be run, in the worktree and in the index. Windows keeps no such mode, so git takes there what
   * its index was told.
   *
   * @param relativePath - Path of a file from the worktree top level; it is staged.
   */
  makeExecutable(relativePath: string): void {
    fs.chmodSync(path.join(this.root, relativePath), 0o755);
    this.run(['add', '--chmod=+x', '--', relativePath]);
  }

  /**
   * Stages every change and commits it one clock tick after the previous commit.
   *
   * @param message - Commit message.
   * @param env - Extra variables, for example a different author name.
   * @returns The new commit id.
   */
  commit(message: string, env: Readonly<Record<string, string>> = {}): string {
    this.clock.tick += 1;
    this.run(['add', '-A']);
    this.run(['commit', '-q', '-m', message], { env });
    return this.head();
  }

  /** Advances the shared clock, for commands such as merges that create commits. */
  tick(): void {
    this.clock.tick += 1;
  }

  /** @returns The commit id of `HEAD`. */
  head(): string {
    return this.text(['rev-parse', 'HEAD']);
  }

  /**
   * Removes the temporary folder with this repository and every sibling. Windows removes none that something still
   * watches or runs in, as a window of VS Code does; that one goes with the folder of the whole run.
   */
  dispose(): void {
    try {
      fs.rmSync(this.tempRoot, { recursive: true, force: true });
    } catch (error) {
      if (!isWindows()) {
        throw error;
      }
    }
  }

  /**
   * Builds the helper's environment: the inherited variables without any `GIT_*`,
   * no global or system configuration, no editor of the user, and synthetic identities and
   * dates.
   *
   * @param tick - Clock value that sets the author and committer dates.
   */
  private static deterministicEnvironment(tick: number): NodeJS.ProcessEnv {
    const inherited = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
    );
    const date = `${EPOCH_SECONDS + 60 * tick} +0000`;
    return {
      ...inherited,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_TERMINAL_PROMPT: '0',
      // Not `GIT_EDITOR`, which goes before the `core.editor` that a test names.
      ...{ EDITOR: NO_EDITOR, VISUAL: NO_EDITOR },
      GIT_AUTHOR_NAME: 'Synthetic Author',
      GIT_AUTHOR_EMAIL: 'author@example.invalid',
      GIT_COMMITTER_NAME: 'Synthetic Committer',
      GIT_COMMITTER_EMAIL: 'committer@example.invalid',
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    };
  }
}
