import { element } from '#vscode/tools/page-kit/elements';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import { formatShortAge } from '#vscode/tools/time-words';
import { TEXTS } from '../../constants/texts';
import type { ListShown, PullRow } from '../../types/told';
import { coloredIcon } from './coloredIcon';
import { drawMarks } from './drawStates';

/** What a row is drawn from besides its pull request. */
interface PullRowNeeds {
  readonly isPicked: boolean;
  readonly marks: ListShown['marks'];
  readonly nowSeconds: number;
  readonly onPress: (event: MouseEvent) => void;
}

/** Draws a pull request of the list. */
export function drawPullRow(
  pull: PullRow,
  { isPicked, marks, nowSeconds, onPress }: PullRowNeeds,
): HTMLElement {
  const { author, number, state, title, unsent, updatedAt } = pull;
  const about = [
    ...[`#${number}`, ...(author === undefined ? [] : [author])],
    formatShortAge(nowSeconds, updatedAt),
  ].join(' · ');
  const made = element(
    'button',
    { class: `pull row${isPicked ? ' picked' : ''}`, onPress },
    coloredIcon(PULL_TEXT.states[state].icon, state),
    element(
      'span',
      { class: 'two' },
      element('span', { class: 'title' }, title),
      element(
        'span',
        { class: 'quiet across' },
        element('span', { class: 'cut' }, about),
        ...(unsent > 0
          ? [element('span', { class: 'tag' }, `${unsent} ${TEXTS.notSent}`)]
          : []),
        drawMarks(pull, marks, TEXTS.marksFailed),
      ),
    ),
  );
  made.dataset.key = String(number);
  if (isPicked) {
    made.setAttribute('aria-current', 'true');
  }
  return made;
}
