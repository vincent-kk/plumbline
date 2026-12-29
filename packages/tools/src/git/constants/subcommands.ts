/** The git subcommands the extension runs, by name; the runner's tables list each one. */
export const GIT_SUBCOMMAND = {
  blame: 'blame',
  catFile: 'cat-file',
  commitGraph: 'commit-graph',
  config: 'config',
  diff: 'diff',
  fetch: 'fetch',
  forEachRef: 'for-each-ref',
  log: 'log',
  lsFiles: 'ls-files',
  lsTree: 'ls-tree',
  mergeBase: 'merge-base',
  remote: 'remote',
  revList: 'rev-list',
  revParse: 'rev-parse',
  status: 'status',
  version: 'version',
} as const;
