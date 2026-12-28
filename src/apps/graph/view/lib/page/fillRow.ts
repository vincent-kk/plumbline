import { PULL_TEXT, pullIcon } from '@tools/pull-words';
import type { RowFacts, RowPull } from '../../types/row';
import { pullName } from '../words/pullName';
import { formatMoment } from '@tools/time-words';
import { rowTitle } from '../words/rowTitle';
import { spokenRow } from '../words/spokenRow';
import { drawRefLabel } from './drawRefLabel';
import { element, icon, setLabel, setText } from '@tools/page-kit/elements';
import { shortId } from '@tools/commit-facts';

/** The classes of the cells: the graph, which a canvas draws, the four texts, and the pull request. */
const CELLS = ['', 'message', 'date quiet', 'author quiet', 'id quiet', 'pr'];

/** Draws the number behind the icon of its state, or of its grade until that is known. */
const drawPull = (pull: RowPull) => {
  const { grade = 'open', number, state: look = 'quiet' } = pull;
  return element(
    'span',
    { class: `pull ${look}`, title: pullName(pull) },
    icon(pullIcon(pull, PULL_TEXT.grades[grade].icon).icon),
    `#${number}`,
  );
};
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
  const [, message, date, author, commit, pull] = row.children;
  message?.replaceChildren(
    ...labels.slice(0, room).map(drawRefLabel),
    ...(rest.length > 0 ? [drawRest(rest)] : []),
    ...(words
      ? [
          element(
            'span',
            { class: `subject${quiet}`, title: words.subject },
            rowTitle(words),
          ),
        ]
      : []),
  );
  setText(date, words ? formatMoment(words.authoredAt) : '');
  setText(author, words?.author ?? '');
  setText(commit, shortId(id));
  pull?.replaceChildren(...(words?.pull ? [drawPull(words.pull)] : []));
  row.classList.toggle('current', isCurrent);
  setLabel(row, spokenRow(facts));
}
