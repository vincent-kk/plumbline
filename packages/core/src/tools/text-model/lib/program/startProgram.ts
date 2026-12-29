import type { ChildProcess } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { launcherOf, startChild, systemKind } from '#core/tools/platform';

/** A program that runs, with the pipes to it. */
export interface StartedProgram {
  readonly child: ChildProcess;
  readonly input: Writable;
  readonly output: Readable;
  readonly errors: Readable;
}

/**
 * Starts a program that asks a model. This is the only place that does. It is the first of a group of its own, so that
 * what it starts can be ended with it.
 * @param file - Its path, or its name to look up on the `PATH` of `environment`.
 * @param args - Its arguments, passed without a shell.
 * @param cwd - A folder in which it finds nothing.
 * @param environment - Its whole environment.
 * @returns It, once it runs; nothing when it could not be started. It never rejects.
 */
export function startProgram(
  file: string,
  args: readonly string[],
  cwd: string,
  environment: Readonly<Record<string, string>>,
): Promise<StartedProgram | undefined> {
  return new Promise((resolve) => {
    const launcher = launcherOf(file, environment, systemKind());
    if ('failure' in launcher) {
      resolve(undefined);
      return;
    }
    try {
      const child = startChild(launcher.file, [...launcher.args, ...args], {
        ...{ cwd, env: environment, ownGroup: true },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const { stderr: errors, stdin: input, stdout: output } = child;
      child.once('error', () => resolve(undefined));
      if (errors === null || input === null || output === null) {
        resolve(undefined);
        return;
      }
      child.once('spawn', () => resolve({ child, input, output, errors }));
    } catch {
      resolve(undefined);
    }
  });
}
