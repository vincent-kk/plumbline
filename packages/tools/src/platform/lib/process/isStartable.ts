import type { SystemKind } from '../../types/systemKind';
import { pathOf } from '../paths/pathOf';

/**
 * Tells whether a process may be started by this name of its file. Windows looks for one without a whole path in the working folder before
 * the search path, and that is the repository of the user: a `git.exe` in it, from somebody else, would run.
 * @returns Whether it is a whole path on Windows; on macOS and Linux always, where a bare name is looked for on the search path alone.
 */
export const isStartable = (file: string, kind: SystemKind): boolean =>
  kind !== 'windows' || pathOf(kind).isAbsolute(file);
