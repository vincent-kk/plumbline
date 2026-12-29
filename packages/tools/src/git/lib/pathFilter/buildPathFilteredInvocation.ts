import { GIT_OPTION } from '../../constants/options';
import { PINNED_PREFIX } from '../../constants/pinnedInvocation';
import type { PathFilter, RunOptions } from '../../types/gitRunner';
import { buildInvocation } from '../invocation/buildInvocation';

/**
 * The path-filter prefix G′: the pinned prefix without `--literal-pathspecs`, which
 * would switch off the glob magic silently (card `git-2`). This file is its only use.
 */
const PATH_FILTER_PREFIX: readonly string[] = PINNED_PREFIX.filter(
  (option) => option !== GIT_OPTION.literalPathspecs,
);

/** The pathspec magic of a rule that keeps paths, and of one that drops them. */
const INCLUDE_MAGIC = ':(glob)';
const EXCLUDE_MAGIC = ':(exclude,glob)';

/**
 * Builds the arguments after `git` for a path-filter call: G′, the caller's arguments,
 * `--`, then every include rule as `:(glob)<rule>` and every exclude rule as
 * `:(exclude,glob)<rule>`. No path reaches git without explicit magic, so text the
 * user typed cannot carry magic of its own.
 *
 * @param args - The subcommand and its arguments, without `--` or paths.
 * @param filter - The glob rules.
 * @param options - Only `background` and `userAction` are read.
 * @returns A new argument array.
 * @throws TypeError when `args` contains `--`, when a rule is empty or only whitespace
 *   (with the magic prefix it would match every path), and under the rules of
 *   `buildInvocation`.
 */
export function buildPathFilteredInvocation(
  args: readonly string[],
  filter: PathFilter,
  options: Pick<RunOptions, 'background' | 'userAction'>,
): string[] {
  if (args.includes(GIT_OPTION.beforePaths)) {
    throw new TypeError(
      'path-filter arguments must not contain "--"; pass paths in the filter',
    );
  }
  if (
    [...filter.include, ...filter.exclude].some((rule) => rule.trim() === '')
  ) {
    throw new TypeError('path-filter rules must not be empty or blank');
  }
  const paths = [
    ...filter.include.map((rule) => `${INCLUDE_MAGIC}${rule}`),
    ...filter.exclude.map((rule) => `${EXCLUDE_MAGIC}${rule}`),
  ];
  return buildInvocation(
    [...args, GIT_OPTION.beforePaths, ...paths],
    options,
    PATH_FILTER_PREFIX,
  );
}
