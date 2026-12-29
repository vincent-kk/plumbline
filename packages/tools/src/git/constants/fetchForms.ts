import { GIT_OPTION } from './options';

/**
 * The options of the only fetches this layer runs. The words after them are checked too, by
 * `assertFetchForm`.
 */
export const GIT_FETCH = {
  /**
   * Before `<remote> <id>...` or `<remote> refs/pull/<number>/head`: the commits of a pull
   * request, with no trace in the repository but the objects.
   */
  pull: [
    '--no-tags',
    // Without it a fetched branch would move its remote-tracking reference.
    '--refmap=',
    '--no-write-fetch-head',
    '--no-recurse-submodules',
    '--no-auto-maintenance',
    '--no-write-commit-graph',
    GIT_OPTION.beforePaths,
  ],
  /** After `<remote>`: the objects a partial clone lacks, by ids on standard input. */
  objects: [
    '--no-tags',
    '--no-write-fetch-head',
    '--recurse-submodules=no',
    '--filter=blob:none',
    '--no-auto-maintenance',
    '--no-write-commit-graph',
    GIT_OPTION.stdin,
  ],
} as const;
