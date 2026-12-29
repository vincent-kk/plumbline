import type {
  BlameOptions,
  IgnoreFileUse,
} from '#core/tools/blame-engine/types/blameSettings';

/**
 * Gives the part of an answer that says how the ignore file was used.
 * @param options - The options the table was made or looked up with.
 * @returns `ignoreFile` alone, or an empty object when no ignore file was considered.
 */
export function ignoreFileUseOf(options: BlameOptions): {
  ignoreFile?: IgnoreFileUse;
} {
  return options.ignoreFile === undefined
    ? {}
    : { ignoreFile: options.ignoreFile };
}
