import type { ChildProcess } from 'node:child_process';
import * as path from 'node:path';
import { launcherOf, startChild, systemKind } from '#core/tools/platform';

/** How a `gh` process ended. */
export type GhEnd =
  /** Nothing was started, as when no file is there, a `.cmd` names no program or an argument holds a NUL byte. */
  | { readonly started: false }
  | {
      readonly started: true;
      /** `null` when a signal ended it. */
      readonly exitCode: number | null;
      readonly stdout: string;
    };

/**
 * Runs `gh` to its end (card `gh-3`). This is the only place that starts it. It takes no
 * signal and has no time limit: `gh` may be refreshing a stored credential, which a kill
 * could lose. What it writes to standard error is discarded unread.
 * @param ghPath - The executable's path, or its name to look up on the `PATH` of
 *   `environment`.
 * @param args - The arguments, passed without a shell.
 * @param environment - The complete environment of the process.
 * @param onStart - Called once when the process has started.
 * @returns How it ended; never rejects.
 */
export function startGh(
  ghPath: string,
  args: readonly string[],
  environment: Readonly<Record<string, string>>,
  onStart?: () => void,
): Promise<GhEnd> {
  return new Promise((resolve) => {
    const launcher = launcherOf(ghPath, environment, systemKind());
    if ('failure' in launcher) {
      resolve({ started: false });
      return;
    }
    let child: ChildProcess;
    try {
      child = startChild(launcher.file, [...launcher.args, ...args], {
        // A relative `PATH` entry must not find a program in the user's repository.
        cwd: path.parse(process.cwd()).root,
        env: environment,
        stdio: ['ignore', 'pipe', 'ignore'],
        ownGroup: false,
      });
    } catch {
      resolve({ started: false });
      return;
    }
    const chunks: Buffer[] = [];
    child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.once('spawn', () => onStart?.());
    child.once('error', () => resolve({ started: false }));
    child.once('close', (exitCode) =>
      resolve({
        started: true,
        exitCode,
        stdout: Buffer.concat(chunks).toString('utf8'),
      }),
    );
  });
}
