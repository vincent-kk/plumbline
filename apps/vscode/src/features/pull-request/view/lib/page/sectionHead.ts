import { element, icon } from '#vscode/tools/page-kit/elements';

/** Draws the name of a part of the page, which folds it. */
export function sectionHead(
  name: string,
  isFolded: boolean,
  onPress: () => void,
  ...more: readonly HTMLElement[]
): HTMLElement {
  const made = element(
    'button',
    { class: 'section', onPress },
    icon(isFolded ? 'chevron-right' : 'chevron-down'),
    element('span', { class: 'what' }, name),
    ...more,
  );
  made.dataset.key = `section ${name}`;
  made.setAttribute('aria-expanded', String(!isFolded));
  return made;
}
