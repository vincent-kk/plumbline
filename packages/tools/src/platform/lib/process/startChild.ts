import {
  spawn,
  type ChildProcess,
  type StdioOptions,
} from 'node:child_process';
import { START_FAILURE } from '../../constants/startFailure';
import { systemKind } from '../system/systemKind';
import { isStartable } from './isStartable';

/** How a process is started. */
export interface ChildOptions {
  readonly cwd: string;
  /** Its whole environment. */
  readonly env: Readonly<Record<string, string>>;
  readonly stdio: StdioOptions;
  /**
   * Makes it the first of a group, so that what it starts can be ended with it. Windows has no groups, and would open a
   * console for it instead.
   */
  readonly ownGroup: boolean;
}

/**
 * Starts a process, without a shell: the one place of the product that does.
 * @param file - What `launcherOf` gave: a whole path on Windows, else also a name on the `PATH` of `env`.
 * @returns It, which tells by an `error` when it could not be started.
 * @throws {Error} When the system refuses at once, as for a working folder that is a file or a NUL byte in an argument, and for
 *   another name than a whole path on Windows. Its `code` is that of the system, `ENOENT` for such a name.
 */
export const startChild = (
  file: string,
  args: readonly string[],
  { cwd, env, stdio, ownGroup }: ChildOptions,
): ChildProcess => {
  const kind = systemKind();
  if (!isStartable(file, kind)) {
    throw Object.assign(new Error(`No whole path: ${file}`), {
      code: START_FAILURE.missing,
    });
  }
  return spawn(file, args, {
    ...{ cwd, env, stdio, shell: false },
    detached: ownGroup && kind !== 'windows',
    // A program of the console would show a window of its own there for a moment.
    windowsHide: true,
  });
};
