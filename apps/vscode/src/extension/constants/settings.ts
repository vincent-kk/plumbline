import type { CodeLensForm } from '#vscode/features/code-lens';
import type { FileBlameStyle } from '#vscode/features/blame';

/** The configuration section of the extension's settings. */
export const SETTINGS_SECTION = 'plumbline';

/** The key of each setting under `SETTINGS_SECTION`, as `package.json` contributes it. */
export const SETTING_KEY = {
  gitMaxProcesses: 'git.maxProcesses',
  cacheMaxSizeMb: 'cache.maxSizeMb',
  cacheMaxIdleDays: 'cache.maxIdleDays',
  codeLensEnabled: 'codeLens.enabled',
  codeLensForm: 'codeLens.form',
  fileBlameStyle: 'fileBlame.style',
  fileBlameTitleWidth: 'fileBlame.titleWidth',
  filesViewMode: 'files.viewMode',
  hoverShowAuthorPicture: 'hover.showAuthorPicture',
  blameDetectMovedLines: 'blame.detectMovedLines',
  blameUseIgnoreRevsFile: 'blame.useIgnoreRevsFile',
  githubEnterpriseHosts: 'github.enterpriseHosts',
  githubSshHostAliases: 'github.sshHostAliases',
  githubAccounts: 'github.accounts',
  pullRequestFilters: 'pullRequest.filters',
  pullRequestCommentSyntax: 'pullRequest.commentSyntax',
  pullRequestLookUpAutomatically: 'pullRequest.lookUpAutomatically',
  messageProvider: 'commitMessage.provider',
  messageModel: 'commitMessage.model',
  messageEffort: 'commitMessage.effort',
  messageInstructions: 'commitMessage.instructions',
  messageLanguage: 'commitMessage.language',
  messageNamesOnly: 'commitMessage.namesOnly',
  messageClaudePath: 'commitMessage.claudePath',
  messageCodexPath: 'commitMessage.codexPath',
} as const;

/** The groups of settings whose change the extension follows. */
export const WATCHED_SETTINGS = {
  blame: 'plumbline.blame',
  codeLens: 'plumbline.codeLens',
  fileBlame: 'plumbline.fileBlame',
  files: 'plumbline.files',
  github: 'plumbline.github',
  hover: 'plumbline.hover',
  pullRequest: 'plumbline.pullRequest',
} as const;

/** The default of `commitMessage.namesOnly`: files that mostly hold secrets. */
export const USUAL_NAMES_ONLY: readonly string[] = [
  ...['.env', '.env.*', '!.env.example', '*.pem', '*.key'],
  ...['id_rsa*', '.npmrc', 'credentials*'],
];

/** The values of the settings about the look, each a word that the feature behind it knows. */
export const CODE_LENS_FORM = {
  recentChangeAndAuthors: 'recentChangeAndAuthors',
  recentChange: 'recentChange',
} as const satisfies { readonly [Form in CodeLensForm]: Form };

/** As above, of `plumbline.fileBlame.style`. */
export const FILE_BLAME_STYLE = {
  bands: 'bands',
  bandsAndCommits: 'bandsAndCommits',
} as const satisfies { readonly [Style in FileBlameStyle]: Style };

/** The bounds and the default of `plumbline.fileBlame.titleWidth`, in letters, as `package.json` contributes them. */
export const TITLE_WIDTH = { least: 20, most: 80, usual: 32 } as const;

/** Of `plumbline.files.viewMode`. */
export const FILES_VIEW_MODE = { tree: 'tree', list: 'list' } as const;

/** One of `FILES_VIEW_MODE`. */
export type FilesViewMode =
  (typeof FILES_VIEW_MODE)[keyof typeof FILES_VIEW_MODE];
