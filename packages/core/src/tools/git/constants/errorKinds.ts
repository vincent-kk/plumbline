/** The `kind` of each `GitError`; the type documents what each one means. */
export const GIT_ERROR = {
  gitMissing: 'git-missing',
  versionUnsupported: 'version-unsupported',
  dubiousOwnership: 'dubious-ownership',
  fatal: 'fatal',
  usage: 'usage',
  dataNotFetched: 'data-not-fetched',
  exit: 'exit',
  spawnFailed: 'spawn-failed',
  outputFailed: 'output-failed',
  killed: 'killed',
  cancelled: 'cancelled',
} as const;
