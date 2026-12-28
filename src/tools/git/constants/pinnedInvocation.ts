// The argument values of cards `git-1`, `git-5`, `git-10` and `git-13`.

import { GIT_OPTION } from './options';
import { GIT_SUBCOMMAND } from './subcommands';

/** Global options before every subcommand (the prefix G). */
export const PINNED_PREFIX: readonly string[] = [
  '--no-pager',
  '--no-replace-objects',
  GIT_OPTION.literalPathspecs,
  GIT_OPTION.setConfig,
  'core.quotePath=false',
  GIT_OPTION.setConfig,
  'core.precomposeUnicode=false',
  GIT_OPTION.setConfig,
  'i18n.logOutputEncoding=UTF-8',
  GIT_OPTION.setConfig,
  'color.ui=false',
  GIT_OPTION.setConfig,
  'core.fsmonitor=false',
  GIT_OPTION.setConfig,
  'log.showSignature=false',
  // In a partial clone a reading command may fetch, and git would tidy the repository after it.
  GIT_OPTION.setConfig,
  'maintenance.auto=false',
  GIT_OPTION.setConfig,
  'fetch.writeCommitGraph=false',
];

/** Added before G when a call runs without a user action (card `git-5`). */
export const BACKGROUND_OPTION = '--no-lazy-fetch';

/** Options the layer adds for a subcommand: `config` before it, `flags` right after it. */
export interface SubcommandPins {
  readonly config: readonly string[];
  readonly flags: readonly string[];
}

/**
 * Per-subcommand pins (card `git-10`; blame's are card `git-13`, whose mark settings
 * make an ignore file's `ignored` and `unblamable` lines appear; diff's keeps it from
 * writing `.git/index`, which `GIT_OPTIONAL_LOCKS=0` does not); subcommands not listed get none. A `Map`, so a
 * subcommand named like an `Object.prototype` member cannot match.
 */
export const SUBCOMMAND_PINS: ReadonlyMap<string, SubcommandPins> = new Map([
  [
    GIT_SUBCOMMAND.blame,
    {
      config: [
        GIT_OPTION.setConfig,
        'blame.markIgnoredLines=true',
        GIT_OPTION.setConfig,
        'blame.markUnblamableLines=true',
        GIT_OPTION.setConfig,
        'blame.showRoot=false',
        GIT_OPTION.setConfig,
        'blame.coloring=none',
      ],
      flags: [
        '--no-ignore-revs-file',
        GIT_OPTION.diffAlgorithmMyers,
        '--indent-heuristic',
        GIT_OPTION.noTextconv,
      ],
    },
  ],
  [
    GIT_SUBCOMMAND.diff,
    {
      config: [GIT_OPTION.setConfig, 'diff.autoRefreshIndex=false'],
      flags: [],
    },
  ],
  [
    GIT_SUBCOMMAND.log,
    { config: [GIT_OPTION.setConfig, 'log.showRoot=true'], flags: [] },
  ],
]);

/**
 * Subcommands that only read (card `git-10`). Any name in neither table is refused,
 * because git resolves an unknown name through the repository's aliases, and an alias
 * that starts with `!` runs a shell command. Add a row when a module needs one.
 */
export const READ_SUBCOMMANDS: readonly string[] = [
  GIT_SUBCOMMAND.blame,
  GIT_SUBCOMMAND.catFile,
  GIT_SUBCOMMAND.config,
  GIT_SUBCOMMAND.diff,
  GIT_SUBCOMMAND.forEachRef,
  GIT_SUBCOMMAND.log,
  GIT_SUBCOMMAND.lsFiles,
  GIT_SUBCOMMAND.lsTree,
  GIT_SUBCOMMAND.mergeBase,
  GIT_SUBCOMMAND.remote,
  GIT_SUBCOMMAND.revList,
  GIT_SUBCOMMAND.revParse,
  GIT_SUBCOMMAND.status,
  GIT_SUBCOMMAND.version,
];

/** Subcommands that write to the repository and run only with `userAction` (card `git-10`). */
export const WRITING_SUBCOMMANDS: readonly string[] = [
  GIT_SUBCOMMAND.fetch,
  GIT_SUBCOMMAND.commitGraph,
];

/**
 * The forms in which a subcommand that can also write only reads (cards `git-10`,
 * `git-12`); one of them must be the first argument after the subcommand, and any other
 * call of it is refused.
 */
export const READ_FORMS: ReadonlyMap<string, readonly string[]> = new Map([
  [
    GIT_SUBCOMMAND.config,
    [GIT_OPTION.configGet, GIT_OPTION.configGetAll, GIT_OPTION.configGetRegexp],
  ],
  [GIT_SUBCOMMAND.remote, [GIT_OPTION.remoteGetUrl]],
]);
