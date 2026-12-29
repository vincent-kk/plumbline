import { cleanName } from '@plumbline/core/tools/safe-text';
import type { RefLabel } from '../../types/refLabel';
import { element, icon } from '#vscode/tools/page-kit/elements';

/**
 * Draws the name of a reference with the icon of its kind; the current branch is filled.
 * @param at - Its place among those of the row, by which a press on it is understood.
 */
export function drawRefLabel(
  { icon: name, kind, name: text, remotes, told }: RefLabel,
  at: number,
): HTMLElement {
  const made = element(
    'span',
    { class: `ref${kind === 'current' ? ' now' : ''}`, title: told },
    icon(name),
    element('span', {}, cleanName(text)),
    ...(remotes.length > 0
      ? [
          element(
            'span',
            { class: 'on' },
            icon('cloud'),
            remotes.map(cleanName).join(', '),
          ),
        ]
      : []),
  );
  made.dataset.at = String(at);
  return made;
}
