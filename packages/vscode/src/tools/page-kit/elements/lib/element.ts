import { shownText } from '@plumbline/core/tools/safe-text';
import { GLYPHS, type IconName } from '../../constants/glyphs';

/** What an element may have; a text of somebody else gets in only as a child or an attribute. */
interface Given {
  readonly class?: string;
  readonly title?: string;
  readonly role?: string;
  readonly label?: string;
  readonly onPress?: (event: MouseEvent) => void;
}

/**
 * Makes an element. A child that is a string becomes a text and never markup. Every text gets into the page
 * here or by `setText`, so that a character that turns or hides a part of it is seen everywhere.
 */
export function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  given: Given,
  ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(name);
  if (given.class !== undefined) {
    made.className = given.class;
  }
  if (given.title !== undefined) {
    made.title = shownText(given.title);
  }
  if (given.role !== undefined) {
    made.setAttribute('role', given.role);
  }
  if (given.label !== undefined) {
    setLabel(made, given.label);
  }
  if (given.onPress !== undefined) {
    const pressed: HTMLElement = made;
    pressed.addEventListener('click', given.onPress);
  }
  made.append(
    ...children.map((one) => (typeof one === 'string' ? shownText(one) : one)),
  );
  return made;
}

/** Writes another text into an element that is there already. */
export function setText(made: HTMLElement | Element, text: string): void {
  made.textContent = shownText(text);
}

/** Gives an element another name for a screen reader. */
export function setLabel(made: HTMLElement, label: string): void {
  made.setAttribute('aria-label', shownText(label));
}

/** Makes an icon, which a screen reader passes over. */
export function icon(name: IconName): HTMLElement {
  const made = element(
    'span',
    { class: `codicon codicon-${name}` },
    String.fromCodePoint(GLYPHS[name]),
  );
  made.setAttribute('aria-hidden', 'true');
  return made;
}
