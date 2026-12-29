import type { GraphChanges } from '@plumbline/core/features/graph/data';
import { GRAPH_WORDS } from '../../constants/presentation';
import { changesText } from '../words/changesText';
import { element, icon } from '#vscode/tools/page-kit/elements';

/** Writes what is not committed into the element of the row above the commits. */
export function fillChangesRow(row: HTMLElement, changes: GraphChanges): void {
  const { title } = GRAPH_WORDS.changes;
  const counts = changesText(changes);
  row.replaceChildren(
    element('span', {}),
    element(
      'span',
      { class: 'message' },
      icon('edit'),
      element('span', { class: 'subject' }, title),
      element('span', { class: 'quiet' }, counts),
    ),
  );
  row.classList.remove('current');
  row.setAttribute('aria-label', `${title}, ${counts}`);
}
