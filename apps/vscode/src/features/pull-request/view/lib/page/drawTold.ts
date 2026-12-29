import { element } from '#vscode/tools/page-kit/elements';
import type { ToHost } from '#vscode/features/pull-request/host';
import { TOLD_ACTS } from '../../constants/texts';
import type { Said } from '../../types/said';
import { coloredIcon } from './coloredIcon';

const LOOKS = {
  good: ['pass', 'good'],
  note: ['info', 'quiet'],
  warning: ['warning', 'wait'],
  problem: ['error', 'bad'],
} as const;

/**
 * Draws a sentence of the host, with a button for what can be done about it.
 * @param place - Tells the button from the same one elsewhere on the page, so that the focus comes back to it.
 */
export function drawTold(
  { act, kind, more = [], text }: Said,
  say: (message: ToHost) => void,
  place = 'told',
): HTMLElement {
  const [name, look] = LOOKS[kind];
  const made = element(
    'div',
    { class: 'told', role: kind === 'problem' ? 'alert' : 'status' },
    coloredIcon(name, look),
    element(
      'span',
      { class: 'grow' },
      text,
      ...more.map((line) => element('div', {}, line)),
    ),
  );
  if (act !== undefined) {
    const button = element(
      'button',
      { class: 'act', onPress: () => say({ kind: act }) },
      TOLD_ACTS[act],
    );
    button.dataset.key = `${place} ${act}`;
    made.append(button);
  }
  return made;
}
