import { BAR_WORDS } from '../../constants/barWords';
import type { MenuItem } from '../../types/menuItem';
import { counted } from '../words/counted';
import { element, icon, setText } from '#vscode/tools/page-kit/elements';
import { keepFocus } from './keepFocus';

/** What lies over the names of the columns while several commits are picked. */
export interface HeadLine {
  readonly root: HTMLElement;
  /**
   * Shows how many commits are picked, and what can be done with them; one or none has no line.
   * @param items - As the menu of these commits has them.
   */
  showPicked(count: number, items: readonly MenuItem[]): void;
  /** Takes it away. */
  clear(): void;
}

/**
 * Creates the line, hidden at first. It lies over the names of the columns, which are there all the time,
 * so that no row moves when it comes or goes.
 * @param onClear - Lets go of what is picked, and takes the focus.
 * @param onLeave - Takes the focus when the line goes with what had it.
 */
export function createHeadLine(
  onClear: () => void,
  onLeave: () => void,
): HeadLine {
  const picked = element('div', {
    class: 'over picks',
    role: 'toolbar',
    label: BAR_WORDS.pickBar,
  });
  const count = element('span', { class: 'told', role: 'status' });
  const buttons = element('span', { class: 'does' });
  const clear = element(
    'button',
    { onPress: onClear },
    icon('close'),
    BAR_WORDS.clear,
  );
  picked.append(count, buttons, clear);
  picked.hidden = true;
  return {
    root: picked,
    showPicked: (many, items) =>
      keepFocus(
        picked,
        () => {
          picked.hidden = many < 2;
          setText(count, `${counted(many, 'commit')} ${BAR_WORDS.picked}`);
          buttons.replaceChildren(
            ...items.flatMap((item) =>
              item === 'line' || item.onPress === undefined
                ? []
                : [
                    element(
                      'button',
                      { onPress: item.onPress },
                      ...(item.icon === undefined ? [] : [icon(item.icon)]),
                      item.label,
                    ),
                  ],
            ),
          );
        },
        onLeave,
      ),
    clear: () =>
      keepFocus(
        picked,
        () => {
          picked.hidden = true;
        },
        onLeave,
      ),
  };
}
