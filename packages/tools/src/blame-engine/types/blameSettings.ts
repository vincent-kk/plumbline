import type { IGNORE_FILE_USE } from '../constants/ignoreFileUses';

/** The user settings that change blame results (cards `bl-8`, `bl-9`); the extension reads them. */
export interface BlameSettings {
  /** `-w -M` when on, `-w` alone when off. */
  readonly detectMovedLines: boolean;
  /** Pass the worktree's `.git-blame-ignore-revs` when it can be read. */
  readonly useIgnoreRevsFile: boolean;
}

/** How a blame used the ignore file: passed to git, or dropped because git refused it. */
export type IgnoreFileUse =
  (typeof IGNORE_FILE_USE)[keyof typeof IGNORE_FILE_USE];

/** The options of one blame request, as {@link blameOptionsFor} chooses them. */
export interface BlameOptions {
  /** The blame arguments after `--porcelain`. */
  readonly args: readonly string[];
  /** The options as key material. */
  readonly keyText: string;
  /** Absent when no ignore file was considered. */
  readonly ignoreFile?: IgnoreFileUse;
  /** The hash of the ignore file these options were chosen from. */
  readonly ignoreHash?: string;
  /** The options to blame with when git refuses the ignore file; only for `applied`. */
  readonly fallback?: BlameOptions;
}
