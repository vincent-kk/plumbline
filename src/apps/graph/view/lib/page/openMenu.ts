import type { MenuItem } from '../../types/menuItem';
import { element, icon } from '@tools/page-kit/elements';
import type { Point } from '@apps/graph/view/types/point';

/**
 * Opens a menu at a point of the page. The arrows move in it, Escape and a press elsewhere close it.
 * @param place - What it is put into.
 * @param onClose - Called once it is gone, to give the focus back.
 * @returns What closes it.
 */
export function openMenu(
  place: HTMLElement,
  items: readonly MenuItem[],
  { x, y }: Point,
  onClose: () => void,
): () => void {
  const menu = element('div', {
    class: 'menu',
    role: 'menu',
    label: 'Actions',
  });
  menu.tabIndex = -1;
  const close = () => {
    if (menu.isConnected) {
      menu.remove();
      document.removeEventListener('pointerdown', closeOutside, true);
      window.removeEventListener('blur', close);
      onClose();
    }
  };
  const closeOutside = ({ target }: PointerEvent) => {
    if (!(target instanceof Node && menu.contains(target))) {
      close();
    }
  };
  let goBack: (() => void) | undefined;
  const buttons = () => [...menu.querySelectorAll('button')];
  const fill = (given: readonly MenuItem[], back?: () => void) => {
    goBack = back;
    menu.replaceChildren(
      ...given.map((item) => {
        if (item === 'line') {
          return element('hr', {});
        }
        const { isNote, isOn, label, onPress, opens, why } = item;
        if (isNote) {
          return element('p', { class: 'note' }, label);
        }
        const name = isOn === true ? 'check' : item.icon;
        const made = element(
          'button',
          {
            role: isOn === undefined ? 'menuitem' : 'menuitemcheckbox',
            ...(why !== undefined && { title: why }),
            onPress: () => {
              if (why !== undefined) {
                return;
              }
              if (opens !== undefined) {
                const again = () => fill(given, back);
                const first: MenuItem = {
                  ...{ label, icon: 'arrow-left', onPress: again, stays: true },
                };
                fill([first, 'line', ...opens()], again);
                buttons()[1]?.focus();
                return;
              }
              if (item.stays !== true) {
                close();
              }
              onPress?.();
            },
          },
          name === undefined
            ? element('span', { class: 'codicon' })
            : icon(name),
          element('span', { class: 'name' }, label),
          ...(opens === undefined ? [] : [icon('chevron-right')]),
        );
        if (why !== undefined) {
          made.setAttribute('aria-disabled', 'true');
        }
        if (isOn !== undefined) {
          made.setAttribute('aria-checked', String(isOn));
        }
        if (opens !== undefined) {
          made.setAttribute('aria-haspopup', 'menu');
        }
        return made;
      }),
    );
    const { height, width } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(0, Math.min(x, innerWidth - width - 4))}px`;
    menu.style.top = `${Math.max(0, Math.min(y, innerHeight - height - 4))}px`;
    buttons()[0]?.focus();
  };
  menu.addEventListener('keydown', (event) => {
    const all = buttons();
    const at = all.findIndex((one) => one === document.activeElement);
    const next: Readonly<Record<string, number>> = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    };
    const to = next[event.key];
    if (to !== undefined) {
      event.preventDefault();
      all[to]?.focus();
    } else if (event.key === 'ArrowLeft' && goBack !== undefined) {
      goBack();
    } else if (
      event.key === 'ArrowRight' &&
      all[at]?.getAttribute('aria-haspopup') === 'menu'
    ) {
      all[at]?.click();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
    }
    event.stopPropagation();
  });
  menu.addEventListener('contextmenu', (event) => event.preventDefault());
  place.append(menu);
  document.addEventListener('pointerdown', closeOutside, true);
  window.addEventListener('blur', close);
  fill(items);
  return close;
}
