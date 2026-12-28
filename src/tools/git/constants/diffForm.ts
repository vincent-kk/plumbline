import { GIT_OPTION } from './options';

/**
 * The options that fix which files and lines a diff has, over every setting that would change
 * them or start a configured command. The number of renames is git's own default.
 */
export const GIT_DIFF_FORM: readonly string[] = [
  GIT_OPTION.noExternalDiff,
  GIT_OPTION.noTextconv,
  '--no-color',
  GIT_OPTION.noRelative,
  GIT_OPTION.detectMoves,
  '-l1000',
  GIT_OPTION.diffAlgorithmMyers,
  '-O/dev/null',
  '--submodule=short',
  '--ignore-submodules=none',
];
