import type { SystemKind } from '../../types/systemKind';
import { shellKind } from './shellKind';

/**
 * Gives the variables by which the shell of a terminal looks for a program on the search path alone. `cmd` looks in the folder in which
 * it stands first, and in a repository a `git.bat` of somebody else can lie there. No other shell does.
 * @param shell - The path of its program.
 */
export const searchPathOnly = (
  shell: string,
  kind: SystemKind,
): Readonly<Record<string, string>> =>
  shellKind(shell, kind) === 'cmd'
    ? { NoDefaultCurrentDirectoryInExePath: '1' }
    : {};
