import { CODE_LENS_TEXT } from '../constants/codeLens';
import { escapeIcons } from '@plumbline/core/tools/safe-text';
import type { SymbolSummary } from './symbolSummary';

/**
 * Writes who made the latest change of a symbol and how many others wrote its lines, such as `Ann (You) and 2 others`.
 * @returns An empty text while the names are unknown, and for a symbol of only uncommitted lines.
 */
export function authorsTitle({ latest, others }: SymbolSummary): string {
  if (latest === undefined) {
    return '';
  }
  const { and, other } = CODE_LENS_TEXT;
  return [
    escapeIcons(latest.info.authorName),
    ...(others === 0 ? [] : [and, others, other[others === 1 ? 0 : 1]]),
  ].join(' ');
}
