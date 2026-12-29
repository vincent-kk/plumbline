import { ELLIPSIS } from '@plumbline/core/tools/safe-text';
import type { Outcome } from '#vscode/features/graph/view/types/outcome';
import { shortId } from '#vscode/tools/commit-facts';

/** The characters of the text that have room in the status bar beside what else is there. */
const MOST = 100;

/** Says in one short line what went well, with the ids by which something is found again. */
export function briefText({
  found,
  text,
}: Pick<Outcome, 'found' | 'text'>): string {
  const letters = [...text];
  const isLong = letters.length > MOST;
  const cut = isLong
    ? `${letters.slice(0, MOST - 1).join('')}${ELLIPSIS}`
    : text;
  const ids = [...new Set(found.map(({ id }) => shortId(id)))];
  const was =
    ids.length > 2 ? `${ids[0]} and ${ids.length - 1} more` : ids.join(', ');
  return was === '' ? cut : `${cut} (was ${was})`;
}
