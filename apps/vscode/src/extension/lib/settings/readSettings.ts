import {
  CODE_LENS_FORM,
  FILE_BLAME_STYLE,
  FILES_VIEW_MODE,
  type FilesViewMode,
  SETTING_KEY,
  TITLE_WIDTH,
} from '../../constants/settings';
import type { CodeLensForm } from '#vscode/features/code-lens';
import type { FileBlameStyle } from '#vscode/features/blame';

/** Reads one setting under `plumbline.`; `vscode.WorkspaceConfiguration` satisfies it. */
export interface SettingsSource {
  get(section: string): unknown;
}

/** Settings that change only what is shown or how lookups run; never part of a cache key. */
export interface DisplaySettings {
  /** `plumbline.git.maxProcesses`: an integer from 1 to 8, or `undefined` when unset or invalid. */
  readonly gitMaxProcesses: number | undefined;
  /** `plumbline.cache.maxSizeMb`: the cache size limit in MiB, 32 to 4096, default 512. */
  readonly cacheMaxSizeMb: number;
  /** `plumbline.cache.maxIdleDays`: days after its last use a shard leaves, at least 1, default 90. */
  readonly cacheMaxIdleDays: number;
  /** `plumbline.codeLens.enabled`: draws code lenses; default on. */
  readonly codeLensEnabled: boolean;
  /** `plumbline.codeLens.form`: the latest change and the authors, or the latest change only. */
  readonly codeLensForm: CodeLensForm;
  /** `plumbline.fileBlame.style`: age bands, alone or with the column of commits left of the code. */
  readonly fileBlameStyle: FileBlameStyle;
  /** `plumbline.fileBlame.titleWidth`: the letters of a title in that column, within `TITLE_WIDTH`. */
  readonly fileBlameTitleWidth: number;
  /** `plumbline.files.viewMode`: changed files by folder, or one below the other; by folder by default. */
  readonly filesViewMode: FilesViewMode;
  /** `plumbline.hover.showAuthorPicture`: gives the author in the hover a picture; default on. */
  readonly hoverShowAuthorPicture: boolean;
  /** `plumbline.pullRequest.lookUpAutomatically`: GitHub is asked about what is shown; default on. */
  readonly pullRequestLookUpAutomatically: boolean;
}

/** Settings that change blame results and therefore become cache-key material (card `sh-11`). */
export interface ResultSettings {
  /** `plumbline.blame.detectMovedLines`: `-w -M` when on, `-w` when off; default on. */
  readonly blameDetectMovedLines: boolean;
  /** `plumbline.blame.useIgnoreRevsFile`: pass `.git-blame-ignore-revs`; default on. */
  readonly blameUseIgnoreRevsFile: boolean;
}

/** Every setting, split by whether it may enter a cache key. */
export interface Settings {
  readonly display: DisplaySettings;
  readonly results: ResultSettings;
}

/** `value` when it is an integer from `min` to `max`, else `undefined`. */
const integerIn = (value: unknown, min: number, max: number) =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max
    ? value
    : undefined;

/** `value` as a whole number of letters, held at the nearest bound; the default when it is no number. */
const titleWidthOf = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(TITLE_WIDTH.most, Math.max(TITLE_WIDTH.least, Math.round(value)))
    : TITLE_WIDTH.usual;

/**
 * Reads the extension settings and splits them into display settings and result
 * settings, so only the result settings can reach a cache key.
 *
 * @param source - The `plumbline` configuration section.
 * @returns The settings; a value of the wrong type or range reads as unset, because
 *   `settings.json` is user input that the manifest schema does not enforce. A width of titles
 *   out of range is held at the nearest bound.
 */
export function readSettings(source: SettingsSource): Settings {
  return {
    display: {
      gitMaxProcesses: integerIn(source.get(SETTING_KEY.gitMaxProcesses), 1, 8),
      cacheMaxSizeMb:
        integerIn(source.get(SETTING_KEY.cacheMaxSizeMb), 32, 4096) ?? 512,
      cacheMaxIdleDays:
        integerIn(
          source.get(SETTING_KEY.cacheMaxIdleDays),
          1,
          Number.MAX_SAFE_INTEGER,
        ) ?? 90,
      codeLensEnabled: source.get(SETTING_KEY.codeLensEnabled) !== false,
      codeLensForm:
        source.get(SETTING_KEY.codeLensForm) === CODE_LENS_FORM.recentChange
          ? CODE_LENS_FORM.recentChange
          : CODE_LENS_FORM.recentChangeAndAuthors,
      fileBlameStyle:
        source.get(SETTING_KEY.fileBlameStyle) ===
        FILE_BLAME_STYLE.bandsAndCommits
          ? FILE_BLAME_STYLE.bandsAndCommits
          : FILE_BLAME_STYLE.bands,
      fileBlameTitleWidth: titleWidthOf(
        source.get(SETTING_KEY.fileBlameTitleWidth),
      ),
      filesViewMode:
        source.get(SETTING_KEY.filesViewMode) === FILES_VIEW_MODE.list
          ? FILES_VIEW_MODE.list
          : FILES_VIEW_MODE.tree,
      hoverShowAuthorPicture:
        source.get(SETTING_KEY.hoverShowAuthorPicture) !== false,
      pullRequestLookUpAutomatically:
        source.get(SETTING_KEY.pullRequestLookUpAutomatically) !== false,
    },
    results: {
      blameDetectMovedLines:
        source.get(SETTING_KEY.blameDetectMovedLines) !== false,
      blameUseIgnoreRevsFile:
        source.get(SETTING_KEY.blameUseIgnoreRevsFile) !== false,
    },
  };
}
