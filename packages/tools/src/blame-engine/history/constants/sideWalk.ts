/** The most commits whose parents are read, some 80 bytes each; the walk goes no further back. */
export const WALKED_COMMITS_MAX = 250_000;

/**
 * The most calls of git for one walk. In a repository of 75,000 commits one takes from some hundredths of a second to a second,
 * and a file with that many was not seen: this keeps a strange history from running on for minutes.
 */
export const WALK_CALLS_MAX = 300;

/** Compares what one path has on two sides, and looks for the file that it was before when only the later one has it. */
export const FOLLOWED_CHANGE: readonly string[] = ['--follow', '--name-status'];

/** Lists what each commit did to a path, a merge against each of its parents, and also on sides that were given up later. */
export const PATH_CHANGES: readonly string[] = [
  '--full-history',
  // `log.follow` would else make git follow the path here too.
  '--no-follow',
  '--name-status',
  '--format=%H %P',
];
