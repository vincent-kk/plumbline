/**
 * The git options that this layer checks or pins, or that more than one module passes.
 * An option only one module passes is that module's own constant.
 */
export const GIT_OPTION = {
  /** Every argument after it is a path. git has another word for the end of the options alone. */
  beforePaths: '--',
  /** Separates the output's entries with NUL bytes. */
  nulTerminated: '-z',
  stdin: '--stdin',
  /** Limits `log` and `rev-list` to the first commit they would list. */
  oneCommit: '-1',
  /** Follows only the first parent of each commit. */
  firstParent: '--first-parent',
  /** Lists each named commit once, in the order given, without walking history. */
  noWalk: '--no-walk=unsorted',
  noExternalDiff: '--no-ext-diff',
  noTextconv: '--no-textconv',
  noRenames: '--no-renames',
  noRelative: '--no-relative',
  /** Follows moved lines in `blame` and renamed files in `log`. */
  detectMoves: '-M',
  useMailmap: '--use-mailmap',
  encodingUtf8: '--encoding=UTF-8',
  noShowSignature: '--no-show-signature',
  diffAlgorithmMyers: '--diff-algorithm=myers',
  /** Makes `rev-parse` check that its argument names one object. */
  verify: '--verify',
  /** Makes `--verify` exit 1 without a message when there is no such object. */
  verifyQuietly: '-q',
  /** Makes `rev-parse` print absolute paths. */
  absolutePaths: '--path-format=absolute',
  literalPathspecs: '--literal-pathspecs',
  /** Writes a file, so the runner refuses it. */
  output: '--output',
  /** Sets one configuration value for one call; only this layer passes it. */
  setConfig: '-c',
  configGet: '--get',
  configGetAll: '--get-all',
  configGetRegexp: '--get-regexp',
  /** The form of `remote` that prints an address, with `insteadOf` applied. */
  remoteGetUrl: 'get-url',
} as const;
