import { IGNORE_FILE_USE } from '../../constants/ignoreFileUses';
import type { BlameOptions } from '../../types/blameSettings';

/**
 * Whether a streamed table must be stored from a porcelain run instead (card `bl-7`):
 * `blame --incremental` gives no `ignored` or `unblamable` marks, so a table made under
 * an applied ignore file would differ from the porcelain one. The one place to choose
 * storing every table from porcelain is this function returning `true`.
 * @param used - The options the streamed table was made with.
 */
export function storesPorcelain(used: BlameOptions): boolean {
  return used.ignoreFile === IGNORE_FILE_USE.applied;
}
