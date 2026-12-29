import { element, icon } from '#vscode/tools/page-kit/elements';
import { BOXES, TEXTS } from '../../constants/texts';
import type { FolderState } from '../../types/listed';

/** What a screen reader is told of each state. */
export const CHECKED: Readonly<Record<FolderState['box'], string>> = {
  on: 'true',
  off: 'false',
  mixed: 'mixed',
  unknown: 'false',
};

/**
 * Draws the box that says, on GitHub too, what was viewed. It has a form of its own while GitHub has not told.
 * @param note - What else the pointer is told of it.
 */
export function drawBox(
  name: string,
  state: FolderState['box'],
  onTick: () => void,
  note = '',
): HTMLElement {
  const made = element(
    'span',
    {
      class: `box ${state}`,
      ...{ role: 'checkbox', label: `${TEXTS.viewed} ${name}` },
      title: `${BOXES[state]}${note}`,
      onPress: (event) => {
        event.stopPropagation();
        onTick();
      },
    },
    ...(state === 'on' ? [icon('check')] : []),
    ...(state === 'mixed' ? [element('span', { class: 'some' })] : []),
  );
  made.setAttribute('aria-checked', CHECKED[state]);
  return made;
}
