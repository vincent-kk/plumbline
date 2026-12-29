import { element, icon } from '#vscode/tools/page-kit/elements';
import type { NameLabel } from '../words/branchLine';

/**
 * Draws the name of a branch or a commit in the shape that names have in the graph.
 * @param isHere - Whether it is checked out, which gives it the color.
 */
export const drawNameLabel = (
  { icon: kind, name }: NameLabel,
  isHere: boolean,
): HTMLElement =>
  element(
    'span',
    { class: isHere ? 'ref here' : 'ref' },
    icon(kind),
    element('span', { class: 'cut' }, name),
  );
