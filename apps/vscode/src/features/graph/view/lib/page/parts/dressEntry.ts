import type { MenuEntry } from '#vscode/features/graph/view/types/menuItem';
import { element, icon } from '#vscode/tools/page-kit/elements';
import { shownText } from '@plumbline/core/tools/safe-text';

/** Writes an entry of a menu into its button, in the place of what was there; the button stays, and with it the focus. */
export function dressEntry(
  made: HTMLButtonElement,
  { icon: own, isOn, label, opens, why }: MenuEntry,
): void {
  const name = isOn === true ? 'check' : own;
  made.replaceChildren(
    name === undefined ? element('span', { class: 'codicon' }) : icon(name),
    element('span', { class: 'name' }, label),
    ...(opens === undefined ? [] : [icon('chevron-right')]),
  );
  made.title = shownText(why ?? '');
  if (why === undefined) {
    made.removeAttribute('aria-disabled');
  } else {
    made.setAttribute('aria-disabled', 'true');
  }
  if (isOn !== undefined) {
    made.setAttribute('aria-checked', String(isOn));
  }
  if (opens !== undefined) {
    made.setAttribute('aria-haspopup', 'menu');
  }
}
