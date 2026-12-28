import type { SystemKind } from '../../types/systemKind';

/**
 * Gives a name of a variable in the form in which it is compared with another.
 * @returns It in capital letters on Windows, which does not tell `git_dir` from `GIT_DIR`; else as it is.
 */
export const envName = (name: string, kind: SystemKind): string =>
  kind === 'windows' ? name.toUpperCase() : name;
