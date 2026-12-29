import type { RowFacts } from '../../types/row';
import { formatMoment } from '#vscode/tools/time-words';
import { spokenRow } from '../words/spokenRow';
import { drawRefLabel } from './drawRefLabel';
import { element, setLabel, setText } from '#vscode/tools/page-kit/elements';
import { shortId } from '#vscode/tools/commit-facts';

/** The classes of the cells: the graph, which a canvas draws, and the four texts. */
const CELLS = ['', 'message', 'date quiet', 'author quiet', 'id quiet'];

/** Counts the references that have no room; a press on it opens the menu with all of them. */
const drawRest = (told: readonly string[]) =>
  element(
    'span',
    { class: 'ref more', title: told.join('\n') },
    `+${told.length}`,
  );

/**
 * Writes a commit into the element of a row, which may have held another one: its cells are used
 * again, since a fast scroll would else leave thousands of elements a second behind.
 * @param room - How many references are named before the rest is counted.
 */
export function fillRow(row: HTMLElement, facts: RowFacts, room: number): void {
  const { id, isCurrent, isMerge, labels, words } = facts;
  if (row.childElementCount !== CELLS.length) {
    row.replaceChildren(
      ...CELLS.map((name) => element('span', { class: name })),
    );
  }
  const rest = labels.slice(room).map(({ told }) => told);
  const quiet = isMerge && !isCurrent ? ' quiet' : '';
  const [, message, date, author, commit] = row.children;
  message?.replaceChildren(
    ...labels.slice(0, room).map(drawRefLabel),
    ...(rest.length > 0 ? [drawRest(rest)] : []),
    ...(words
      ? [
          element(
            'span',
            { class: `subject${quiet}`, title: words.subject },
            words.subject,
          ),
        ]
      : []),
  );
  setText(date, words ? formatMoment(words.authoredAt) : '');
  setText(author, words?.author ?? '');
  setText(commit, shortId(id));
  row.classList.toggle('current', isCurrent);
  setLabel(row, spokenRow(facts));
}
