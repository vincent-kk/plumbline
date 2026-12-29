import { STOP_ICON } from '#vscode/tools/page-kit';
import { element, icon } from '#vscode/tools/page-kit/elements';
import type { LineButton } from '../../words/branchLine';
import { drawNameLabel } from '../drawNameLabel';

/** Draws the button of the line for the branch: the way back, or a small icon that stops a switch. */
export function drawLineButton(
  button: LineButton,
  onPress: () => void,
): HTMLElement {
  const { name } = button;
  const made = element(
    'button',
    { class: 'plain', title: name, label: name, onPress },
    ...(button.act === 'stop'
      ? [icon(STOP_ICON)]
      : [
          icon('reply'),
          element('span', { class: 'what' }, button.words),
          drawNameLabel(button.label, false),
        ]),
  );
  made.dataset.key = 'branch line';
  // It goes with its line, and the icon that began the switch is always there.
  made.dataset.next = 'branch';
  return made;
}
